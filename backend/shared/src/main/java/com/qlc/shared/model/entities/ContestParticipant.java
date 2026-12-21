package com.qlc.shared.model.entities;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "contest_participants")
@IdClass(ContestParticipantId.class)
@Getter
@Setter
@NoArgsConstructor
public class ContestParticipant {
  @Id
  @Column(name = "contest_id")
  private Long contestId;

  @Id
  @Column(name = "user_id")
  private Long userId;

  @Column(name = "joined_at", nullable = false)
  private LocalDateTime joinedAt;

  @PrePersist
  protected void onCreate() {
    if (this.joinedAt == null) this.joinedAt = LocalDateTime.now();
  }
}
