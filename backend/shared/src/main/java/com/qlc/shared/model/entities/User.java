package com.qlc.shared.model.entities;

import com.qlc.shared.model.enums.Role;

import java.util.Set;
import java.util.HashSet;
import java.time.LocalDateTime;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.Getter;

@Entity
@Table(name = "users")
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class User {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(unique = true)
  private Long tgId;

  @Column(nullable = false, unique = true)
  private String username;

  @Column(nullable = false)
  private String password;

  @Column(nullable = false, unique = true)
  private String email;

  @Column(name = "email_verified", nullable = false)
  private boolean emailVerified;

  @Column(name = "auth_version", nullable = false)
  private int authVersion;

  @Column(name = "private_profile", nullable = false)
  private boolean privateProfile;

  @Column(nullable = false)
  private boolean banned;

  @Column(name = "ban_reason", length = 500)
  private String banReason;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false)
  private Role role;

  @ManyToMany
  @JoinTable(name = "user_registration_courses", joinColumns = @JoinColumn(name = "user_id"), inverseJoinColumns = @JoinColumn(name = "course_id"))
  private Set<Course> selectedOnRegistration = new HashSet<>();

  @ManyToMany(mappedBy = "students")
  private Set<Course> boughtCourses = new HashSet<>();

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "last_learning_task_id")
  private Task lastLearningTask;

  @Column(name = "registration_date", nullable = false)
  private LocalDateTime registrationDate;
}
