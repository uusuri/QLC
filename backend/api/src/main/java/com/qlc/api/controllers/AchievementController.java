package com.qlc.api.controllers;

import com.qlc.api.models.dtos.AchievementsDTO;
import com.qlc.api.security.UserDetailsImpl;
import com.qlc.api.services.AchievementService;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users")
public class AchievementController {
  private final AchievementService achievements;

  public AchievementController(AchievementService achievements) {
    this.achievements = achievements;
  }

  @GetMapping("/me/achievements")
  @PreAuthorize("isAuthenticated()")
  public ResponseEntity<AchievementsDTO> myAchievements(@AuthenticationPrincipal UserDetailsImpl principal) {
    return noStore(achievements.achievementsForUser(principal.getId()));
  }

  @GetMapping("/profiles/{username}/achievements")
  public ResponseEntity<AchievementsDTO> profileAchievements(@PathVariable String username,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    return noStore(achievements.achievementsForProfile(username, viewer(principal)));
  }

  private Long viewer(UserDetailsImpl principal) {
    return principal == null ? null : principal.getId();
  }

  private <T> ResponseEntity<T> noStore(T body) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).varyBy("Authorization").body(body);
  }
}
