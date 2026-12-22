package com.qlc.api.models.dtos;

import java.util.List;

public record AchievementsDTO(int earned, int total, List<AchievementDTO> items) {
}
