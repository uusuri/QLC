package com.qlc.api.models.dtos;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record AdminUserDTO(
    Long id,
    String username,
    String email,
    String role,
    boolean banned,
    String banReason) {
}
