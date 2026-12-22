package com.qlc.api.models.dtos;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record AdminAchievementDTO(
    String code,
    String title,
    String description,
    String category,
    String icon,
    boolean earned,
    String override) {
}
