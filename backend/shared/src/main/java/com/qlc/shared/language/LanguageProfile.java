package com.qlc.shared.language;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Trusted execution settings. Task limits are C++ baselines, adjusted for runtime overhead. */
public record LanguageProfile(
    String image,
    String sourceFile,
    List<String> compileCommand,
    List<String> runCommand,
    int timeMultiplier,
    long startupAllowanceMs,
    int memoryMultiplier,
    long minimumMemoryKb,
    boolean useAddressSpaceLimit,
    boolean useJvmHeapLimit) {

  public static LanguageProfile forToolchain(Toolchain toolchain) {
    return switch (toolchain) {
      case CPP23 -> new LanguageProfile(
          "qlc-cpp-runner:dev", "Main.cpp",
          List.of("g++", "-std=c++23", "-O2", "-pipe", "/request/Main.cpp", "-o", "/work/main"),
          List.of("/work/main"), 1, 0, 1, 0, true, false);
      case C17 -> new LanguageProfile(
          "qlc-cpp-runner:dev", "Main.c",
          List.of("gcc", "-std=c17", "-O2", "-pipe", "/request/Main.c", "-o", "/work/main"),
          List.of("/work/main"), 1, 0, 1, 0, true, false);
      case PYTHON312 -> python("qlc-python312-runner:dev", "/usr/local/bin/python3", 2, 128 * 1024L, true);
      case PYPY312 -> python("qlc-pypy312-runner:dev", "/opt/pypy/bin/pypy3", 4, 256 * 1024L, false);
      case JAVA21 -> new LanguageProfile(
          "qlc-java21-runner:dev", "Main.java",
          List.of("/opt/java/openjdk/bin/javac", "-d", "/work", "/request/Main.java"),
          List.of("/opt/java/openjdk/bin/java", "-XX:ActiveProcessorCount=1", "-cp", "/work", "Main"),
          2, 500, 3, 256 * 1024L, false, true);
      case RUST2021 -> new LanguageProfile(
          "qlc-rust-runner:dev", "main.rs",
          List.of("rustc", "--edition=2021", "-O", "/request/main.rs", "-o", "/work/main"),
          List.of("/work/main"), 1, 0, 2, 128 * 1024L, true, false);
      case GO120 -> new LanguageProfile(
          "qlc-go120-runner:dev", "main.go",
          List.of("go", "build", "-trimpath", "-o", "/work/main", "/request/main.go"),
          List.of("/work/main"), 1, 0, 2, 128 * 1024L, false, false);
      case JAVASCRIPT_ES2022 -> new LanguageProfile(
          "qlc-node-runner:dev", "main.js",
          List.of("node", "--check", "/request/main.js"),
          List.of("node", "/request/main.js"), 2, 100, 3, 256 * 1024L, false, false);
      case TYPESCRIPT5 -> new LanguageProfile(
          "qlc-typescript5-runner:dev", "main.ts",
          List.of("tsc", "--target", "ES2022", "--module", "commonjs", "--skipLibCheck",
              "--typeRoots", "/usr/local/lib/node_modules/@types", "--outDir", "/work", "/request/main.ts"),
          List.of("node", "/work/main.js"), 2, 100, 3, 256 * 1024L, false, false);
      case CSHARP_12 -> new LanguageProfile(
          "qlc-csharp-runner:dev", "Program.cs",
          List.of("/usr/local/bin/qlc-csharp-compile"),
          List.of("/usr/bin/dotnet", "/work/out/qlc.dll"), 2, 500, 3, 256 * 1024L, false, false);
      case PHP81 -> new LanguageProfile(
          "qlc-php-runner:dev", "main.php",
          List.of("php", "-l", "/request/main.php"),
          List.of("php", "/request/main.php"), 3, 0, 2, 128 * 1024L, false, false);
    };
  }

  private static LanguageProfile python(String image, String interpreter, int memoryMultiplier,
      long minimumMemoryKb, boolean useAddressSpaceLimit) {
    return new LanguageProfile(
        image, "main.py",
        List.of(interpreter, "-c",
            "import ast, pathlib, sys; ast.parse(pathlib.Path(sys.argv[1]).read_text())",
            "/request/main.py"),
        List.of(interpreter, "-B", "/request/main.py"),
        3, 0, memoryMultiplier, minimumMemoryKb, useAddressSpaceLimit, false);
  }

  public static boolean isRunnable(String language) {
    if (language == null) {
      return false;
    }
    try {
      Toolchain.valueOf(language.trim().toUpperCase(Locale.ROOT));
      return true;
    } catch (IllegalArgumentException exception) {
      return false;
    }
  }

  public Duration effectiveTime(Duration baseline) {
    try {
      return Duration.ofMillis(Math.addExact(
          Math.multiplyExact(baseline.toMillis(), timeMultiplier), startupAllowanceMs));
    } catch (ArithmeticException exception) {
      throw new IllegalArgumentException("Time limit is too large", exception);
    }
  }

  public long effectiveMemoryKb(long baseline) {
    try {
      return Math.max(Math.multiplyExact(baseline, memoryMultiplier), minimumMemoryKb);
    } catch (ArithmeticException exception) {
      throw new IllegalArgumentException("Memory limit is too large", exception);
    }
  }

  public List<String> runCommandForMemory(long effectiveMemoryKb) {
    if (!useJvmHeapLimit) {
      return runCommand;
    }
    // The JVM reserves a large virtual address range. Bound its heap separately,
    // then compare actual RSS to the effective task limit in the judge.
    long heapKb = Math.max(16 * 1024L, effectiveMemoryKb - 96 * 1024L);
    List<String> command = new ArrayList<>(runCommand);
    command.add(1, "-Xmx" + heapKb + "k");
    return List.copyOf(command);
  }
}
