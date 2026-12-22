"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { KitIcon } from "@/components/DesignKit";
import { getMyFriends } from "@/services/api";

export function FriendsTile({ userId }: { userId: number }) {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setCount(null);
    void getMyFriends(controller.signal).then((friends) => {
      if (!controller.signal.aborted) setCount(friends.length);
    }).catch(() => {
      if (!controller.signal.aborted) setCount(null);
    });
    return () => controller.abort();
  }, [userId]);

  const label = count === null
    ? "Друзья. Перейти к списку друзей"
    : `Друзья: ${count}. Перейти к списку друзей`;

  return <Link aria-label={label} className="kit-profile-tile kit-profile-tile-link" href="/friends">
    <KitIcon className="kit-profile-tile-icon" name="user" />
    <span className="kit-profile-tile-value">{count === null ? "—" : count}</span>
    <span className="kit-profile-tile-caption">Друзья</span>
  </Link>;
}
