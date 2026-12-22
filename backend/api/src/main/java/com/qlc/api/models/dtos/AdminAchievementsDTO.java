package com.qlc.api.models.dtos;

import java.util.List;

public record AdminAchievementsDTO(
    Long userId,
    String username,
    List<AdminAchievementDTO> items) {
}
