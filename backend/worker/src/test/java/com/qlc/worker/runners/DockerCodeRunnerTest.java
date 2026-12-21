package com.qlc.worker.runners;


import org.junit.jupiter.api.Test;

import java.time.Duration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class DockerCodeRunnerTest {

  @Test
  void addsJudgeOverheadToTaskMemoryLimit() {
    long containerLimit = DockerCodeRunner.containerMemoryLimitInBytes(65_536);

    assertEquals(320L * 1_024L * 1_024L, containerLimit);
  }

  @Test
  void rejectsMemoryLimitThatCannotBeConvertedToBytes() {
    assertThrows(
        IllegalArgumentException.class,
        () -> DockerCodeRunner.containerMemoryLimitInBytes(Long.MAX_VALUE));
  }

  @Test
  void outerTimeoutAddsCompileGrace() {
    assertEquals(Duration.ofSeconds(220), DockerCodeRunner.outerTimeout(Duration.ofSeconds(1)));
  }

  @Test
  void outerTimeoutIsClampedToTenMinutes() {
    assertEquals(Duration.ofMinutes(10), DockerCodeRunner.outerTimeout(Duration.ofSeconds(10)));
    assertEquals(Duration.ofMinutes(10),
        DockerCodeRunner.outerTimeout(Duration.ofMillis(Long.MAX_VALUE)));
  }

  @Test
  void customRunTimeoutCoversCompilationAndTenTests() {
    assertEquals(Duration.ofSeconds(300), DockerCodeRunner.CUSTOM_RUN_TIMEOUT);
  }
}
