// Компонент выполняется в браузере: Monaco, localStorage и polling требуют client runtime.
"use client";

// dynamic нужен, чтобы Monaco не пытался рендериться на сервере.
import dynamic from "next/dynamic";
import type { Monaco } from "@monaco-editor/react";

// React-хуки держат draft, lifecycle submission и cleanup polling.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

// API-запросы идут только через service layer.
import {
  createContestSubmission,
  createSubmission,
  getSubmission
} from "@/services/api";

import { useAuth } from "@/components/AuthProvider";
import { courseLanguage } from "@/components/courseLanguages";
import { TaskHints } from "@/components/TaskHints";
import { CodeRunPanel } from "@/components/CodeRunPanel";
import { SubmissionHistory } from "@/components/SubmissionHistory";
import { canRestoreSubmission } from "@/services/submissionHistory";

// UI-kit компоненты фиксируют общий визуальный язык Sprint 2.
import {
  Alert,
  Button,
  ButtonLink,
  Panel,
  PanelBody,
  PanelHeader,
  Tabs
} from "@/components/ui";

// Типы backend DTO и submission response.
import type { SubmissionLanguage, LearnerTaskDto, SubmissionResponseDto, SubmissionHistoryDetailDto } from "@/types";

// Monaco загружается client-only, чтобы production build не падал на SSR.
// Локальная сборка редактора не зависит от доступности внешнего CDN.
const MonacoEditor = dynamic(async () => {
  const [{ default: Editor, loader }, monaco] = await Promise.all([
    import("@monaco-editor/react"),
    import("monaco-editor/esm/vs/editor/editor.api.js")
  ]);
  const editorWindow = window as Window & {
    MonacoEnvironment?: { getWorker: () => Worker };
  };
  editorWindow.MonacoEnvironment = {
    getWorker: () => new Worker(
      new URL("monaco-editor/esm/vs/editor/editor.worker.js", import.meta.url),
      { type: "module", name: "qlc-editor" }
    )
  };
  await Promise.all([
    import("monaco-editor/esm/vs/basic-languages/java/java.contribution.js"),
    import("monaco-editor/esm/vs/basic-languages/cpp/cpp.contribution.js"),
    import("monaco-editor/esm/vs/basic-languages/python/python.contribution.js"),
    import("monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution.js"),
    import("monaco-editor/esm/vs/basic-languages/typescript/typescript.contribution.js"),
    import("monaco-editor/esm/vs/basic-languages/csharp/csharp.contribution.js"),
    import("monaco-editor/esm/vs/basic-languages/go/go.contribution.js"),
    import("monaco-editor/esm/vs/basic-languages/php/php.contribution.js"),
    import("monaco-editor/esm/vs/basic-languages/rust/rust.contribution.js")
  ]);
  loader.config({ monaco });
  return Editor;
}, {
  loading: () => (
    <div className="grid min-h-[340px] place-items-center border border-line bg-ink text-sm text-white/52 sm:min-h-[420px]">
      Загружаем редактор
    </div>
  ),
  ssr: false
});

function defineQlcMonacoTheme(monaco: Monaco) {
  monaco.editor.defineTheme("qlc-night", {
    base: "vs-dark",
    inherit: true,
    colors: {
      "editor.background": "#0a0a0a",
      "editor.foreground": "#E8E8E8",
      "editorCursor.foreground": "#ffffff",
      "editor.lineHighlightBackground": "#1A1A1A",
      "editorLineNumber.activeForeground": "#ffffff",
      "editorLineNumber.foreground": "#909090",
      "editor.selectionBackground": "#3A3A3A",
      "editor.inactiveSelectionBackground": "#222222",
      "editorIndentGuide.background1": "#202020",
      "editorIndentGuide.activeBackground1": "#5A5A5A"
    },
    rules: [
      { token: "comment", foreground: "909090" },
      { token: "keyword", foreground: "ffffff" },
      { token: "string", foreground: "f6c177" },
      { token: "number", foreground: "8bd5ca" },
      { token: "type.identifier", foreground: "8aadf4" },
      { token: "identifier", foreground: "E8E8E8" },
      { token: "delimiter", foreground: "C0C0C0" }
    ]
  });
}

// Максимальный размер source до отправки, синхронизирован с backend default.
const MAX_SOURCE_SIZE = 65_535;

// Интервал polling в рамках требования 500-1000 мс.
const POLLING_INTERVAL_MS = 800;

// Фазы UI submission lifecycle.
type SubmissionPhase =
  | "idle"
  | "demo"
  | "submitting"
  | "queued"
  | "compiling"
  | "running"
  | "ac"
  | "wa"
  | "ce"
  | "tle"
  | "mle"
  | "re"
  | "ole"
  | "network"
  | "infra"
  | "cancelled"
  | "unknown";

// Локальное состояние submission UI.
type SubmissionUiState = {
  // phase управляет статусом и disabled-состояниями.
  phase: SubmissionPhase;
  // response — последний ответ GET /api/submissions/{id}.
  response?: SubmissionResponseDto;
  // submissionId нужен для отображения и resume polling.
  submissionId?: string;
};

// Props workspace.
type CodeLessonWorkspaceProps = {
  // task — основная CODE-задача урока.
  task: LearnerTaskDto;
  selectedLanguage?: SubmissionLanguage | null;
  demo?: boolean;
  contestId?: number;
  contestPosition?: number;
  onSubmissionStart?: () => void;
  onAccepted?: (taskId: number) => void;
};

// Проверяет AbortError без any.
function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

// Возвращает размер исходника в байтах, если среда поддерживает Blob.
function getSourceSize(source: string) {
  if (typeof Blob !== "undefined") {
    return new Blob([source]).size;
  }

  return source.length;
}

// Возвращает starterCode из актуального TaskDTO, затем legacy templateCode или шаблон языка задачи.
function getInitialCode(task: LearnerTaskDto, language: SubmissionLanguage) {
  if (language === (task.language ?? "CPP23")) {
    return task.starterCode || task.templateCode || courseLanguage(language).starter;
  }
  return courseLanguage(language).starter;
}

// Сопоставляет актуальный короткий verdict и legacy alias с UI-фазой.
function getVerdictPhase(verdict: SubmissionResponseDto["verdict"]): SubmissionPhase {
  if (verdict === "AC" || verdict === "ACCEPTED") {
    return "ac";
  }

  if (verdict === "WA" || verdict === "WRONG_ANSWER") {
    return "wa";
  }

  if (verdict === "CE" || verdict === "COMPILATION_ERROR") {
    return "ce";
  }

  if (verdict === "TLE" || verdict === "TIME_LIMIT_EXCEEDED") {
    return "tle";
  }

  if (verdict === "MLE" || verdict === "MEMORY_LIMIT_EXCEEDED") {
    return "mle";
  }

  if (verdict === "RE" || verdict === "RUNTIME_ERROR") {
    return "re";
  }

  if (verdict === "OLE" || verdict === "OUTPUT_LIMIT_EXCEEDED") {
    return "ole";
  }

  return "unknown";
}

// Сопоставляет новый worker lifecycle и временные legacy statuses с UI-фазой.
function getPhaseFromResponse(response: SubmissionResponseDto): SubmissionPhase {
  if (response.status === "DEMO") return "demo";
  if (response.status === "QUEUED") {
    return "queued";
  }

  if (response.status === "COMPILING") {
    return "compiling";
  }

  if (response.status === "RUNNING") {
    return "running";
  }

  if (response.status === "INFRA_ERROR" || response.status === "FAILED") {
    return "infra";
  }

  if (response.status === "CANCELLED") {
    return "cancelled";
  }

  if (response.status === "FINISHED" || response.status === "COMPLETED") {
    return getVerdictPhase(response.verdict);
  }

  return "unknown";
}

// Created response не содержит verdict; non-terminal worker status можно показать сразу.
function getCreatedPhase(status: SubmissionResponseDto["status"]): SubmissionPhase {
  if (status === "DEMO") return "demo";
  if (status === "COMPILING") {
    return "compiling";
  }

  if (status === "RUNNING") {
    return "running";
  }

  if (status === "INFRA_ERROR" || status === "FAILED") {
    return "infra";
  }

  if (status === "CANCELLED") {
    return "cancelled";
  }

  // QUEUED — штатный create response. FINISHED/unknown сразу уточняются первым poll.
  return "queued";
}

// Определяет, нужно ли продолжать polling.
function isTerminalPhase(phase: SubmissionPhase) {
  return [
    "demo",
    "ac",
    "wa",
    "ce",
    "tle",
    "mle",
    "re",
    "ole",
    "network",
    "infra",
    "cancelled",
    "unknown"
  ].includes(phase);
}

// Возвращает тексты и тон статуса.
function getPhaseCopy(phase: SubmissionPhase) {
  if (phase === "demo") return {
    badge: "Демо",
    title: "Демонстрационная отправка сохранена",
    description: "Код пока не проверяется. Эта отправка не засчитывает задачу и не меняет прогресс.",
    tone: "info" as const
  };
  if (phase === "submitting") {
    return {
      badge: "Отправка",
      description: "Передаём решение на проверку.",
      title: "Отправляем решение",
      tone: "info" as const
    };
  }

  if (phase === "queued") {
    return {
      badge: "В очереди",
      description: "Решение принято и ждёт своей очереди на проверку.",
      title: "Решение в очереди",
      tone: "warning" as const
    };
  }

  if (phase === "compiling") {
    return {
      badge: "Компиляция",
      description: "Компилируем исходный код.",
      title: "Компилируем решение",
      tone: "info" as const
    };
  }

  if (phase === "running") {
    return {
      badge: "Тесты",
      description: "Запускаем решение на тестах.",
      title: "Проверяем на тестах",
      tone: "info" as const
    };
  }

  if (phase === "ac") {
    return {
      badge: "AC",
      description: "Все тесты пройдены.",
      title: "Решение принято",
      tone: "success" as const
    };
  }

  if (phase === "wa") {
    return {
      badge: "WA",
      description: "Ответ не прошёл один или несколько тестов. Исправьте код и отправьте снова.",
      title: "Неверный ответ",
      tone: "warning" as const
    };
  }

  if (phase === "ce") {
    return {
      badge: "CE",
      description: "Код не скомпилировался. Ниже показан безопасный фрагмент сообщения компилятора.",
      title: "Ошибка компиляции",
      tone: "danger" as const
    };
  }

  if (phase === "tle") {
    return {
      badge: "TLE",
      description: "Решение работает дольше допустимого времени.",
      title: "Превышено время",
      tone: "warning" as const
    };
  }

  if (phase === "mle") {
    return {
      badge: "MLE",
      description: "Решение использует больше памяти, чем разрешено.",
      title: "Превышена память",
      tone: "warning" as const
    };
  }

  if (phase === "re") {
    return {
      badge: "RE",
      description: "Программа завершилась с ошибкой во время выполнения.",
      title: "Ошибка выполнения",
      tone: "danger" as const
    };
  }

  if (phase === "ole") {
    return {
      badge: "OLE",
      description: "Программа вывела больше данных, чем разрешено.",
      title: "Превышен объём вывода",
      tone: "warning" as const
    };
  }

  if (phase === "network") {
    return {
      badge: "Сеть",
      description: "Не удалось связаться с сервером. Код можно не менять — попробуйте отправить ещё раз.",
      title: "Нет связи с сервером",
      tone: "danger" as const
    };
  }

  if (phase === "infra") {
    return {
      badge: "Сервис",
      description: "Сервис проверки временно недоступен. Попробуйте повторить отправку позже.",
      title: "Ошибка сервиса проверки",
      tone: "danger" as const
    };
  }

  if (phase === "cancelled") {
    return {
      badge: "Отменено",
      description: "Проверка решения была отменена. Отправьте его ещё раз.",
      title: "Проверка отменена",
      tone: "warning" as const
    };
  }

  if (phase === "unknown") {
    return {
      badge: "Неизвестно",
      description: "Сервер вернул неизвестный статус. Попробуйте обновить результат.",
      title: "Неизвестный статус",
      tone: "warning" as const
    };
  }

  return null;
}

function isValidMetric(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function formatMemory(memoryUsedKb: number | null | undefined) {
  if (!isValidMetric(memoryUsedKb)) {
    return null;
  }

  if (memoryUsedKb < 1024) {
    return `${memoryUsedKb.toLocaleString("ru-RU")} КБ`;
  }

  return `${(memoryUsedKb / 1024).toLocaleString("ru-RU", {
    maximumFractionDigits: 1
  })} МБ`;
}

function formatResultSummary(response: SubmissionResponseDto, verdict: string) {
  if (verdict === "CE") {
    return verdict;
  }

  const parts = [verdict];

  if (isValidMetric(response.executionTime)) {
    parts.push(`Время ${response.executionTime.toLocaleString("ru-RU")} мс`);
  }

  const memory = formatMemory(response.memoryUsed);
  if (memory !== null) {
    parts.push(`Память ${memory}`);
  }

  return parts.join(" / ");
}

// CodeLessonWorkspace объединяет editor и submission lifecycle.
export function CodeLessonWorkspace({ task, selectedLanguage, demo = false, contestId, contestPosition, onSubmissionStart, onAccepted }: CodeLessonWorkspaceProps) {
  const { user: authUser } = useAuth();
  const contestMode = contestId !== undefined && contestPosition !== undefined;
  const taskVersion = task.testSetVersion ?? 1;
  const language = selectedLanguage ?? task.language ?? "CPP23";
  const userKey = authUser?.id ?? "anonymous";
  const contestKey = contestMode ? `contest:${contestId}:position:${contestPosition}:` : "";
  const draftKey = `qlc:${contestKey}draft:user:${userKey}:task:${task.id}:v${taskVersion}:${language}`;
  const lastSubmissionKey = `qlc:${contestKey}last-submission:user:${userKey}:task:${task.id}:v${taskVersion}:${language}`;
  const legacyDraftKey = !contestMode && language === (task.language ?? "CPP23")
    ? `qlc:draft:task:${task.id}:v${taskVersion}`
    : null;
  const initialCode = useMemo(() => getInitialCode(task, language), [task, language]);
  const [currentPath, setCurrentPath] = useState("/");
  const [source, setSource] = useState("");
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [lastSubmissionId, setLastSubmissionId] = useState<string | null>(null);
  const [submission, setSubmission] = useState<SubmissionUiState>({ phase: "idle" });
  const resetDialogRef = useRef<HTMLDialogElement>(null);
  const restoreDialogRef = useRef<HTMLDialogElement>(null);
  const restoreDraftKeyRef = useRef<string | null>(null);
  const [restoreCandidate, setRestoreCandidate] = useState<SubmissionHistoryDetailDto | null>(null);
  const [workspaceView, setWorkspaceView] = useState<"editor" | "history">("editor");
  const abortRef = useRef<AbortController | null>(null);
  const timeoutRef = useRef<number | null>(null);

  const sourceSize = getSourceSize(source);
  const trimmedSource = source.trim();
  const phaseCopy = getPhaseCopy(submission.phase);
  const isBusy = ["submitting", "queued", "compiling", "running"].includes(submission.phase);
  const sourceTooLarge = sourceSize > MAX_SOURCE_SIZE;
  const canSubmit = Boolean(authUser) && trimmedSource.length > 0 && !sourceTooLarge && !isBusy;
  const resultSummary = submission.response?.verdict && phaseCopy
    ? formatResultSummary(submission.response, phaseCopy.badge)
    : null;
  const loginHref = `/login?redirectTo=${encodeURIComponent(currentPath)}`;
  const languageInfo = courseLanguage(language);

  // При смене task один раз загружаем draft или backend starterCode/templateCode.
  useEffect(() => {
    const savedDraft = window.localStorage.getItem(draftKey)
      ?? (legacyDraftKey ? window.localStorage.getItem(legacyDraftKey) : null);
    const savedSubmissionId = window.localStorage.getItem(lastSubmissionKey);

    restoreDialogRef.current?.close();
    restoreDraftKeyRef.current = null;
    setRestoreCandidate(null);
    setWorkspaceView("editor");
    setSource(savedDraft ?? initialCode);
    setLastSubmissionId(savedSubmissionId);
    setSubmission({ phase: "idle", submissionId: savedSubmissionId ?? undefined });
    setDraftLoaded(true);
  }, [draftKey, initialCode, lastSubmissionKey, legacyDraftKey]);

  // Текущий URL нужен только для безопасного возврата после входа.
  useEffect(() => {
    setCurrentPath(`${window.location.pathname}${window.location.search}`);
  }, []);

  // После первой загрузки сохраняем draft при каждом изменении исходника.
  useEffect(() => {
    if (draftLoaded) {
      window.localStorage.setItem(draftKey, source);
    }
  }, [draftKey, draftLoaded, source]);

  // Cleanup: останавливаем polling и abort при unmount.
  useEffect(
    () => () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }

      abortRef.current?.abort();
    },
    []
  );

  // Останавливает предыдущий polling перед новым submit/resume.
  const stopPolling = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  // Запускает polling известного submission ID.
  const pollSubmission = useCallback(
    (submissionId: string, controller: AbortController) => {
      const tick = async () => {
        try {
          const response = await getSubmission(submissionId, controller.signal);
          const nextPhase = getPhaseFromResponse(response);

          setSubmission({
            phase: nextPhase,
            response,
            submissionId
          });

          if (response.verdict === "AC" && response.taskId === task.id) {
            onAccepted?.(task.id);
            // Контестные решения не меняют общий прогресс и рейтинг.
            if (!contestMode) window.dispatchEvent(new Event("qlc:learning-updated"));
          }

          if (!isTerminalPhase(nextPhase)) {
            timeoutRef.current = window.setTimeout(tick, POLLING_INTERVAL_MS);
          }
        } catch (error) {
          if (isAbortError(error)) {
            return;
          }

          setSubmission({
            phase: "network",
            submissionId
          });
        }
      };

      void tick();
    },
    [contestMode, onAccepted, task.id]
  );

  // Отправляет текущее решение.
  const handleSubmit = async () => {
    if (!authUser) {
      return;
    }

    if (!canSubmit) {
      return;
    }

    stopPolling();
    const controller = new AbortController();
    abortRef.current = controller;
    setSubmission({ phase: "submitting" });
    onSubmissionStart?.();

    try {
      const payload = {
        language,
        sourceCode: source
      };
      const created = contestMode
        ? await createContestSubmission(contestId, contestPosition, payload, controller.signal)
        : await createSubmission(task.id, payload, controller.signal);

      window.localStorage.setItem(lastSubmissionKey, created.id);
      setLastSubmissionId(created.id);
      setSubmission({
        phase: getCreatedPhase(created.status),
        submissionId: created.id
      });
      pollSubmission(created.id, controller);
    } catch (error) {
      if (isAbortError(error)) {
        return;
      }

      setSubmission({
        phase: "network"
      });
    }
  };

  // Возобновляет polling последнего известного submission после refresh.
  const handleResume = () => {
    if (!lastSubmissionId || isBusy) {
      return;
    }

    stopPolling();
    const controller = new AbortController();
    abortRef.current = controller;
    setSubmission({
      phase: "queued",
      submissionId: lastSubmissionId
    });
    pollSubmission(lastSubmissionId, controller);
  };

  // Сбрасывает editor к backend starterCode/templateCode.
  const handleResetDraft = () => {
    resetDialogRef.current?.close();
    setSource(initialCode);
    window.localStorage.setItem(draftKey, initialCode);
  };

  const requestRestore = (detail: SubmissionHistoryDetailDto) => {
    if (!authUser || isBusy || !draftLoaded || !canRestoreSubmission(detail, task.id, language)) return;
    restoreDraftKeyRef.current = draftKey;
    setRestoreCandidate(detail);
    restoreDialogRef.current?.showModal();
  };

  const handleRestore = () => {
    if (!authUser || !restoreCandidate || restoreDraftKeyRef.current !== draftKey || isBusy
        || !canRestoreSubmission(restoreCandidate, task.id, language)) return;
    const restored = restoreCandidate.sourceCode!;
    stopPolling();
    setSource(restored);
    window.localStorage.setItem(draftKey, restored);
    setSubmission({ phase: "idle", submissionId: lastSubmissionId ?? undefined });
    restoreDialogRef.current?.close();
    setWorkspaceView("editor");
  };

  return <div className="kit-workspace grid min-w-0 gap-6">
    {!contestMode && <Tabs<"editor" | "history"> activeValue={workspaceView} onChange={setWorkspaceView}
      items={[{ value: "editor", label: "Решение" }, { value: "history", label: "Мои попытки" }]} />}
    <div className={contestMode || workspaceView === "editor" ? "grid min-w-0 gap-6" : "hidden"}>
    <Panel className="kit-editor-panel">
      <PanelHeader><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl">Ваше решение</h2><span className="font-mono text-xs text-muted">{languageInfo.label} · {languageInfo.file}</span></div><div className="mt-2 flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted">Черновик сохраняется на этом устройстве</p><button className="min-h-11 text-xs text-muted hover:text-paper" disabled={isBusy} onClick={() => resetDialogRef.current?.showModal()} type="button">Сбросить код</button></div></PanelHeader>
      <PanelBody className="!pt-0">
        {demo && <p className="mb-4 text-sm text-muted">Демонстрационный режим: код пока не проверяется, отправки не влияют на прогресс.</p>}
        <div className="h-[50dvh] min-h-[340px] max-h-[640px] min-w-0 overflow-hidden rounded-sm border border-line sm:h-[480px]">
          <MonacoEditor beforeMount={defineQlcMonacoTheme} height="100%" language={languageInfo.monaco} loading={<span className="text-sm text-muted">Подготавливаем редактор…</span>} onChange={value => setSource(value ?? "")} options={{ ariaLabel:"Редактор решения задачи", automaticLayout:true, fontFamily:"IBM Plex Mono, Menlo, monospace", fontSize:14, lineHeight:23, minimap:{enabled:false}, padding:{bottom:18,top:18}, scrollBeyondLastLine:false, tabSize:2, wordWrap:"on" }} theme="qlc-night" value={source} />
        </div>
        <p className="mt-4 text-xs text-muted">{sourceSize.toLocaleString("ru-RU")} / {MAX_SOURCE_SIZE.toLocaleString("ru-RU")} байт</p>
        {sourceTooLarge && <p className="mt-2 text-sm text-[#FF8074]" role="alert">Код превышает допустимый размер.</p>}
        {!trimmedSource && <p className="mt-2 text-xs text-muted">Введите решение перед отправкой.</p>}
        <CodeRunPanel key={draftKey} taskId={task.id} statement={task.statementMd ?? ""} language={language}
          source={source} disabled={!canSubmit || !draftLoaded || demo}
          contestId={contestId} contestPosition={contestPosition}>
          {authUser ? <Button disabled={!canSubmit} loading={submission.phase === "submitting"} onClick={handleSubmit}>{isBusy ? "Отправляем решение" : demo ? "Отправить демо" : "Проверить решение"} →</Button> : <ButtonLink href={loginHref}>Войти и отправить решение →</ButtonLink>}
          {lastSubmissionId && <Button disabled={!authUser || isBusy} onClick={handleResume} variant="secondary">Обновить статус</Button>}
        </CodeRunPanel>
        <p className="mt-5 text-xs text-muted">Проверка решения не удаляет черновик.</p>
      </PanelBody>
    </Panel>
    {phaseCopy && <section className="kit-result-panel grid min-w-0 gap-4" aria-label="Результат проверки">
      <Alert title={phaseCopy.title} tone={phaseCopy.tone}>{resultSummary ? <p className="font-mono text-xs text-muted sm:text-sm">{resultSummary}</p> : <p>{phaseCopy.description}</p>}
      {submission.phase === "network" && lastSubmissionId && <Button className="mt-4" variant="secondary" disabled={!authUser || isBusy} onClick={handleResume}>Обновить статус</Button>}</Alert>
    </section>}
    <TaskHints taskId={task.id} hints={task.hints ?? []} layout="panel" />
    <dialog className="kit-dialog" ref={resetDialogRef}><h2>Сбросить код?</h2><p>Текущий черновик будет заменён стартовым кодом задачи. Это действие нельзя отменить.</p><div className="flex flex-wrap gap-3"><Button autoFocus onClick={() => resetDialogRef.current?.close()} variant="secondary">Сохранить черновик</Button><Button onClick={handleResetDraft} variant="danger">Сбросить код</Button></div></dialog>
    </div>
    {!contestMode && workspaceView === "history" && <SubmissionHistory task={task} language={language}
      refreshKey={`${submission.submissionId ?? ""}:${submission.phase}`} restoreDisabled={isBusy || !draftLoaded} onRestore={requestRestore} />}
    <dialog ref={restoreDialogRef} className="kit-dialog" aria-labelledby="restore-draft-title" onClose={() => setRestoreCandidate(null)}>
      <h2 id="restore-draft-title">Заменить текущий код?</h2>
      <p>Черновик будет заменён кодом выбранной попытки. Решение не отправится на проверку автоматически.</p>
      <div className="flex flex-wrap gap-3"><Button autoFocus variant="secondary" onClick={() => restoreDialogRef.current?.close()}>Отмена</Button>
        <Button disabled={isBusy || !restoreCandidate} onClick={handleRestore}>Заменить код</Button></div>
    </dialog>
  </div>;
}
