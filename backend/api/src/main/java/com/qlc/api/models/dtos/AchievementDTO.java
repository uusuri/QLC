package com.qlc.api.models.dtos;

public record AchievementDTO(String code, String title, String description, String category, String icon,
    boolean earned) {
}
