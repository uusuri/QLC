package com.qlc.shared.model.entities;

import com.qlc.shared.model.enums.SubmissionStatus;
import com.qlc.shared.model.enums.Verdict;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "submissions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@ToString(exclude = { "task", "user" })
public class Submission {
  @Id
  private UUID id;

  @Version
  private Long version;

  @Column(name = "idempotency_key", length = 100, unique = true)
  private String idempotencyKey;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "task_id", nullable = false)
  private Task task;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "user_id")
  private User user;

  @Column(length = 50)
  private String language;

  @Column(name = "source_code", columnDefinition = "TEXT")
  private String sourceCode;

  @Column(name = "submitted_answer", columnDefinition = "TEXT")
  private String submittedAnswer;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 50)
  private SubmissionStatus status;

  @Enumerated(EnumType.STRING)
  @Column(length = 50)
  private Verdict verdict;

  // Historical attempts remain available after the one-time learning progress reset.
  @Builder.Default
  @Column(name = "counts_for_progress", nullable = false)
  private boolean countsForProgress = true;

  // Non-null for private contest attempts; contest submissions never affect global rating/progress.
  @Column(name = "contest_id")
  private Long contestId;

  @Column(name = "execution_time")
  private Long executionTime;

  @Column(name = "memory_used")
  private Long memoryUsed;

  @Column(name = "safe_message", columnDefinition = "TEXT")
  private String safeMessage;

  @Column(name = "created_at", nullable = false)
  private LocalDateTime createdAt;

  @Column(name = "started_at")
  private LocalDateTime startedAt;

  @Column(name = "queued_at")
  private LocalDateTime queuedAt;

  @Column(name = "execution_token")
  private UUID executionToken;

  @Column(name = "retry_count", nullable = false)
  private int retryCount;

  @PrePersist
  protected void onCreate() {
    if (this.id == null) {
      this.id = UUID.randomUUID();
    }
    this.createdAt = LocalDateTime.now();
    this.queuedAt = this.createdAt;
  }
}
