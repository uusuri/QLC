package com.qlc.api.models.dtos;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record ContestLeaderboard(
    List<Entry> entries,
    Entry me,
    String status) {

  @JsonInclude(JsonInclude.Include.ALWAYS)
  public record Entry(
      int rank,
      String username,
      int solved,
      long penaltyMinutes) {
  }
}
