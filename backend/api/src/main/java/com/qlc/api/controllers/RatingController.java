package com.qlc.api.controllers;

import com.qlc.api.security.UserDetailsImpl;
import com.qlc.shared.model.dtos.RatingSummary;
import com.qlc.shared.services.RatingService;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users/me/rating")
public class RatingController {
  private final RatingService ratings;

  public RatingController(RatingService ratings) {
    this.ratings = ratings;
  }

  @GetMapping
  @PreAuthorize("isAuthenticated()")
  public ResponseEntity<RatingSummary> getMyRating(@AuthenticationPrincipal UserDetailsImpl principal) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).varyBy("Authorization")
        .body(ratings.summary(principal.getId()));
  }
}
