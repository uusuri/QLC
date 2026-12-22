package com.qlc.api.services;

import com.qlc.api.models.dtos.AdminUserDTO;
import java.util.Locale;
import java.util.List;
import java.util.Objects;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Admin-only account projections and bans; never exposes passwords or tokens. */
@Service
@Transactional(readOnly = true)
public class AdminUserService {
  private static final int MAX_REASON_LENGTH = 500;
  private static final RowMapper<AdminUserDTO> USER_MAPPER = (row, number) -> new AdminUserDTO(
      row.getLong("id"),
      row.getString("username"),
      row.getString("email"),
      row.getString("role"),
      row.getBoolean("banned"),
      row.getString("ban_reason"));

  private final JdbcTemplate jdbc;

  public AdminUserService(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  public List<AdminUserDTO> search(String query) {
    String trimmed = query == null ? "" : query.trim();
    if (trimmed.length() < 2) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Введите минимум 2 символа логина или email");
    }
    String escaped = trimmed.toLowerCase(Locale.ROOT)
        .replace("!", "!!")
        .replace("%", "!%")
        .replace("_", "!_");
    String pattern = "%" + escaped + "%";
    return jdbc.query("""
        SELECT id, username, email, role, banned, ban_reason
        FROM users
        WHERE LOWER(username) LIKE ? ESCAPE '!' OR LOWER(email) LIKE ? ESCAPE '!'
        ORDER BY LOWER(username), id
        LIMIT 20
        """, USER_MAPPER, pattern, pattern);
  }

  @Transactional
  public AdminUserDTO setBanned(Long actorId, Long userId, boolean banned, String reason) {
    if (banned && Objects.equals(actorId, userId)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Нельзя заблокировать самого себя");
    }
    String normalizedReason = normalizeReason(reason);
    int updated;
    if (banned) {
      // Bumping auth_version invalidates every JWT issued before the ban.
      updated = jdbc.update("""
          UPDATE users SET banned = TRUE, ban_reason = ?, auth_version = auth_version + 1
          WHERE id = ?
          """, normalizedReason, userId);
    } else {
      updated = jdbc.update("UPDATE users SET banned = FALSE, ban_reason = NULL WHERE id = ?", userId);
    }
    if (updated != 1) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Пользователь не найден");
    }
    return findById(userId);
  }

  private AdminUserDTO findById(Long userId) {
    List<AdminUserDTO> rows = jdbc.query("""
        SELECT id, username, email, role, banned, ban_reason
        FROM users WHERE id = ?
        """, USER_MAPPER, userId);
    if (rows.isEmpty()) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Пользователь не найден");
    }
    return rows.get(0);
  }

  private static String normalizeReason(String reason) {
    if (reason == null) {
      return null;
    }
    String trimmed = reason.trim();
    if (trimmed.isEmpty()) {
      return null;
    }
    if (trimmed.length() > MAX_REASON_LENGTH) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Причина блокировки слишком длинная");
    }
    return trimmed;
  }
}
