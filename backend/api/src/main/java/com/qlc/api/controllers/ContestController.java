package com.qlc.api.controllers;

import com.qlc.api.models.dtos.ContestDto;
import com.qlc.api.models.dtos.ContestLeaderboard;
import com.qlc.api.models.dtos.ContestSubmissionItem;
import com.qlc.api.models.dtos.LearnerTaskDTO;
import com.qlc.api.models.requests.AnswerRequest;
import com.qlc.api.models.requests.CodeRunRequest;
import com.qlc.api.models.requests.CreateContestRequest;
import com.qlc.api.models.requests.SubmissionRequest;
import com.qlc.api.models.responses.SubmissionCreatedResponse;
import com.qlc.api.models.responses.SubmissionResponse;
import com.qlc.api.security.UserDetailsImpl;
import com.qlc.api.services.ContestService;
import com.qlc.shared.runs.CodeRunResult;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/contests")
@PreAuthorize("isAuthenticated()")
public class ContestController {
  private final ContestService contests;

  public ContestController(ContestService contests) {
    this.contests = contests;
  }

  @PostMapping
  public ResponseEntity<ContestDto> create(@RequestBody CreateContestRequest request,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    return response(HttpStatus.CREATED, contests.create(request, principal.getId()));
  }

  @GetMapping
  public ResponseEntity<List<ContestDto>> list(@AuthenticationPrincipal UserDetailsImpl principal) {
    return response(HttpStatus.OK, contests.listMine(principal.getId()));
  }

  @GetMapping("/{id}")
  public ResponseEntity<ContestDto> get(@PathVariable Long id,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    return response(HttpStatus.OK, contests.get(id, principal.getId()));
  }

  @PostMapping("/join/{token}")
  public ResponseEntity<ContestDto> join(@PathVariable String token,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    return response(HttpStatus.OK, contests.join(token, principal.getId()));
  }

  @GetMapping("/{id}/tasks/{position}")
  public ResponseEntity<LearnerTaskDTO> task(@PathVariable Long id, @PathVariable int position,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    return response(HttpStatus.OK, contests.getTask(id, position, principal.getId()));
  }

  @PostMapping("/{id}/tasks/{position}/submissions")
  public ResponseEntity<SubmissionCreatedResponse> submitCode(@PathVariable Long id,
      @PathVariable int position, @Valid @RequestBody SubmissionRequest request,
      @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    return response(HttpStatus.ACCEPTED,
        contests.submitCode(id, position, request, idempotencyKey, principal.getId()));
  }

  @PostMapping("/{id}/tasks/{position}/answers")
  public ResponseEntity<SubmissionResponse> submitAnswer(@PathVariable Long id,
      @PathVariable int position, @Valid @RequestBody AnswerRequest request,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    return response(HttpStatus.CREATED,
        contests.submitAnswer(id, position, request, principal.getId()));
  }

  @PostMapping("/{id}/tasks/{position}/runs")
  public ResponseEntity<CodeRunResult> run(@PathVariable Long id, @PathVariable int position,
      @Valid @RequestBody CodeRunRequest request,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    return response(HttpStatus.ACCEPTED, contests.run(id, position, request, principal.getId()));
  }

  @GetMapping("/{id}/leaderboard")
  public ResponseEntity<ContestLeaderboard> leaderboard(@PathVariable Long id,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    return response(HttpStatus.OK, contests.leaderboard(id, principal.getId()));
  }

  @GetMapping("/{id}/submissions")
  public ResponseEntity<List<ContestSubmissionItem>> submissions(@PathVariable Long id,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    return response(HttpStatus.OK, contests.submissions(id, principal.getId()));
  }

  private <T> ResponseEntity<T> response(HttpStatus status, T body) {
    return ResponseEntity.status(status)
        .cacheControl(CacheControl.noStore())
        .varyBy("Authorization")
        .body(body);
  }
}
