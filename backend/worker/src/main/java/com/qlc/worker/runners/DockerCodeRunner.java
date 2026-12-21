package com.qlc.worker.runners;

import com.qlc.shared.language.LanguageProfile;

import com.qlc.shared.model.enums.Verdict;
import com.qlc.shared.runs.CodeRunResult.CaseResult;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermission;
import java.time.Duration;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

@Component
public class DockerCodeRunner {

  private static final System.Logger LOGGER = System.getLogger(DockerCodeRunner.class.getName());
  private static final int MAX_TEST_CASES = 100;
  private static final long BYTES_PER_KIBIBYTE = 1_024L;
  private static final long JUDGE_MEMORY_OVERHEAD_KB = 256L * 1_024L;
  private static final String CONTAINER_CPU_LIMIT = "1.0";
  private static final Duration OUTER_TIMEOUT_GRACE = Duration.ofSeconds(120);
  static final Duration CUSTOM_RUN_TIMEOUT = Duration.ofSeconds(300);

  private final ObjectMapper objectMapper;

  public DockerCodeRunner(ObjectMapper objectMapper) {
    this.objectMapper = objectMapper;
  }

  public DockerRunnerResult run(RunRequest request) throws IOException, InterruptedException {
    validate(request);
    LanguageProfile profile = LanguageProfile.forToolchain(request.toolchain());
    long effectiveMemoryKb = profile.effectiveMemoryKb(request.memoryLimitInKb());
    Duration effectiveTime = profile.effectiveTime(request.timeLimit());

    Path tempRoot = null;
    Process runnerProcess = null;
    String containerName = "code-runner-" + UUID.randomUUID();

    try {
      tempRoot = Files.createTempDirectory("code-runner-");
      Path requestDirectory = Files.createDirectory(tempRoot.resolve("request"));
      Path transportDirectory = Files.createDirectory(tempRoot.resolve("transport"));
      Path sourceFile = requestDirectory.resolve(profile.sourceFile());
      Path judgeOutputFile = transportDirectory.resolve("judge.stdout");
      Path containerErrorFile = transportDirectory.resolve("container.stderr");

      Files.writeString(sourceFile, request.sourceCode(), StandardCharsets.UTF_8);
      makeReadableByContainer(requestDirectory, sourceFile);
      String containerMemoryLimit = Long.toString(containerMemoryLimitInBytes(effectiveMemoryKb));

      // /work holds compiled artifacts (Go binary, C# output); /tmp holds toolchain
      // caches and temporary files (Go GOCACHE, TypeScript, .NET), so it gets more space.
      ProcessBuilder processBuilder = new ProcessBuilder(
          "docker",
          "run",
          "--rm",
          "--interactive",
          "--name",
          containerName,
          "--network",
          "none",
          "--read-only",
          "--cap-drop",
          "ALL",
          "--security-opt",
          "no-new-privileges",
          "--pids-limit",
          "64",
          "--memory",
          containerMemoryLimit,
          "--memory-swap",
          containerMemoryLimit,
          "--cpus",
          CONTAINER_CPU_LIMIT,
          "--user",
          "65534:65534",
          "--tmpfs",
          "/work:rw,exec,nosuid,size=64m,mode=1777",
          "--tmpfs",
          "/tmp:rw,nosuid,size=128m,mode=1777",
          "--mount",
          "type=bind,src=" + requestDirectory.toAbsolutePath() + ",dst=/request,readonly",
          "--env",
          "QLC_TIME_LIMIT_MS=" + effectiveTime.toMillis(),
          "--env",
          "QLC_MEMORY_LIMIT_KB=" + effectiveMemoryKb,
          "--env",
          "QLC_OUTPUT_LIMIT_KB=" + request.outputLimitInKb(),
          "--env",
          "QLC_SOURCE_FILE=" + profile.sourceFile(),
          "--env",
          "QLC_COMPILE_COMMAND=" + objectMapper.writeValueAsString(profile.compileCommand()),
          "--env",
          "QLC_RUN_COMMAND=" + objectMapper.writeValueAsString(profile.runCommandForMemory(effectiveMemoryKb)),
          "--env",
          "QLC_ADDRESS_SPACE_LIMIT=" + (profile.useAddressSpaceLimit() ? "true" : "false"),
          "--env",
          "QLC_CUSTOM_RUN=" + request.customRun(),
          profile.image());

      processBuilder.redirectOutput(judgeOutputFile.toFile());
      processBuilder.redirectError(containerErrorFile.toFile());

      runnerProcess = processBuilder.start();
      try (OutputStream containerInput = runnerProcess.getOutputStream()) {
        containerInput.write(request.testCasesJson().getBytes(StandardCharsets.UTF_8));
      }

      boolean finished = runnerProcess.waitFor(
          (request.customRun() ? CUSTOM_RUN_TIMEOUT : outerTimeout(effectiveTime)).toMillis(), TimeUnit.MILLISECONDS);
      if (!finished) {
        runnerProcess.destroyForcibly();
        runnerProcess.waitFor();
        throw new IOException("Judge container exceeded the outer timeout");
      }

      String judgeOutput = Files.readString(judgeOutputFile, StandardCharsets.UTF_8);
      String containerError = Files.readString(containerErrorFile, StandardCharsets.UTF_8);
      int exitCode = runnerProcess.exitValue();

      if (exitCode == 137) {
        return new DockerRunnerResult(Verdict.MLE, 0, 0, 0, null,
            "Превышено ограничение памяти контейнера.");
      }
      if (exitCode != 0) {
        throw new IOException(
            "Judge container failed with exit code " + exitCode + formatDiagnostic(containerError));
      }

      JudgePayload payload;
      try {
        payload = objectMapper.readValue(judgeOutput, JudgePayload.class);
      } catch (RuntimeException exception) {
        throw new IOException("Judge returned malformed JSON" + formatDiagnostic(judgeOutput), exception);
      }

      Verdict verdict;
      try {
        verdict = Verdict.valueOf(payload.verdict());
      } catch (IllegalArgumentException | NullPointerException exception) {
        throw new IOException("Judge returned unsupported verdict: " + payload.verdict(), exception);
      }

      if (request.customRun() && verdict != Verdict.CE && payload.tests() == null) {
        throw new IOException("Runner image does not support custom runs; rebuild the image");
      }

      return new DockerRunnerResult(
          verdict,
          payload.passedTests(),
          payload.totalTests(),
          payload.executionTimeMs(),
          payload.memoryUsedKb(),
          payload.safeMessage(),
          request.customRun() && payload.tests() != null ? payload.tests() : List.of());
    } finally {
      if (runnerProcess != null && runnerProcess.isAlive()) {
        runnerProcess.destroyForcibly();
      }
      removeContainer(containerName);
      deleteRecursively(tempRoot);
    }
  }

  static Duration outerTimeout(Duration effectiveTime) {
    long requestedMillis;
    try {
      requestedMillis = Math.addExact(
          Math.multiplyExact(effectiveTime.toMillis(), MAX_TEST_CASES),
          OUTER_TIMEOUT_GRACE.toMillis());
    } catch (ArithmeticException exception) {
      requestedMillis = Duration.ofMinutes(10).toMillis();
    }
    long boundedMillis = Math.clamp(
        requestedMillis,
        Duration.ofMinutes(1).toMillis(),
        Duration.ofMinutes(10).toMillis());
    return Duration.ofMillis(boundedMillis);
  }

  private void makeReadableByContainer(Path directory, Path sourceFile) throws IOException {
    try {
      Files.setPosixFilePermissions(directory, Set.of(
          PosixFilePermission.OWNER_READ,
          PosixFilePermission.OWNER_EXECUTE,
          PosixFilePermission.GROUP_READ,
          PosixFilePermission.GROUP_EXECUTE,
          PosixFilePermission.OTHERS_READ,
          PosixFilePermission.OTHERS_EXECUTE));
      Files.setPosixFilePermissions(sourceFile, Set.of(
          PosixFilePermission.OWNER_READ,
          PosixFilePermission.GROUP_READ,
          PosixFilePermission.OTHERS_READ));
    } catch (UnsupportedOperationException exception) {
      LOGGER.log(System.Logger.Level.DEBUG, "POSIX permissions are unavailable for " + directory);
    }
  }

  private String formatDiagnostic(String diagnostic) {
    if (diagnostic == null || diagnostic.isBlank()) {
      return "";
    }
    String trimmed = diagnostic.strip();
    int maximumLength = 4_000;
    if (trimmed.length() > maximumLength) {
      trimmed = trimmed.substring(0, maximumLength) + "\n[truncated]";
    }
    return ":\n" + trimmed;
  }

  private void deleteRecursively(Path directory) {
    if (directory == null || Files.notExists(directory)) {
      return;
    }

    restoreOwnerDirectoryPermissions(directory);
    try (Stream<Path> paths = Files.walk(directory)) {
      for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) {
        Files.deleteIfExists(path);
      }
    } catch (IOException exception) {
      LOGGER.log(System.Logger.Level.WARNING, "Failed to delete runner directory " + directory, exception);
    }
  }

  private void restoreOwnerDirectoryPermissions(Path directory) {
    try (Stream<Path> paths = Files.walk(directory)) {
      for (Path path : paths.filter(Files::isDirectory).toList()) {
        try {
          Files.setPosixFilePermissions(path, Set.of(
              PosixFilePermission.OWNER_READ,
              PosixFilePermission.OWNER_WRITE,
              PosixFilePermission.OWNER_EXECUTE));
        } catch (UnsupportedOperationException exception) {
          return;
        }
      }
    } catch (IOException exception) {
      LOGGER.log(System.Logger.Level.WARNING, "Failed to restore permissions for " + directory, exception);
    }
  }

  private void removeContainer(String containerName) {
    try {
      Process cleanup = new ProcessBuilder(
          "docker",
          "rm",
          "-f",
          containerName)
          .redirectOutput(ProcessBuilder.Redirect.DISCARD)
          .redirectError(ProcessBuilder.Redirect.DISCARD)
          .start();

      if (!cleanup.waitFor(5, TimeUnit.SECONDS)) {
        cleanup.destroyForcibly();
      }
    } catch (IOException exception) {
      LOGGER.log(System.Logger.Level.WARNING, "Failed to remove container " + containerName, exception);
    } catch (InterruptedException exception) {
      Thread.currentThread().interrupt();
    }
  }

  public void validate(RunRequest request) {
    if (request == null) {
      throw new IllegalArgumentException("Run request cannot be null");
    }
    if (request.sourceCode() == null || request.sourceCode().isBlank()) {
      throw new IllegalArgumentException("Source code cannot be empty");
    }
    if (request.testCasesJson() == null || request.testCasesJson().isBlank()) {
      throw new IllegalArgumentException("Test cases cannot be empty");
    }
    if (request.memoryLimitInKb() <= 0) {
      throw new IllegalArgumentException("Memory limit must be greater than 0");
    }
    if (request.timeLimit() == null || request.timeLimit().isNegative() || request.timeLimit().isZero()) {
      throw new IllegalArgumentException("Time limit must be greater than 0");
    }
    if (request.outputLimitInKb() <= 0) {
      throw new IllegalArgumentException("Output limit must be greater than 0");
    }
    LanguageProfile profile = LanguageProfile.forToolchain(request.toolchain());
    containerMemoryLimitInBytes(profile.effectiveMemoryKb(request.memoryLimitInKb()));
    profile.effectiveTime(request.timeLimit());
  }

  static long containerMemoryLimitInBytes(long taskMemoryLimitInKb) {
    try {
      long totalLimitInKb = Math.addExact(taskMemoryLimitInKb, JUDGE_MEMORY_OVERHEAD_KB);
      return Math.multiplyExact(totalLimitInKb, BYTES_PER_KIBIBYTE);
    } catch (ArithmeticException exception) {
      throw new IllegalArgumentException("Memory limit is too large", exception);
    }
  }

  private record JudgePayload(
      String verdict,
      int passedTests,
      int totalTests,
      long executionTimeMs,
      Long memoryUsedKb,
      String safeMessage,
      List<CaseResult> tests) {
  }
}
