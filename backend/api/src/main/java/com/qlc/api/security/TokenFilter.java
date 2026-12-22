package com.qlc.api.security;

import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class TokenFilter extends OncePerRequestFilter {

  private final JWTCore jwtCore;
  private final JdbcTemplate jdbc;

  public TokenFilter(JWTCore jwtCore, JdbcTemplate jdbc) {
    this.jwtCore = jwtCore;
    this.jdbc = jdbc;
  }

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
      throws ServletException, IOException {

    String authHeader = request.getHeader("Authorization");

    if (authHeader != null && authHeader.startsWith("Bearer ")) {
      String jwt = authHeader.substring(7);
      try {
        Claims claims = jwtCore.parseClaims(jwt);
        if (jwtCore.isTokenValid(claims)) {
          String username = claims.getSubject();
          String role = claims.get("role", String.class);
          String email = claims.get("email", String.class);
          Number rawUserId = claims.get("userId", Number.class);
          Number rawAuthVersion = claims.get("authVersion", Number.class);
          if (role == null || email == null || rawUserId == null || rawAuthVersion == null) {
            throw new IllegalArgumentException("Token is missing required claims");
          }

          // Read fresh account state so a ban/auth_version bump is visible
          // immediately even within the same persistence context.
          List<TokenUser> rows = jdbc.query("""
              SELECT id, tg_id, username, email, password, role, auth_version, email_verified, banned
              FROM users WHERE id = ?
              """, (row, number) -> new TokenUser(
              row.getLong("id"),
              row.getObject("tg_id", Long.class),
              row.getString("username"),
              row.getString("email"),
              row.getString("password"),
              row.getString("role"),
              row.getInt("auth_version"),
              row.getBoolean("email_verified"),
              row.getBoolean("banned")), rawUserId.longValue());
          if (rows.isEmpty()) {
            throw new IllegalArgumentException("User no longer exists");
          }
          TokenUser user = rows.get(0);
          if (!user.username().equals(username) || !user.email().equals(email)
              || !user.role().equals(role)
              || user.authVersion() != rawAuthVersion.intValue()
              || user.banned()) {
            throw new IllegalArgumentException("Token was revoked");
          }
          UserDetailsImpl userDetails = new UserDetailsImpl(
              user.id(), user.tgId(), user.username(), user.email(), user.password(),
              user.role(), user.authVersion(), user.emailVerified(),
              List.of(new SimpleGrantedAuthority(user.role())));
          UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
              userDetails, null, userDetails.getAuthorities());
          SecurityContextHolder.getContext().setAuthentication(auth);
        }
      } catch (Exception e) {
        SecurityContextHolder.clearContext();
      }
    }

    filterChain.doFilter(request, response);
  }

  private record TokenUser(long id, Long tgId, String username, String email, String password, String role,
      int authVersion, boolean emailVerified, boolean banned) {
  }
}
