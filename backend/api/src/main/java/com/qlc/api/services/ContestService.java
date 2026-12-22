package com.qlc.api.services;

import com.qlc.api.exceptions.ResourceNotFoundException;
import com.qlc.api.models.dtos.ContestDto;
import com.qlc.api.models.dtos.ContestLeaderboard;
import com.qlc.api.models.dtos.ContestSubmissionItem;
import com.qlc.api.models.dtos.ContestTaskSummary;
import com.qlc.api.models.dtos.LearnerTaskDTO;
import com.qlc.api.models.requests.AnswerRequest;
import com.qlc.api.models.requests.CodeRunRequest;
import com.qlc.api.models.requests.CreateContestRequest;
import com.qlc.api.models.requests.SubmissionRequest;
import com.qlc.api.models.responses.SubmissionCreatedResponse;
import com.qlc.api.models.responses.SubmissionResponse;
import com.qlc.api.repositories.TaskRepository;
import com.qlc.shared.model.entities.Task;
import com.qlc.shared.runs.CodeRunResult;
import com.qlc.shared.services.RatingService;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Base64;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ContestService {
  private static final int MAX_TASKS = 13;
  private static final int MAX_DESCRIPTION_LENGTH = 50_000;
  private static final int MIN_DURATION_MINUTES = 15;
  private static final int MAX_DURATION_MINUTES = 1440;
  private static final long MIN_CREATOR_RATING = 1000L;

  private static final String CONTEST_SELECT = """
      SELECT c.id, c.title, c.description_md, c.invite_token, c.created_by,
             c.start_at, c.duration_minutes, c.jury_sees_submissions, c.organizer_participates,
             c.created_at, u.username AS creator_username
      FROM contests c
      JOIN users u ON u.id = c.created_by
      """;

  private static final RowMapper<ContestRow> CONTEST_MAPPER = (rs, number) -> new ContestRow(
      rs.getLong("id"),
      rs.getString("title"),
      rs.getString("description_md"),
      rs.getString("invite_token"),
      rs.getLong("created_by"),
      rs.getObject("start_at", LocalDateTime.class),
      rs.getInt("duration_minutes"),
      rs.getBoolean("jury_sees_submissions"),
      rs.getBoolean("organizer_participates"),
      rs.getObject("created_at", LocalDateTime.class),
      rs.getString("creator_username"));

  private final JdbcTemplate jdbc;
  private final RatingService ratings;
  private final CourseService courses;
  private final TaskRepository tasks;
  private final SubmissionService submissions;
  private final InstantAnswerService answers;
  private final CodeRunService runs;
  private final ContestScoringService scoring;
  private final SecureRandom secureRandom = new SecureRandom();

  public ContestService(JdbcTemplate jdbc, RatingService ratings, CourseService courses,
      TaskRepository tasks, SubmissionService submissions, InstantAnswerService answers,
      CodeRunService runs, ContestScoringService scoring) {
    this.jdbc = jdbc;
    this.ratings = ratings;
    this.courses = courses;
    this.tasks = tasks;
    this.submissions = submissions;
    this.answers = answers;
    this.runs = runs;
    this.scoring = scoring;
  }

  @Transactional
  public ContestDto create(CreateContestRequest request, Long userId) {
    if (userId == null) {
      throw new AccessDeniedException("Authentication required");
    }
    if (ratings.totalRating(userId) <= MIN_CREATOR_RATING) {
      throw new AccessDeniedException("Contest creation requires rating above 1000");
    }
    if (request == null) {
      throw new IllegalArgumentException("Request body is required");
    }

    String title = request.title() == null ? null : request.title().trim();
    if (title == null || title.isEmpty() || title.length() > 200) {
      throw new IllegalArgumentException("Title must be between 1 and 200 characters");
    }
    String descriptionMd = request.descriptionMd();
    if (descriptionMd != null && descriptionMd.length() > MAX_DESCRIPTION_LENGTH) {
      throw new IllegalArgumentException("Description is too long");
    }
    Integer durationMinutes = request.durationMinutes();
    if (durationMinutes == null
        || durationMinutes < MIN_DURATION_MINUTES || durationMinutes > MAX_DURATION_MINUTES) {
      throw new IllegalArgumentException("Duration must be between 15 and 1440 minutes");
    }
    Instant startInstant = parseStartAt(request.startAt());

    List<Long> taskIds = request.taskIds();
    if (taskIds == null || taskIds.isEmpty() || taskIds.size() > MAX_TASKS) {
      throw new IllegalArgumentException("Contest must contain between 1 and 13 tasks");
    }
    if (taskIds.stream().anyMatch(Objects::isNull)) {
      throw new IllegalArgumentException("Task ids must not be null");
    }
    if (new HashSet<>(taskIds).size() != taskIds.size()) {
      throw new IllegalArgumentException("Contest tasks must be unique");
    }
    for (Long taskId : taskIds) {
      Integer available = jdbc.queryForObject("""
          SELECT COUNT(*)
          FROM tasks t
          JOIN lessons l ON l.id = t.lesson_id
          JOIN modules m ON m.id = l.module_id
          JOIN courses c ON c.id = m.course_id
          WHERE t.id = ? AND l.published = TRUE AND c.published = TRUE
            AND COALESCE(c.price, 0) = 0 AND COALESCE(c.price_in_stars, 0) = 0
          """, Integer.class, taskId);
      if (available == null || available == 0) {
        throw new IllegalArgumentException("Task is not available or belongs to a paid course: " + taskId);
      }
    }

    boolean jurySeesSubmissions = Boolean.TRUE.equals(request.jurySeesSubmissions());
    boolean organizerParticipates = request.organizerParticipates() == null
        || request.organizerParticipates();
    LocalDateTime startAtLocal = LocalDateTime.ofInstant(startInstant, zone());
    String inviteToken = generateInviteToken();
    jdbc.update("""
        INSERT INTO contests (title, description_md, invite_token, created_by, start_at,
                              duration_minutes, jury_sees_submissions, organizer_participates, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, title, descriptionMd, inviteToken, userId, startAtLocal, durationMinutes,
        jurySeesSubmissions, organizerParticipates, LocalDateTime.now());
    Long contestId = jdbc.queryForObject(
        "SELECT id FROM contests WHERE invite_token = ?", Long.class, inviteToken);
    for (int index = 0; index < taskIds.size(); index++) {
      jdbc.update("INSERT INTO contest_tasks (contest_id, task_id, position) VALUES (?, ?, ?)",
          contestId, taskIds.get(index), (short) (index + 1));
    }
    if (organizerParticipates) {
      jdbc.update("INSERT INTO contest_participants (contest_id, user_id, joined_at) VALUES (?, ?, ?)",
          contestId, userId, LocalDateTime.now());
    }
    return toDto(requireContest(contestId), userId);
  }

  @Transactional(readOnly = true)
  public List<ContestDto> listMine(Long userId) {
    return jdbc.query(CONTEST_SELECT + """
        WHERE c.created_by = ?
           OR EXISTS (SELECT 1 FROM contest_participants p
                      WHERE p.contest_id = c.id AND p.user_id = ?)
        ORDER BY c.created_at DESC, c.id DESC
        """, CONTEST_MAPPER, userId, userId).stream()
        .map(row -> toDto(row, userId))
        .toList();
  }

  @Transactional(readOnly = true)
  public ContestDto get(long contestId, Long userId) {
    ContestRow row = requireContest(contestId);
    requireParticipant(row, userId);
    return toDto(row, userId);
  }

  @Transactional
  public ContestDto join(String token, Long userId) {
    if (token == null || token.isBlank()) {
      throw new ResourceNotFoundException("Contest invite not found");
    }
    List<ContestRow> rows = jdbc.query(CONTEST_SELECT + " WHERE c.invite_token = ?",
        CONTEST_MAPPER, token.trim());
    if (rows.isEmpty()) {
      throw new ResourceNotFoundException("Contest invite not found");
    }
    ContestRow row = rows.get(0);
    insertParticipant(row.id(), userId);
    return toDto(row, userId);
  }

  private void insertParticipant(long contestId, Long userId) {
    LocalDateTime joinedAt = LocalDateTime.now();
    Boolean postgres = jdbc.execute((org.springframework.jdbc.core.ConnectionCallback<Boolean>) connection ->
        connection.getMetaData().getDatabaseProductName().toLowerCase(java.util.Locale.ROOT).contains("postgres"));
    if (Boolean.TRUE.equals(postgres)) {
      jdbc.update("""
          INSERT INTO contest_participants (contest_id, user_id, joined_at)
          VALUES (?, ?, ?)
          ON CONFLICT (contest_id, user_id) DO NOTHING
          """, contestId, userId, joinedAt);
    } else {
      // H2 (tests) does not parse ON CONFLICT; keep the same idempotent behaviour.
      Integer existing = jdbc.queryForObject(
          "SELECT COUNT(*) FROM contest_participants WHERE contest_id = ? AND user_id = ?",
          Integer.class, contestId, userId);
      if (existing == null || existing == 0) {
        jdbc.update("INSERT INTO contest_participants (contest_id, user_id, joined_at) VALUES (?, ?, ?)",
            contestId, userId, joinedAt);
      }
    }
  }

  @Transactional(readOnly = true)
  public LearnerTaskDTO getTask(long contestId, int position, Long userId) {
    ContestRow row = requireContest(contestId);
    requireParticipant(row, userId);
    Long taskId = requireTaskId(row.id(), position);
    requireStarted(row);
    Task task = tasks.findById(taskId)
        .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
    return courses.mapToLearnerTaskDTO(task);
  }

  public SubmissionCreatedResponse submitCode(long contestId, int position, SubmissionRequest request,
      String idempotencyKey, Long userId) {
    ContestRow row = requireContest(contestId);
    requireActualParticipant(row, userId);
    Long taskId = requireTaskId(row.id(), position);
    requireStarted(row);
    return submissions.createContestSubmission(taskId, request, idempotencyKey, userId, row.id());
  }

  public SubmissionResponse submitAnswer(long contestId, int position, AnswerRequest request, Long userId) {
    ContestRow row = requireContest(contestId);
    requireActualParticipant(row, userId);
    Long taskId = requireTaskId(row.id(), position);
    requireStarted(row);
    return answers.submitContest(taskId, request, userId, row.id());
  }

  public CodeRunResult run(long contestId, int position, CodeRunRequest request, Long userId) {
    ContestRow row = requireContest(contestId);
    requireActualParticipant(row, userId);
    Long taskId = requireTaskId(row.id(), position);
    requireStarted(row);
    return runs.createForContest(taskId, userId, request);
  }

  @Transactional(readOnly = true)
  public List<ContestSubmissionItem> submissions(long contestId, Long userId) {
    ContestRow row = requireContest(contestId);
    if (userId == null || userId.longValue() != row.createdBy()) {
      throw new AccessDeniedException("Contest jury access denied");
    }
    if (!row.jurySeesSubmissions()) {
      throw new AccessDeniedException("Contest jury cannot see submissions");
    }
    return jdbc.query("""
        SELECT s.id, u.username, s.task_id, s.language, s.status, s.verdict,
               s.execution_time, s.memory_used, s.created_at, s.source_code, s.submitted_answer,
               CASE WHEN t.id IS NULL THEN NULL ELSE ct.position END AS task_position
        FROM submissions s
        LEFT JOIN users u ON u.id = s.user_id
        LEFT JOIN contest_tasks ct ON ct.contest_id = s.contest_id AND ct.task_id = s.task_id
        LEFT JOIN tasks t ON t.id = s.task_id
        WHERE s.contest_id = ?
        ORDER BY s.created_at DESC, s.id DESC
        LIMIT 500
        """, (rs, number) -> {
      Number position = (Number) rs.getObject("task_position");
      return new ContestSubmissionItem(
          rs.getObject("id", java.util.UUID.class),
          rs.getString("username"),
          position == null ? null : position.intValue(),
          rs.getLong("task_id"),
          rs.getString("language"),
          rs.getString("status"),
          rs.getString("verdict"),
          rs.getObject("execution_time", Long.class),
          rs.getObject("memory_used", Long.class),
          rs.getObject("created_at", LocalDateTime.class),
          rs.getString("source_code"),
          rs.getString("submitted_answer"));
    }, contestId);
  }

  @Transactional(readOnly = true)
  public ContestLeaderboard leaderboard(long contestId, Long userId) {
    ContestRow row = requireContest(contestId);
    requireParticipant(row, userId);
    Instant startInstant = startInstant(row);
    Instant endInstant = endInstant(row, startInstant);
    LocalDateTime endLocal = LocalDateTime.ofInstant(endInstant, zone());
    List<ContestScoringService.Standing> standings =
        scoring.standings(row.id(), row.startAt(), endLocal);
    List<ContestLeaderboard.Entry> entries = standings.stream()
        .map(ContestService::toEntry)
        .toList();
    ContestLeaderboard.Entry me = standings.stream()
        .filter(standing -> Objects.equals(standing.userId(), userId))
        .findFirst()
        .map(ContestService::toEntry)
        .orElse(null);
    return new ContestLeaderboard(entries, me, status(startInstant, endInstant));
  }

  private ContestDto toDto(ContestRow row, Long userId) {
    Instant startInstant = startInstant(row);
    Instant endInstant = endInstant(row, startInstant);
    boolean isCreator = userId != null && userId.longValue() == row.createdBy();
    Long participantCount = jdbc.queryForObject(
        "SELECT COUNT(*) FROM contest_participants WHERE contest_id = ?", Long.class, row.id());
    return new ContestDto(
        row.id(),
        row.title(),
        row.descriptionMd(),
        startInstant.toString(),
        endInstant.toString(),
        row.durationMinutes(),
        status(startInstant, endInstant),
        row.creatorUsername(),
        isCreator,
        isCreator ? row.inviteToken() : null,
        participantCount == null ? 0 : participantCount,
        contestTasks(row.id()),
        row.jurySeesSubmissions(),
        row.organizerParticipates());
  }

  private List<ContestTaskSummary> contestTasks(long contestId) {
    return jdbc.query("""
        SELECT ct.position, ct.task_id, t.task_type, t.difficulty, l.name AS lesson_name
        FROM contest_tasks ct
        JOIN tasks t ON t.id = ct.task_id
        JOIN lessons l ON l.id = t.lesson_id
        WHERE ct.contest_id = ?
        ORDER BY ct.position ASC
        """, (rs, number) -> new ContestTaskSummary(
        rs.getInt("position"),
        rs.getLong("task_id"),
        rs.getString("task_type"),
        rs.getInt("difficulty"),
        rs.getString("lesson_name")), contestId);
  }

  private ContestRow requireContest(long contestId) {
    List<ContestRow> rows = jdbc.query(CONTEST_SELECT + " WHERE c.id = ?", CONTEST_MAPPER, contestId);
    if (rows.isEmpty()) {
      throw new ResourceNotFoundException("Contest not found");
    }
    return rows.get(0);
  }

  private void requireParticipant(ContestRow row, Long userId) {
    if (userId == null) {
      throw new AccessDeniedException("Contest access denied");
    }
    if (userId.longValue() == row.createdBy()) {
      return;
    }
    requireActualParticipant(row, userId);
  }

  private void requireActualParticipant(ContestRow row, Long userId) {
    if (userId == null) {
      throw new AccessDeniedException("Contest participation required");
    }
    Integer count = jdbc.queryForObject(
        "SELECT COUNT(*) FROM contest_participants WHERE contest_id = ? AND user_id = ?",
        Integer.class, row.id(), userId);
    if (count == null || count == 0) {
      throw new AccessDeniedException("Contest participation required");
    }
  }

  private Long requireTaskId(long contestId, int position) {
    List<Long> ids = jdbc.query(
        "SELECT task_id FROM contest_tasks WHERE contest_id = ? AND position = ?",
        (rs, number) -> rs.getLong("task_id"), contestId, (short) position);
    if (ids.isEmpty()) {
      throw new ResourceNotFoundException("Task not found in contest");
    }
    return ids.get(0);
  }

  private void requireStarted(ContestRow row) {
    if (Instant.now().isBefore(startInstant(row))) {
      throw new AccessDeniedException("Contest has not started yet");
    }
  }

  private static ContestLeaderboard.Entry toEntry(ContestScoringService.Standing standing) {
    return new ContestLeaderboard.Entry(
        standing.rank(), standing.username(), standing.solved(), standing.penaltyMinutes());
  }

  private Instant startInstant(ContestRow row) {
    return row.startAt().atZone(zone()).toInstant();
  }

  private Instant endInstant(ContestRow row, Instant startInstant) {
    return startInstant.plus(Duration.ofMinutes(row.durationMinutes()));
  }

  private String status(Instant startInstant, Instant endInstant) {
    Instant now = Instant.now();
    if (now.isBefore(startInstant)) {
      return "UPCOMING";
    }
    if (now.isBefore(endInstant)) {
      return "ACTIVE";
    }
    return "ENDED";
  }

  private Instant parseStartAt(String raw) {
    if (raw == null || raw.isBlank()) {
      throw new IllegalArgumentException("startAt is required");
    }
    try {
      return OffsetDateTime.parse(raw.trim(), DateTimeFormatter.ISO_OFFSET_DATE_TIME).toInstant();
    } catch (DateTimeParseException exception) {
      throw new IllegalArgumentException("startAt must be an ISO-8601 UTC timestamp");
    }
  }

  private String generateInviteToken() {
    byte[] bytes = new byte[32];
    secureRandom.nextBytes(bytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }

  private static ZoneId zone() {
    return ZoneId.systemDefault();
  }

  private record ContestRow(
      long id,
      String title,
      String descriptionMd,
      String inviteToken,
      long createdBy,
      LocalDateTime startAt,
      int durationMinutes,
      boolean jurySeesSubmissions,
      boolean organizerParticipates,
      LocalDateTime createdAt,
      String creatorUsername) {
  }
}
