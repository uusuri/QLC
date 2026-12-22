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

const AUTOSAVE_DELAY_MS = 750;
const SAVED_MESSAGE_MS = 2000;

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
  const failedTextRef = useRef<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    failedTextRef.current = null;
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

  useEffect(() => {
    if (!loaded || loading || saving) return;
    if (draft === saved) return;
    if (failedTextRef.current === draft) return;
    const validation = validateProfileArtText(draft);
    if (validation) {
      setError(validation);
      setMessage("");
      return;
    }
    const timer = setTimeout(() => { void save(); }, AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft, saved, loaded, loading, saving, userId]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => {
      if (alive.current) setMessage("");
    }, SAVED_MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [message]);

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
        failedTextRef.current = null;
        setSaved(result.profileArtText ?? "");
        setMessage("Сохранено.");
      }
    } catch (err) {
      if (alive.current) {
        failedTextRef.current = draft;
        setMessage("");
        setError(`${err instanceof TypeError ? "Нет связи с сервером." : err instanceof Error ? err.message : "Ошибка сохранения."} Текст остался в поле. Автосохранение повторится после изменения текста. Результат на сервере мог измениться.`);
      }
    } finally {
      savingRef.current = false;
      if (alive.current) setSaving(false);
    }
  }

  return <div className="col-span-full min-w-0 w-full md:col-span-1">
    <label htmlFor="profile-art-text" className="text-xs text-muted">Текст профиля</label>
    <textarea id="profile-art-text" className="mt-2 block h-32 w-full min-w-0 resize-none overflow-auto rounded border border-line bg-transparent p-2 font-mono text-sm text-white" wrap="off"
      value={draft} disabled={!loaded || loading} onChange={event => { setDraft(event.target.value); failedTextRef.current = null; setError(""); setMessage(""); }} />
    {loading && <p className="text-xs text-muted" role="status">Загрузка…</p>}
    {saving && <p className="text-xs text-muted" role="status">Сохраняем…</p>}
    {message && <p className="text-xs text-muted" role="status">{message}</p>}
    {error && <div role="alert" className="text-xs text-[#FF8074]">{error} {!loaded && !loading && <button type="button" className="underline" onClick={() => setAttempt(n => n + 1)}>Повторить</button>}</div>}
  </div>;
}
