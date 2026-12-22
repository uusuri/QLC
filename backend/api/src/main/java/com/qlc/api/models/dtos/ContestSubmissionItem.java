package com.qlc.api.models.dtos;

import java.time.LocalDateTime;
import java.util.UUID;

/** Jury view of one contest submission; never includes tests, expected answers or account secrets. */
public record ContestSubmissionItem(
    UUID id,
    String username,
    Integer taskPosition,
    Long taskId,
    String language,
    String status,
    String verdict,
    Long executionTime,
    Long memoryUsed,
    LocalDateTime createdAt,
    String sourceCode,
    String submittedAnswer) {
}
