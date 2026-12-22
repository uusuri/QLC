package com.qlc.api.models.requests;

import java.util.List;

/** Private contest creation payload. Validation is performed in ContestService for stable 400 errors. */
public record CreateContestRequest(
    String title,
    String descriptionMd,
    String startAt,
    Integer durationMinutes,
    List<Long> taskIds,
    Boolean jurySeesSubmissions,
    Boolean organizerParticipates) {

  public CreateContestRequest(String title, String descriptionMd, String startAt,
      Integer durationMinutes, List<Long> taskIds) {
    this(title, descriptionMd, startAt, durationMinutes, taskIds, null, null);
  }
}
