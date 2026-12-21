"use client";

import { useEffect, useRef, useState } from "react";
import { getPublicProfile, updateProfileArtText } from "@/services/api";

export function validateProfileArtText(text: string): string {
  if (text.length > 4000 || text.split("\n").length > 40) return "Не более 4000 символов и 40 строк.";
  if (/[\p{Cc}\p{Cf}\u2028\u2029\uD800-\uDFFF]/u.test(text.replace(/\n/g, ""))) {
    return "Текст содержит недопустимые управляющие символы.";
  }
  return "";
}

export function ProfileArt({ text }: { text: string | null | undefined }) {
  if (!text) return null;
  return <figure aria-label="Текст профиля" className="m-0 min-w-0 max-w-full overflow-x-auto text-acid">
    <pre className="m-0 whitespace-pre font-mono text-sm leading-tight">{text}</pre>
  </figure>;
}

export function ProfileArtEditor({ username, userId }: { username: string; userId: number }) {
  const [draft, setDraft] = useState("");
  const [saved, setSaved] = useState("");
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);
  const alive = useRef(true);
  const savingRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void getPublicProfile(username, controller.signal).then(profile => {
      if (controller.signal.aborted) return;
      if (!profile.accessible || profile.id !== userId) throw new Error("Аккаунт изменился. Обновите страницу.");
      setDraft(profile.profileArtText ?? "");
      setSaved(profile.profileArtText ?? "");
      setLoaded(true);
    }).catch(err => {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Не удалось загрузить текст.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [username, userId, attempt]);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  async function save() {
    if (savingRef.current || !loaded || loading) return;
    const validation = validateProfileArtText(draft);
    if (validation) { setError(validation); setMessage(""); return; }
    savingRef.current = true;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const result = await updateProfileArtText(userId, draft || null);
      if (alive.current) {
        setSaved(result.profileArtText ?? "");
        setMessage("Сохранено.");
      }
    } catch (err) {
      if (alive.current) setError(`${err instanceof TypeError ? "Нет связи с сервером." : err instanceof Error ? err.message : "Ошибка сохранения."} Текст остался в поле; скопируйте его перед уходом. Результат на сервере мог измениться.`);
    } finally {
      savingRef.current = false;
      if (alive.current) setSaving(false);
    }
  }

  return <div className="col-span-full min-w-0 w-full md:col-span-1">
    <label htmlFor="profile-art-text" className="text-xs text-muted">Текст профиля</label>
    <textarea id="profile-art-text" className="mt-2 block h-32 w-full min-w-0 resize-y overflow-auto rounded border border-line bg-transparent p-2 font-mono text-sm text-white" wrap="off"
      value={draft} disabled={!loaded || loading || saving} onChange={event => { setDraft(event.target.value); setError(""); setMessage(""); }} />
    <p className="mt-1 text-xs text-muted">До 4000 символов и 40 строк. Пробелы и переносы сохраняются.</p>
    <div className="mt-2 flex flex-wrap gap-3 text-xs">
      <button type="button" className="text-acid disabled:opacity-50" disabled={!loaded || loading || saving || draft === saved} onClick={() => void save()}>Сохранить</button>
      <button type="button" className="text-muted disabled:opacity-50" disabled={!loaded || loading || saving || !draft} onClick={() => { setDraft(""); setError(""); setMessage(""); }}>Очистить</button>
    </div>
    {loading && <p className="text-xs text-muted" role="status">Загрузка…</p>}
    {saving && <p className="text-xs text-muted" role="status">Сохраняем…</p>}
    {message && <p className="text-xs text-muted" role="status">{message}</p>}
    {error && <div role="alert" className="text-xs text-[#FF8074]">{error} {!loaded && !loading && <button type="button" className="underline" onClick={() => setAttempt(n => n + 1)}>Повторить</button>}</div>}
  </div>;
}
