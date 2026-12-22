"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { COURSE_LANGUAGES } from "@/components/courseLanguages";
import { Button } from "@/components/ui";
import { getContestSubmissions } from "@/services/api";
import { contestSubmissionTaskLabel, formatContestSubmissionDate } from "@/services/contests";
import { profileHref } from "@/services/social";
import { historyMetrics, historyStatus } from "@/services/submissionHistory";
import type { ContestSubmissionDto } from "@/types";

function languageLabel(value: string | null): string {
  if (!value) return "—";
  return COURSE_LANGUAGES.find((item) => item.id === value)?.label ?? value;
}

function SubmissionDetails({ submission }: { submission: ContestSubmissionDto }) {
  const hasCode = typeof submission.sourceCode === "string";
  const hasAnswer = typeof submission.submittedAnswer === "string";
  if (!hasCode && !hasAnswer) return <span className="kit-contest-submissions-missing">—</span>;
  return <>
    {hasCode && <details className="kit-contest-submission-details">
      <summary>Код</summary>
      <pre className="kit-contest-submission-code">{submission.sourceCode}</pre>
    </details>}
    {hasAnswer && <details className="kit-contest-submission-details">
      <summary>Ответ</summary>
      <pre className="kit-contest-submission-code">{submission.submittedAnswer}</pre>
    </details>}
  </>;
}

export function ContestSubmissionsView({ data, onRefresh, refreshing = false }: {
  data: ContestSubmissionDto[];
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  return <section aria-labelledby="contest-submissions-title" className="kit-contest-submissions">
    <div className="kit-contest-submissions-heading">
      <h2 id="contest-submissions-title">Посылки</h2>
      <div className="kit-contest-submissions-actions">
        <span className="kit-contest-counter">{data.length}</span>
        {onRefresh && <Button variant="secondary" loading={refreshing} onClick={onRefresh}>Обновить</Button>}
      </div>
    </div>
    {data.length === 0
      ? <p className="kit-contest-submissions-empty">Посылок пока нет.</p>
      : <div className="kit-contest-submissions-scroll">
        <table className="kit-contest-submissions-table">
          <caption className="sr-only">Посылки участников контеста</caption>
          <thead>
            <tr>
              <th scope="col">Время</th>
              <th scope="col">Участник</th>
              <th scope="col">Задача</th>
              <th scope="col">Язык</th>
              <th scope="col">Результат</th>
              <th scope="col">Решение</th>
            </tr>
          </thead>
          <tbody>
            {data.map((submission, index) => {
              const metrics = historyMetrics(submission);
              return <tr key={`${submission.id}:${index}`}>
                <td><time dateTime={submission.createdAt}>{formatContestSubmissionDate(submission.createdAt)}</time></td>
                <td className="kit-contest-submissions-user">
                  <Link href={profileHref(submission.username)}>@{submission.username}</Link>
                </td>
                <td>{contestSubmissionTaskLabel(submission)}</td>
                <td>{languageLabel(submission.language)}</td>
                <td>
                  <strong className={submission.status === "FINISHED" && submission.verdict === "AC" ? "text-acid" : undefined}>
                    {historyStatus(submission)}
                  </strong>
                  {metrics && <span className="kit-contest-submissions-metrics">{metrics}</span>}
                </td>
                <td><SubmissionDetails submission={submission} /></td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>}
  </section>;
}

export function ContestSubmissions({ contestId, refreshKey = 0 }: { contestId: number; refreshKey?: number }) {
  const [data, setData] = useState<ContestSubmissionDto[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [reload, setReload] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    setRefreshing(true);
    void getContestSubmissions(contestId, controller.signal).then((value) => {
      if (!controller.signal.aborted) setData(value);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Не удалось загрузить посылки. Попробуйте ещё раз.");
    }).finally(() => {
      if (!controller.signal.aborted) setRefreshing(false);
    });
    return () => controller.abort();
  }, [attempt, contestId, refreshKey, reload]);

  if (data && !error) {
    return <ContestSubmissionsView data={data} onRefresh={() => setReload((value) => value + 1)} refreshing={refreshing} />;
  }
  return <section aria-label="Посылки участников контеста" aria-busy={!error}
    className="kit-contest-submissions kit-contest-submissions-pending">
    <div className="kit-contest-submissions-heading"><h2>Посылки</h2></div>
    {error ? <>
      <p role="status">{error}</p>
      <Button variant="secondary" onClick={() => setAttempt((value) => value + 1)}>Повторить</Button>
    </> : <p role="status">Загружаем посылки…</p>}
  </section>;
}
