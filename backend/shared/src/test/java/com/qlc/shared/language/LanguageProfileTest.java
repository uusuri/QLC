package com.qlc.shared.language;


import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LanguageProfileTest {
  @Test
  void cppKeepsTaskLimits() {
    LanguageProfile profile = LanguageProfile.forToolchain(Toolchain.CPP23);
    assertEquals(Duration.ofMillis(900), profile.effectiveTime(Duration.ofMillis(900)));
    assertEquals(65_536, profile.effectiveMemoryKb(65_536));
  }

  @Test
  void c17KeepsTaskLimits() {
    LanguageProfile profile = LanguageProfile.forToolchain(Toolchain.C17);
    assertEquals("qlc-cpp-runner:dev", profile.image());
    assertEquals("Main.c", profile.sourceFile());
    assertEquals(List.of("gcc", "-std=c17", "-O2", "-pipe", "/request/Main.c", "-o", "/work/main"),
        profile.compileCommand());
    assertEquals(List.of("/work/main"), profile.runCommand());
    assertEquals(Duration.ofMillis(900), profile.effectiveTime(Duration.ofMillis(900)));
    assertEquals(65_536, profile.effectiveMemoryKb(65_536));
    assertTrue(profile.useAddressSpaceLimit());
    assertFalse(profile.useJvmHeapLimit());
  }

  @Test
  void pythonGetsTimeForSameAlgorithmAndInterpreterMemory() {
    LanguageProfile python312 = LanguageProfile.forToolchain(Toolchain.PYTHON312);
    assertTrue(python312.effectiveTime(Duration.ofMillis(1_000)).toMillis() >= 1_500);
    assertEquals(131_072, python312.effectiveMemoryKb(65_536));
    assertTrue(LanguageProfile.isRunnable("PYTHON312"));
  }

  @Test
  void pypyGetsMoreMemoryWithoutVirtualAddressLimitOrJvmHeapFlag() {
    LanguageProfile profile = LanguageProfile.forToolchain(Toolchain.PYPY312);
    assertEquals(Duration.ofMillis(3_000), profile.effectiveTime(Duration.ofMillis(1_000)));
    assertEquals(262_144, profile.effectiveMemoryKb(65_536));
    assertFalse(profile.useAddressSpaceLimit());
    assertEquals(profile.runCommand(), profile.runCommandForMemory(262_144));
    assertEquals("/opt/pypy/bin/pypy3", profile.runCommand().getFirst());
    assertTrue(LanguageProfile.isRunnable("PYPY312"));
  }

  @Test
  void javaGetsStartupAllowanceAndDoesNotUseAddressSpaceLimit() {
    LanguageProfile profile = LanguageProfile.forToolchain(Toolchain.JAVA21);
    assertEquals(Duration.ofMillis(2_500), profile.effectiveTime(Duration.ofMillis(1_000)));
    assertEquals(262_144, profile.effectiveMemoryKb(65_536));
    assertFalse(profile.useAddressSpaceLimit());
    assertTrue(profile.runCommandForMemory(262_144).contains("-Xmx163840k"));
  }

  @Test
  void rustBuildsWithEdition2021AndUsesTaskTimeWithExtraMemoryAndAddressSpaceLimit() {
    LanguageProfile profile = LanguageProfile.forToolchain(Toolchain.RUST2021);
    assertEquals("qlc-rust-runner:dev", profile.image());
    assertEquals("main.rs", profile.sourceFile());
    assertEquals(List.of("rustc", "--edition=2021", "-O", "/request/main.rs", "-o", "/work/main"),
        profile.compileCommand());
    assertEquals(List.of("/work/main"), profile.runCommand());
    assertEquals(Duration.ofMillis(1_000), profile.effectiveTime(Duration.ofMillis(1_000)));
    assertEquals(131_072, profile.effectiveMemoryKb(65_536));
    assertTrue(profile.useAddressSpaceLimit());
    assertFalse(profile.useJvmHeapLimit());
    assertEquals(profile.runCommand(), profile.runCommandForMemory(131_072));
  }

  @Test
  void goBuildsWithoutAddressSpaceOrJvmHeapLimitAndUsesExtraMemory() {
    LanguageProfile profile = LanguageProfile.forToolchain(Toolchain.GO120);
    assertEquals("qlc-go120-runner:dev", profile.image());
    assertEquals("main.go", profile.sourceFile());
    assertEquals(List.of("go", "build", "-trimpath", "-o", "/work/main", "/request/main.go"),
        profile.compileCommand());
    assertEquals(List.of("/work/main"), profile.runCommand());
    assertEquals(Duration.ofMillis(1_000), profile.effectiveTime(Duration.ofMillis(1_000)));
    assertEquals(131_072, profile.effectiveMemoryKb(65_536));
    assertFalse(profile.useAddressSpaceLimit());
    assertFalse(profile.useJvmHeapLimit());
  }

  @Test
  void javascriptChecksSyntaxAndGetsRuntimeAllowanceAndMemoryMultiplier() {
    LanguageProfile profile = LanguageProfile.forToolchain(Toolchain.JAVASCRIPT_ES2022);
    assertEquals("qlc-node-runner:dev", profile.image());
    assertEquals("main.js", profile.sourceFile());
    assertEquals(List.of("node", "--check", "/request/main.js"), profile.compileCommand());
    assertEquals(List.of("node", "/request/main.js"), profile.runCommand());
    assertEquals(Duration.ofMillis(2_100), profile.effectiveTime(Duration.ofMillis(1_000)));
    assertEquals(262_144, profile.effectiveMemoryKb(65_536));
    assertFalse(profile.useAddressSpaceLimit());
    assertFalse(profile.useJvmHeapLimit());
    assertEquals(profile.runCommand(), profile.runCommandForMemory(262_144));
  }

  @Test
  void typescriptCompilesToCommonJsAndRunsWithNode() {
    LanguageProfile profile = LanguageProfile.forToolchain(Toolchain.TYPESCRIPT5);
    assertEquals("qlc-typescript5-runner:dev", profile.image());
    assertEquals("main.ts", profile.sourceFile());
    assertEquals(List.of("tsc", "--target", "ES2022", "--module", "commonjs", "--skipLibCheck",
            "--typeRoots", "/usr/local/lib/node_modules/@types", "--outDir", "/work", "/request/main.ts"),
        profile.compileCommand());
    assertEquals(List.of("node", "/work/main.js"), profile.runCommand());
    assertEquals(Duration.ofMillis(2_100), profile.effectiveTime(Duration.ofMillis(1_000)));
    assertEquals(262_144, profile.effectiveMemoryKb(65_536));
    assertFalse(profile.useAddressSpaceLimit());
    assertFalse(profile.useJvmHeapLimit());
  }

  @Test
  void csharpCompilesWithHelperAndGetsStartupAllowanceAndMemoryMultiplier() {
    LanguageProfile profile = LanguageProfile.forToolchain(Toolchain.CSHARP_12);
    assertEquals("qlc-csharp-runner:dev", profile.image());
    assertEquals("Program.cs", profile.sourceFile());
    assertEquals(List.of("/usr/local/bin/qlc-csharp-compile"), profile.compileCommand());
    assertEquals(List.of("/usr/bin/dotnet", "/work/out/qlc.dll"), profile.runCommand());
    assertEquals(Duration.ofMillis(2_500), profile.effectiveTime(Duration.ofMillis(1_000)));
    assertEquals(262_144, profile.effectiveMemoryKb(65_536));
    assertFalse(profile.useAddressSpaceLimit());
    assertFalse(profile.useJvmHeapLimit());
    assertEquals(profile.runCommand(), profile.runCommandForMemory(262_144));
  }

  @Test
  void phpLintsSourceAndGetsTimeAndMemoryMultipliers() {
    LanguageProfile profile = LanguageProfile.forToolchain(Toolchain.PHP81);
    assertEquals("qlc-php-runner:dev", profile.image());
    assertEquals("main.php", profile.sourceFile());
    assertEquals(List.of("php", "-l", "/request/main.php"), profile.compileCommand());
    assertEquals(List.of("php", "/request/main.php"), profile.runCommand());
    assertEquals(Duration.ofMillis(3_000), profile.effectiveTime(Duration.ofMillis(1_000)));
    assertEquals(131_072, profile.effectiveMemoryKb(65_536));
    assertFalse(profile.useAddressSpaceLimit());
    assertFalse(profile.useJvmHeapLimit());
    assertEquals(profile.runCommand(), profile.runCommandForMemory(131_072));
  }

  @Test
  void allToolchainsAreRunnable() {
    for (Toolchain toolchain : Toolchain.values()) {
      assertNotNull(LanguageProfile.forToolchain(toolchain));
      assertTrue(LanguageProfile.isRunnable(toolchain.name()), toolchain.name());
      assertTrue(LanguageProfile.isRunnable(toolchain.name().toLowerCase()), toolchain.name());
    }
    assertEquals(11, Toolchain.values().length);
  }

  @Test
  void unsupportedLanguageCannotBeQueuedForExecution() {
    assertFalse(LanguageProfile.isRunnable("PYTHON311"));
    assertFalse(LanguageProfile.isRunnable("UNKNOWN"));
    assertFalse(LanguageProfile.isRunnable(null));
  }
}
