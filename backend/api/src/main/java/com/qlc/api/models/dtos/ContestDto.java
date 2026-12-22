package com.qlc.api.models.dtos;

import java.util.List;

public record ContestDto(
    Long id,
    String title,
    String descriptionMd,
    String startAt,
    String endAt,
    int durationMinutes,
    String status,
    String createdByUsername,
    boolean isCreator,
    String inviteToken,
    long participantCount,
    List<ContestTaskSummary> tasks,
    boolean jurySeesSubmissions,
    boolean organizerParticipates) {
}
