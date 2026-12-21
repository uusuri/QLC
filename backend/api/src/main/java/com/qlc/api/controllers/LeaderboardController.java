package com.qlc.api.controllers;

import com.qlc.api.security.UserDetailsImpl;
import com.qlc.shared.services.RatingService;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/leaderboard")
public class LeaderboardController {
  private final RatingService ratings;

  public LeaderboardController(RatingService ratings) {
    this.ratings = ratings;
  }

  @GetMapping
  public ResponseEntity<RatingService.Leaderboard> leaderboard(@AuthenticationPrincipal UserDetailsImpl principal) {
    Long viewerId = principal == null ? null : principal.getId();
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).varyBy("Authorization")
        .body(ratings.leaderboard(viewerId));
  }
}
