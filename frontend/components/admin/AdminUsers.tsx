"use client";

import type { FormEvent } from "react";

import { achievementIconPath } from "@/services/achievements";
import {
  adminAchievementEarnedLabel,
  adminAchievementOverrideLabel,
  adminBanStatusLabel,
  adminUserRoleLabel
} from "@/services/adminUsers";
import type { AdminUserAchievementsDto, AdminUserSearchDto } from "@/types";

const SEARCH_MIN_LENGTH = 2;

type AdminUsersSearchViewProps = {
  query: string;
  onQueryChange: (value: string) => void;
  onSubmit: () => void;
  onRetry: () => void;
  searching: boolean;
  error: string;
  results: AdminUserSearchDto[] | null;
  selectedId: number | null;
  onSelect: (user: AdminUserSearchDto) => void;
};

export function AdminUsersSearchView({
  query,
  onQueryChange,
  onSubmit,
  onRetry,
  searching,
  error,
  results,
  selectedId,
  onSelect
}: AdminUsersSearchViewProps) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit();
  };

  return <section aria-labelledby="admin-users-search-title" className="kit-admin-users-panel">
    <div className="kit-admin-users-heading">
      <div>
        <p className="qlc-eyebrow text-muted">Администрирование</p>
        <h2 id="admin-users-search-title">Поиск пользователей</h2>
      </div>
    </div>
    <form className="kit-admin-users-search" onSubmit={handleSubmit} role="search">
      <label className="sr-only" htmlFor="admin-user-search">Логин или email пользователя</label>
      <input
        aria-describedby="admin-user-search-hint"
        autoComplete="off"
        className="kit-admin-users-input"
        id="admin-user-search"
        maxLength={254}
        onChange={event => onQueryChange(event.target.value)}
        placeholder="Например, alice или alice@example.com"
        type="search"
        value={query}
      />
      <button
        className="kit-admin-users-button is-primary"
        disabled={searching || query.trim().length < SEARCH_MIN_LENGTH}
        type="submit"
      >
        {searching ? "Ищем…" : "Найти"}
      </button>
    </form>
    <p className="kit-admin-users-hint" id="admin-user-search-hint">
      Минимум {SEARCH_MIN_LENGTH} символа логина или email. Поиск запускается автоматически.
    </p>

    {searching && <p className="kit-admin-users-status" role="status">Ищем пользователей…</p>}

    {error && <div className="kit-admin-users-message is-error" role="alert">
      <p>{error}</p>
      {query.trim().length >= SEARCH_MIN_LENGTH && <button
        className="kit-admin-users-button is-small"
        onClick={onRetry}
        type="button"
      >
        Повторить поиск
      </button>}
    </div>}

    {!searching && !error && results && (results.length === 0
      ? <p className="kit-admin-users-empty" role="status">Пользователи не найдены.</p>
      : <ul aria-label="Найденные пользователи" className="kit-admin-users-results">
        {results.map(user => {
          const selected = selectedId === user.id;
          return <li key={user.id}>
            <button
              aria-pressed={selected}
              className={`kit-admin-user-result${selected ? " is-selected" : ""}`}
              onClick={() => onSelect(user)}
              type="button"
            >
              <span className="kit-admin-user-result-main">
                <strong>@{user.username}</strong>
                <span>{user.email}</span>
              </span>
              <span className="kit-admin-user-result-meta">
                <span className="kit-admin-user-role" title={user.role}>{adminUserRoleLabel(user.role)}</span>
                {user.banned && <span className="kit-admin-user-banned">Забанен</span>}
              </span>
            </button>
          </li>;
        })}
      </ul>)}
  </section>;
}

type AdminUserDetailsViewProps = {
  user: AdminUserSearchDto;
  isSelf: boolean;
  busy: boolean;
  error: string;
  banReason: string;
  banConfirming: boolean;
  onBanReasonChange: (value: string) => void;
  onRequestBan: () => void;
  onConfirmBan: () => void;
  onCancelBan: () => void;
  onUnban: () => void;
};

export function AdminUserDetailsView({
  user,
  isSelf,
  busy,
  error,
  banReason,
  banConfirming,
  onBanReasonChange,
  onRequestBan,
  onConfirmBan,
  onCancelBan,
  onUnban
}: AdminUserDetailsViewProps) {
  return <section aria-labelledby="admin-user-details-title" className="kit-admin-users-panel">
    <div className="kit-admin-users-heading">
      <div>
        <p className="qlc-eyebrow text-muted">Карточка пользователя</p>
        <h2 id="admin-user-details-title">@{user.username}</h2>
      </div>
      <span className={`kit-admin-user-status ${user.banned ? "is-banned" : "is-active"}`}>
        {adminBanStatusLabel(user.banned)}
      </span>
    </div>
    <dl className="kit-admin-users-facts">
      <div><dt>ID</dt><dd>{user.id}</dd></div>
    </dl>
    {user.banned && <p className="kit-admin-user-ban-reason">
      Причина бана: {user.banReason ?? "не указана"}
    </p>}

    {error && <p className="kit-admin-users-message is-error" role="alert">{error}</p>}
    {isSelf && <p className="kit-admin-users-hint">Нельзя изменить бан собственного аккаунта.</p>}

    {user.banned
      ? <div className="kit-admin-users-actions">
        <button
          className="kit-admin-users-button"
          disabled={busy || isSelf}
          onClick={onUnban}
          type="button"
        >
          {busy ? "Разбаниваем…" : "Разбанить"}
        </button>
      </div>
      : <div className="kit-admin-users-ban">
        <label className="kit-admin-users-field" htmlFor="admin-user-ban-reason">
          Причина бана (необязательно)
          <textarea
            disabled={busy || isSelf}
            id="admin-user-ban-reason"
            maxLength={500}
            onChange={event => onBanReasonChange(event.target.value)}
            placeholder="Например, нарушение правил"
            rows={2}
            value={banReason}
          />
        </label>
        {banConfirming
          ? <div aria-label="Подтверждение бана" className="kit-admin-users-confirm" role="group">
            <p>Забанить @{user.username}?</p>
            <div className="kit-admin-users-actions">
              <button
                autoFocus
                className="kit-admin-users-button is-danger"
                disabled={busy || isSelf}
                onClick={onConfirmBan}
                type="button"
              >
                {busy ? "Баним…" : "Подтвердить"}
              </button>
              <button
                className="kit-admin-users-button"
                disabled={busy}
                onClick={onCancelBan}
                type="button"
              >
                Отмена
              </button>
            </div>
          </div>
          : <div className="kit-admin-users-actions">
            <button
              className="kit-admin-users-button is-danger"
              disabled={busy || isSelf}
              onClick={onRequestBan}
              type="button"
            >
              Забанить
            </button>
          </div>}
      </div>}
  </section>;
}

type AdminAchievementsViewProps = {
  data: AdminUserAchievementsDto | null;
  loading: boolean;
  error: string;
  onRetry: () => void;
  busy: boolean;
  busyCode: string | null;
  actionError: string;
  actionSuccess: string;
  onSet: (code: string, granted: boolean | null) => void;
};

export function AdminAchievementsView({
  data,
  loading,
  error,
  onRetry,
  busy,
  busyCode,
  actionError,
  actionSuccess,
  onSet
}: AdminAchievementsViewProps) {
  return <section
    aria-busy={loading || busy}
    aria-labelledby="admin-achievements-title"
    className="kit-admin-achievements"
  >
    <div className="kit-admin-achievements-heading">
      <div>
        <p className="qlc-eyebrow text-muted">Ручная корректировка</p>
        <h2 id="admin-achievements-title">
          {data ? `Достижения @${data.username}` : "Достижения пользователя"}
        </h2>
      </div>
      {data && <p className="kit-admin-achievements-count">{data.items.length} шт.</p>}
    </div>

    {actionError && <p className="kit-admin-users-message is-error" role="alert">{actionError}</p>}
    {actionSuccess && <p className="kit-admin-users-message is-success" role="status">{actionSuccess}</p>}

    {loading
      ? <p className="kit-admin-users-status" role="status">Загружаем достижения…</p>
      : error
        ? <div className="kit-admin-users-message is-error" role="alert">
          <p>{error}</p>
          <button className="kit-admin-users-button is-small" onClick={onRetry} type="button">
            Повторить загрузку
          </button>
        </div>
        : data
          ? data.items.length === 0
            ? <p className="kit-admin-users-empty" role="status">Достижений пока нет.</p>
            : <div className="kit-admin-achievements-grid">
              {data.items.map(item => {
                const earnedLabel = adminAchievementEarnedLabel(item.earned);
                const overrideLabel = adminAchievementOverrideLabel(item.override);
                const itemBusy = busy && busyCode === item.code;
                return <article
                  aria-busy={itemBusy || undefined}
                  className={`kit-admin-achievement-card${item.earned ? " is-earned" : " is-locked"}`}
                  key={item.code}
                >
                  <img
                    alt=""
                    className="kit-admin-achievement-icon"
                    decoding="async"
                    height={48}
                    loading="lazy"
                    src={achievementIconPath(item.icon)}
                    width={48}
                  />
                  <h3 className="kit-admin-achievement-title">{item.title}</h3>
                  <p className="kit-admin-achievement-description">{item.description}</p>
                  <span className="kit-admin-achievement-category">{item.category}</span>
                  <div className="kit-admin-achievement-badges">
                    <span className={`kit-admin-achievement-badge${item.earned ? " is-earned" : ""}`}>{earnedLabel}</span>
                    {overrideLabel && <span className="kit-admin-achievement-badge is-override">{overrideLabel}</span>}
                  </div>
                  <div className="kit-admin-achievement-actions">
                    {item.override !== "granted" && <button
                      aria-label={`Выдать достижение «${item.title}»`}
                      className="kit-admin-users-button is-small"
                      disabled={busy}
                      onClick={() => onSet(item.code, true)}
                      type="button"
                    >
                      Выдать
                    </button>}
                    {item.override !== "revoked" && <button
                      aria-label={`Забрать достижение «${item.title}»`}
                      className="kit-admin-users-button is-small"
                      disabled={busy}
                      onClick={() => onSet(item.code, false)}
                      type="button"
                    >
                      Забрать
                    </button>}
                    {item.override !== null && <button
                      aria-label={`Сбросить ручную корректировку достижения «${item.title}»`}
                      className="kit-admin-users-button is-small"
                      disabled={busy}
                      onClick={() => onSet(item.code, null)}
                      type="button"
                    >
                      Сбросить
                    </button>}
                  </div>
                </article>;
              })}
            </div>
          : null}
  </section>;
}
