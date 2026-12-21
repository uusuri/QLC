package com.qlc.api.models.dtos;

/** Public contest task reference; never includes private tests or answers. */
public record ContestTaskSummary(
    int position,
    Long taskId,
    String taskType,
    Integer difficulty,
    String lessonName) {
}
