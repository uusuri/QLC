package com.qlc.shared.model.entities;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "user_achievement_overrides")
@IdClass(UserAchievementOverrideId.class)
@Getter
@Setter
@NoArgsConstructor
public class UserAchievementOverride {
  @Id
  @Column(name = "user_id", nullable = false)
  private Long userId;

  @Id
  @Column(name = "achievement_code", nullable = false, length = 100)
  private String achievementCode;

  @Column(nullable = false)
  private boolean granted;

  @Column(name = "updated_at", nullable = false)
  private LocalDateTime updatedAt;

  @PrePersist
  protected void onCreate() {
    if (this.updatedAt == null) {
      this.updatedAt = LocalDateTime.now();
    }
  }
}
