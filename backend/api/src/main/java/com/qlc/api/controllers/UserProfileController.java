package com.qlc.api.controllers;

import com.qlc.api.models.dtos.FriendUser;
import com.qlc.api.security.UserDetailsImpl;
import com.qlc.api.services.UserPersonalizationService;
import com.qlc.api.services.UserProfileService;
import com.qlc.shared.model.entities.Personalization;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.Map;
import java.time.LocalDate;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

@RestController
@RequestMapping("/api/users")
public class UserProfileController {
  private static final JsonMapper EXACT_NUMBERS = JsonMapper.builder()
      .enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS)
      .enable(DeserializationFeature.USE_BIG_INTEGER_FOR_INTS).build();
  private final UserProfileService profiles;
  private final UserPersonalizationService userPersonalizationService;

  public UserProfileController(UserProfileService profiles, UserPersonalizationService userPersonalizationService) {
    this.profiles = profiles;
    this.userPersonalizationService = userPersonalizationService;
  }

  @GetMapping("/profiles/{username}")
  public ResponseEntity<UserProfileService.Profile> profile(@PathVariable String username,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    return noStore(profiles.profile(username, viewer(principal)));
  }

  @GetMapping("/profiles/{username}/activity")
  public ResponseEntity<UserProfileService.Activity> activity(@PathVariable String username,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    return noStore(profiles.activity(username, viewer(principal)));
  }

  @GetMapping("/profiles/{username}/friends")
  public ResponseEntity<List<FriendUser>> friends(@PathVariable String username,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    return noStore(profiles.profileFriends(username, viewer(principal)));
  }

  @GetMapping("/profiles/{username}/avatar")
  public ResponseEntity<byte[]> avatar(@PathVariable String username,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    Long userId = profiles.visibleUserId(username, viewer(principal));
    Personalization avatar = userPersonalizationService.findAvatarByUserId(userId)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Аватарка не загружена"));
    // TODO: implement
    // Personalization avatarFrame =
    // userPersonalizationService.findAvatarByUserId(userId)
    // .orElseGet(null);
    // Personalization avatarWithFrame = null;
    return ResponseEntity.ok().contentType(MediaType.parseMediaType(avatar.getContentType()))
        .cacheControl(CacheControl.noStore()).varyBy("Authorization")
        .header("X-Content-Type-Options", "nosniff").body(avatar.getContentData());
  }

  @GetMapping("/search")
  @PreAuthorize("isAuthenticated()")
  public ResponseEntity<List<FriendUser>> search(@RequestParam String q,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    return noStore(profiles.search(q, principal.getId()));
  }

  @PutMapping("/me/privacy")
  @PreAuthorize("isAuthenticated()")
  public ResponseEntity<UserProfileService.Privacy> privacy(@Valid @RequestBody PrivacyRequest request,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    return noStore(profiles.updatePrivacy(principal.getId(), request.privateProfile()));
  }

  @PutMapping("/me/profile-art")
  @PreAuthorize("isAuthenticated()")
  public ResponseEntity<UserProfileService.ProfileArt> profileArt(@RequestBody Map<String, Object> request,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    if (!request.containsKey("profileArtId")
        || !(request.get("profileArtId") == null || request.get("profileArtId") instanceof String)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Укажите идентификатор рисунка или null");
    }
    return noStore(profiles.updateProfileArt(principal.getId(), (String) request.get("profileArtId")));
  }

  @PutMapping("/me/profile-art-text")
  @PreAuthorize("isAuthenticated()")
  public ResponseEntity<UserProfileService.ProfileArtText> profileArtText(@RequestBody String body,
      @AuthenticationPrincipal UserDetailsImpl principal) {
    JsonNode request;
    try {
      request = EXACT_NUMBERS.readTree(body);
    } catch (JacksonException ex) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Некорректный запрос");
    }
    if (request == null || !request.isObject()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Некорректный запрос");
    }
    JsonNode id = request.get("userId");
    long userId;
    try {
      if (id == null || !id.isNumber()) throw new ArithmeticException();
      userId = id.decimalValue().longValueExact();
    } catch (ArithmeticException | NumberFormatException ex) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Укажите целый идентификатор аккаунта");
    }
    if (userId != principal.getId()) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Аккаунт изменился. Обновите страницу");
    }
    JsonNode text = request.get("profileArtText");
    if (text == null || !(text.isNull() || text.isString())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Укажите текст или null");
    }
    return noStore(profiles.updateProfileArtText(principal.getId(), text.isNull() ? null : text.textValue()));
  }

  @GetMapping("/me/activity")
  @PreAuthorize("isAuthenticated()")
  public ResponseEntity<UserProfileService.DailySubmissions> dailySubmissions(@RequestParam LocalDate date,
      @RequestParam(defaultValue = "0") int page, @AuthenticationPrincipal UserDetailsImpl principal) {
    return noStore(profiles.dailySubmissions(principal.getId(), date, page));
  }

  private Long viewer(UserDetailsImpl principal) {
    return principal == null ? null : principal.getId();
  }

  private <T> ResponseEntity<T> noStore(T body) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).varyBy("Authorization").body(body);
  }

  public record PrivacyRequest(@NotNull Boolean privateProfile) {
  }
}
