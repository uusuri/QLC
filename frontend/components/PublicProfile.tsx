"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { Achievements } from "@/components/AchievementsGrid";
import { ActivityCalendar } from "@/components/ActivityCalendar";
import { useAuth } from "@/components/AuthProvider";
import { FriendshipActions } from "@/components/FriendshipActions";
import { PageState } from "@/components/PageState";
import { ProfileArt } from "@/components/ProfileArt";
import { SocialUser, UserAvatar } from "@/components/SocialUser";
import { SiteFooter } from "@/components/SiteFooter";
import { Button, Panel, PanelBody } from "@/components/ui";
import { getPublicProfile, getUserActivity, getUserFriends } from "@/services/api";
import { ratingTitle } from "@/services/rating";
import type { FriendUserDto, UserActivityDto, UserProfileDto } from "@/types";

const number = new Intl.NumberFormat("ru-RU");

function PublicProfileContent({ username }: { username: string }) {
  const [profile, setProfile] = useState<UserProfileDto | null>(null);
  const [activity, setActivity] = useState<UserActivityDto | null>(null);
  const [friends, setFriends] = useState<FriendUserDto[] | null>(null);
  const [error, setError] = useState("");
  const [detailsError, setDetailsError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const active = useRef(false);
  const loadVersion = useRef(0);

  const reload = useCallback(async (signal?: AbortSignal) => {
    const version = ++loadVersion.current;
    const current = () => active.current && version === loadVersion.current && !signal?.aborted;
    const person = await getPublicProfile(username, signal);
    if (!current()) return;
    setProfile(person);
    setError("");
    setDetailsError("");
    setActivity(null);
    setFriends(null);
    if (!person.accessible) return;
    try {
      const [events, connections] = await Promise.all([getUserActivity(username, signal), getUserFriends(username, signal)]);
      if (current()) {
        setActivity(events);
        setFriends(connections);
      }
    } catch (err) {
      if (current()) setDetailsError(err instanceof Error ? err.message : "Не удалось загрузить активность и друзей.");
    }
  }, [username]);

  useEffect(() => {
    const controller = new AbortController();
    active.current = true;
    setProfile(null);
    setError("");
    setDetailsError("");
    setActivity(null);
    setFriends(null);
    void reload(controller.signal).catch(err => {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Не удалось открыть профиль.");
    });
    return () => {
      active.current = false;
      loadVersion.current += 1;
      controller.abort();
    };
  }, [attempt, reload]);

  if (error) return <PageState eyebrow="Профиль" title="Профиль недоступен" text={error} />;
  if (!profile) return <PageState eyebrow="Профиль" title="Загрузка…" text="Получаем данные пользователя." />;

  const profileTitle = profile.rating !== null ? ratingTitle(profile.rating) : "";

  return <div className="kit-shell"><main className="kit-page kit-social" id="main-content" tabIndex={-1}>
    <div className="kit-back-row"><Link className="qlc-text-link" href="/">← На главную</Link></div>
    <header className="flex flex-wrap items-center gap-4 border-b border-line py-5">
      <UserAvatar authenticated={profile.relationship === "SELF" && profile.privateProfile} large user={profile} />
      <div className="min-w-0 flex-1">
        <h1 className="break-words text-2xl sm:text-3xl">@{profile.username}</h1>
        {profile.privateProfile && <p className="mt-1 text-xs text-muted">Закрытый профиль</p>}
      </div>
      <FriendshipActions onChange={() => reload()} relationship={profile.relationship} target={profile} />
      {profile.accessible && <div className="min-w-0 max-w-full"><ProfileArt text={profile.profileArtText} /></div>}
    </header>
    {!profile.accessible ? null
      : <>
        <dl className="kit-stats"><div><dt>Решено задач</dt><dd>{number.format(profile.solvedTasks ?? 0)}</dd></div><div><dt>Отправок решений</dt><dd>{number.format(profile.submissionCount ?? 0)}</dd></div><div><dt>Друзья</dt><dd>{number.format(profile.friendCount ?? 0)}</dd></div></dl>
        {profile.accessible && profile.rating !== null && <Panel className="my-4"><PanelBody className="!p-4">
          <p className="text-sm text-paper">Рейтинг {number.format(profile.rating)}{profileTitle && ` · ${profileTitle}`}</p>
        </PanelBody></Panel>}
        {detailsError ? <Panel className="my-8"><PanelBody><p className="text-sm text-[#FF8074]" role="alert">{detailsError}</p><Button className="mt-4" onClick={() => setAttempt(value => value + 1)} variant="secondary">Повторить загрузку</Button></PanelBody></Panel>
          : <>
            <Panel className="my-4"><PanelBody className="!p-4">{activity ? <ActivityCalendar activity={activity} own={profile.relationship === "SELF"} /> : <p className="text-xs text-muted" role="status">Загрузка…</p>}</PanelBody></Panel>
            <Panel className="my-4"><PanelBody className="!p-4"><h2 className="mb-2 text-base">Друзья{friends ? ` · ${friends.length}` : ""}</h2>{friends ? friends.length ? friends.map(person => <SocialUser key={person.id} user={person} />) : <p className="text-xs text-muted">Пока пусто.</p> : <p className="text-xs text-muted" role="status">Загрузка…</p>}</PanelBody></Panel>
          </>}
        <Achievements key={`achievements:${profile.username}`} username={profile.username} />
      </>}
    <Link className="qlc-text-link my-8 inline-block text-sm" href="/">К курсам →</Link>
  </main><SiteFooter /></div>;
}

export function PublicProfile({ username }: { username: string }) {
  const { user, loading } = useAuth();
  if (loading) return <PageState eyebrow="Профиль" title="Загрузка…" text="Проверяем сессию." />;
  return <PublicProfileContent key={`${username}:${user?.id ?? "anonymous"}`} username={username} />;
}
