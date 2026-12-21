package com.qlc.shared.model.entities;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Private ICPC contest metadata. Access is granted by invite token and participation. */
@Entity
@Table(name = "contests")
@Getter
@Setter
@NoArgsConstructor
public class Contest {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(nullable = false, length = 200)
  private String title;

  @Column(name = "description_md", columnDefinition = "TEXT")
  private String descriptionMd;

  @Column(name = "invite_token", nullable = false, unique = true, length = 64)
  private String inviteToken;

  @Column(name = "created_by", nullable = false)
  private Long createdBy;

  // Stored without zone, in the JVM system zone, same as submissions.created_at.
  @Column(name = "start_at", nullable = false)
  private LocalDateTime startAt;

  @Column(name = "duration_minutes", nullable = false)
  private int durationMinutes;

  @Column(name = "created_at", nullable = false)
  private LocalDateTime createdAt;

  @PrePersist
  protected void onCreate() {
    if (this.createdAt == null) this.createdAt = LocalDateTime.now();
  }
}
