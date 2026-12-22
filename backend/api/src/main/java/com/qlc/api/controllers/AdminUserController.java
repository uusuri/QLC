package com.qlc.api.controllers;

import com.qlc.api.models.dtos.AdminAchievementsDTO;
import com.qlc.api.models.dtos.AdminUserDTO;
import com.qlc.api.security.UserDetailsImpl;
import com.qlc.api.services.AchievementService;
import com.qlc.api.services.AdminUserService;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/admin/users")
@PreAuthorize("hasRole('ADMIN')")
public class AdminUserController {
  private final AdminUserService users;
  private final AchievementService achievements;

  public AdminUserController(AdminUserService users, AchievementService achievements) {
    this.users = users;
    this.achievements = achievements;
  }

  @GetMapping("/search")
  public ResponseEntity<List<AdminUserDTO>> search(@RequestParam String q) {
    return noStore(users.search(q));
  }

  @GetMapping("/{id}/achievements")
  public ResponseEntity<AdminAchievementsDTO> achievements(@PathVariable Long id) {
    return noStore(achievements.adminAchievementsForUser(id));
  }

  @PutMapping("/{id}/achievements/{code}")
  public ResponseEntity<AdminAchievementsDTO> setOverride(@PathVariable Long id, @PathVariable String code,
      @RequestBody JsonNode body) {
    if (body == null || !body.isObject()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Некорректный запрос");
    }
    JsonNode grantedNode = body.get("granted");
    if (grantedNode == null || !(grantedNode.isNull() || grantedNode.isBoolean())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Укажите granted: true, false или null");
    }
    Boolean granted = grantedNode.isNull() ? null : grantedNode.booleanValue();
    return noStore(achievements.setOverride(id, code, granted));
  }

  @PutMapping("/{id}/ban")
  public ResponseEntity<AdminUserDTO> ban(@PathVariable Long id, @RequestBody JsonNode body,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    if (body == null || !body.isObject()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Некорректный запрос");
    }
    JsonNode bannedNode = body.get("banned");
    if (bannedNode == null || !bannedNode.isBoolean()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Укажите banned: true или false");
    }
    JsonNode reasonNode = body.get("reason");
    if (reasonNode != null && !reasonNode.isNull() && !reasonNode.isString()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "reason должен быть строкой или null");
    }
    String reason = reasonNode == null || reasonNode.isNull() ? null : reasonNode.textValue();
    return noStore(users.setBanned(principal.getId(), id, bannedNode.booleanValue(), reason));
  }

  private <T> ResponseEntity<T> noStore(T body) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).varyBy("Authorization").body(body);
  }
}
