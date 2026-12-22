const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const load = require("./load-ts.cjs");

const contests = load(path.join(__dirname, "../services/contests.ts"));
const { ContestLeaderboardView } = load(path.join(__dirname, "../components/ContestLeaderboard.tsx"));
const { ContestSubmissionsView } = load(path.join(__dirname, "../components/ContestSubmissions.tsx"));
const { ContestJuryBadges } = load(path.join(__dirname, "../components/ContestJury.tsx"));
const api = load(path.join(__dirname, "../services/api.ts"));

const contest = {
  id: 7,
  title: "Зимний контест",
  descriptionMd: "**Привет**",
  startAt: "2026-12-21T15:00:00Z",
  endAt: "2026-12-21T17:00:00Z",
  durationMinutes: 120,
  status: "ACTIVE",
  createdByUsername: "alice",
  isCreator: true,
  inviteToken: "tok/en",
  participantCount: 3,
  jurySeesSubmissions: true,
  organizerParticipates: true,
  tasks: [
    { position: 1, taskId: 10, taskType: "CODE", difficulty: 2, lessonName: "Массивы" },
    { position: 2, taskId: 11, taskType: "TEST", difficulty: 1, lessonName: "Строки" }
  ]
};

const entries = [
  { rank: 1, username: "alice", solved: 3, penaltyMinutes: 125 },
  { rank: 2, username: "bob", solved: 1, penaltyMinutes: 40 }
];

const submissions = [
  {
    id: "sub-1",
    username: "bob",
    taskPosition: 1,
    taskId: 10,
    language: "CPP23",
    status: "FINISHED",
    verdict: "AC",
    executionTime: 12,
    memoryUsed: 2048,
    createdAt: "2026-12-21T15:05:00Z",
    sourceCode: "int main(){}",
    submittedAnswer: null
  },
  {
    id: "sub-2",
    username: "alice",
    taskPosition: null,
    taskId: 11,
    language: null,
    status: "FINISHED",
    verdict: "WA",
    executionTime: null,
    memoryUsed: null,
    createdAt: "2026-12-21T15:06:00Z",
    sourceCode: null,
    submittedAnswer: "42"
  },
  {
    id: "sub-3",
    username: "carol",
    taskPosition: 2,
    taskId: 11,
    language: null,
    status: "QUEUED",
    verdict: null,
    executionTime: null,
    memoryUsed: null,
    createdAt: "2026-12-21T15:07:00Z",
    sourceCode: null,
    submittedAnswer: null
  }
];

test("contest parser accepts valid contests and rejects malformed payloads", () => {
  assert.deepEqual(contests.parseContest(contest), contest);
  const minimal = { ...contest, descriptionMd: "", isCreator: false, inviteToken: null, status: "UPCOMING", tasks: [] };
  assert.deepEqual(contests.parseContest(minimal), minimal);
  assert.deepEqual(contests.parseContest({ ...contest, extra: true }), contest);
  assert.deepEqual(contests.parseContestList([contest, minimal]), [contest, minimal]);
  assert.deepEqual(contests.parseContestList([]), []);

  for (const value of [
    null, undefined, [], "contest", {},
    { ...contest, id: 0 },
    { ...contest, id: 1.5 },
    { ...contest, title: "   " },
    { ...contest, descriptionMd: null },
    { ...contest, startAt: "not-a-date" },
    { ...contest, endAt: "" },
    { ...contest, durationMinutes: 0 },
    { ...contest, durationMinutes: "120" },
    { ...contest, status: "RUNNING" },
    { ...contest, createdByUsername: "" },
    { ...contest, isCreator: "yes" },
    { ...contest, inviteToken: "" },
    { ...contest, participantCount: -1 },
    { ...contest, participantCount: 2.5 },
    { ...contest, jurySeesSubmissions: "yes" },
    { ...contest, jurySeesSubmissions: undefined },
    { ...contest, organizerParticipates: 1 },
    { ...contest, organizerParticipates: null },
    { ...contest, tasks: "no" },
    { ...contest, tasks: [{ ...contest.tasks[0], position: 0 }] },
    { ...contest, tasks: [{ ...contest.tasks[0], taskId: 0 }] },
    { ...contest, tasks: [{ ...contest.tasks[0], taskType: "OTHER" }] },
    { ...contest, tasks: [{ ...contest.tasks[0], difficulty: 4 }] },
    { ...contest, tasks: [{ ...contest.tasks[0], lessonName: "" }] },
    { ...contest, tasks: [contest.tasks[0], { ...contest.tasks[1], position: 1 }] },
    { ...contest, tasks: [contest.tasks[0], { ...contest.tasks[1], taskId: 10 }] }
  ]) {
    assert.throws(() => contests.parseContest(value), /контест/i, JSON.stringify(value));
  }
  for (const value of [null, undefined, {}, "no", [contest, null]]) {
    assert.throws(() => contests.parseContestList(value), /список контестов/i);
  }
});

test("contest create payload parser validates jury settings and task bounds", () => {
  const payload = {
    title: "Зимний контест",
    descriptionMd: "**Привет**",
    startAt: contest.startAt,
    durationMinutes: 120,
    taskIds: [10, 11],
    jurySeesSubmissions: true,
    organizerParticipates: false
  };
  assert.deepEqual(contests.parseContestCreatePayload(payload), payload);
  assert.deepEqual(contests.parseContestCreatePayload({ ...payload, extra: true }), payload);
  assert.deepEqual(contests.parseContestCreatePayload({
    ...payload,
    taskIds: Array.from({ length: 13 }, (_, index) => index + 1)
  }).taskIds.length, 13);

  const withoutKeeper = { ...payload };
  delete withoutKeeper.jurySeesSubmissions;
  const withoutOrganizer = { ...payload };
  delete withoutOrganizer.organizerParticipates;
  for (const value of [
    null, undefined, [], "payload", {},
    withoutKeeper, withoutOrganizer,
    { ...payload, jurySeesSubmissions: "true" },
    { ...payload, organizerParticipates: 0 },
    { ...payload, title: "   " },
    { ...payload, title: "x".repeat(151) },
    { ...payload, descriptionMd: null },
    { ...payload, startAt: "not-a-date" },
    { ...payload, durationMinutes: 14 },
    { ...payload, durationMinutes: 1441 },
    { ...payload, durationMinutes: 120.5 },
    { ...payload, taskIds: [] },
    { ...payload, taskIds: Array.from({ length: 14 }, (_, index) => index + 1) },
    { ...payload, taskIds: [10, 10] },
    { ...payload, taskIds: [0] }
  ]) {
    assert.throws(() => contests.parseContestCreatePayload(value), /данные для создания контеста/i);
  }
});

test("contest submissions parser accepts nullable payload fields and rejects garbage", () => {
  assert.deepEqual(contests.parseContestSubmissions(submissions), submissions);
  assert.deepEqual(contests.parseContestSubmissions([{ ...submissions[0], extra: true }]), [submissions[0]]);
  assert.deepEqual(contests.parseContestSubmissions([]), []);
  assert.deepEqual(contests.parseContestSubmissions([
    { ...submissions[0], sourceCode: "", submittedAnswer: "" }
  ])[0].sourceCode, "");

  for (const value of [
    null, undefined, [null], "subs", {},
    { ...submissions[0], id: "" },
    { ...submissions[0], username: "  " },
    { ...submissions[0], taskPosition: 0 },
    { ...submissions[0], taskPosition: undefined },
    { ...submissions[0], taskPosition: "1" },
    { ...submissions[0], taskId: 0 },
    { ...submissions[0], language: 5 },
    { ...submissions[0], status: "" },
    { ...submissions[0], verdict: 1 },
    { ...submissions[0], executionTime: -1 },
    { ...submissions[0], executionTime: "12" },
    { ...submissions[0], memoryUsed: NaN },
    { ...submissions[0], createdAt: "bad" },
    { ...submissions[0], sourceCode: 5 },
    { ...submissions[0], submittedAnswer: true }
  ]) {
    assert.throws(() => contests.parseContestSubmissions(value), /посылки контеста/i, JSON.stringify(value));
  }

  assert.equal(contests.contestSubmissionTaskLabel(submissions[0]), "Задача 1");
  assert.equal(contests.contestSubmissionTaskLabel(submissions[1]), "Задача #11");
  assert.equal(contests.formatContestSubmissionDate("bad"), "—");
  assert.notEqual(contests.formatContestSubmissionDate(submissions[0].createdAt), "—");
});

test("contest leaderboard parser accepts entries and null me and rejects garbage", () => {
  const board = { entries, me: entries[0], status: "ACTIVE" };
  assert.deepEqual(contests.parseContestLeaderboard(board), board);
  assert.deepEqual(contests.parseContestLeaderboard({ entries: [], me: null, status: "UPCOMING" }),
    { entries: [], me: null, status: "UPCOMING" });
  assert.deepEqual(contests.parseContestLeaderboard({ entries, me: null, status: "ENDED", extra: 1 }),
    { entries, me: null, status: "ENDED" });

  for (const value of [
    null, undefined, [], "board", {},
    { entries: "no", me: null, status: "ACTIVE" },
    { entries: [], me: null },
    { entries: [], me: null, status: "RUNNING" },
    { entries: [], me: "me", status: "ACTIVE" },
    { entries: [{ ...entries[0], username: "" }], me: null, status: "ACTIVE" },
    { entries: [{ ...entries[0], rank: -1 }], me: null, status: "ACTIVE" },
    { entries: [{ ...entries[0], solved: "3" }], me: null, status: "ACTIVE" },
    { entries: [{ ...entries[0], penaltyMinutes: 1.5 }], me: null, status: "ACTIVE" },
    { entries: [{ rank: 1, username: "a", solved: 1 }], me: null, status: "ACTIVE" },
    { entries: [], me: { ...entries[0], penaltyMinutes: -1 }, status: "ACTIVE" }
  ]) {
    assert.throws(() => contests.parseContestLeaderboard(value), /таблицу лидеров/i);
  }
});

test("contest status, join link and penalty helpers format safely", () => {
  assert.equal(contests.contestStatusLabel("UPCOMING"), "Не начался");
  assert.equal(contests.contestStatusLabel("ACTIVE"), "Идёт");
  assert.equal(contests.contestStatusLabel("ENDED"), "Завершён");

  assert.equal(contests.contestJoinPath("a/b?c"), "/contests/join/a%2Fb%3Fc");
  assert.equal(contests.contestJoinUrl("https://qlc.example/", "a/b"), "https://qlc.example/contests/join/a%2Fb");
  assert.equal(contests.contestJoinUrl("https://qlc.example", "tok"), "https://qlc.example/contests/join/tok");

  assert.equal(contests.formatContestPenalty(0), "0 мин");
  assert.equal(contests.formatContestPenalty(125), "125 мин");
  assert.equal(contests.formatContestPenalty(1500), `${new Intl.NumberFormat("ru-RU").format(1500)} мин`);
  for (const value of [-1, 1.5, NaN, Infinity, "10", null, undefined]) {
    assert.equal(contests.formatContestPenalty(value), "—");
  }

  assert.equal(contests.formatContestDuration(120), "2 ч");
  assert.equal(contests.formatContestDuration(90), "1 ч 30 мин");
  assert.equal(contests.formatContestDuration(45), "45 мин");
  for (const value of [0, -15, 1.5, "120"]) assert.equal(contests.formatContestDuration(value), "—");

  assert.equal(contests.formatContestDateTime("garbage"), "—");
  assert.notEqual(contests.formatContestDateTime("2026-12-21T15:00:00Z"), "—");
});

test("contest window status and countdown follow the start/end boundaries", () => {
  const startAt = "2026-12-21T15:00:00Z";
  const endAt = "2026-12-21T17:00:00Z";
  const start = Date.parse(startAt);
  const end = Date.parse(endAt);
  assert.equal(contests.contestWindowStatus(startAt, endAt, start - 1), "UPCOMING");
  assert.equal(contests.contestWindowStatus(startAt, endAt, start), "ACTIVE");
  assert.equal(contests.contestWindowStatus(startAt, endAt, end - 1), "ACTIVE");
  assert.equal(contests.contestWindowStatus(startAt, endAt, end), "ENDED");
  assert.equal(contests.contestWindowStatus(startAt, endAt, end + 1000), "ENDED");
  assert.equal(contests.contestWindowStatus("bad", endAt, start), null);
  assert.equal(contests.contestWindowStatus(endAt, startAt, start), null);

  assert.equal(contests.formatContestCountdown(endAt, start), "02:00:00");
  assert.equal(contests.formatContestCountdown(endAt, end), "00:00:00");
  assert.equal(contests.formatContestCountdown(endAt, end + 5000), "00:00:00");
  assert.equal(contests.formatContestCountdown(endAt, end - 999), "00:00:01");
  assert.equal(contests.formatContestCountdown("2026-12-22T17:03:04Z", start), "1 д 02:03:04");
  assert.equal(contests.formatContestCountdown("bad", start), "—");
});

test("contest creation gate, datetime-local conversion and validation work", () => {
  assert.equal(contests.canCreateContest(1001), true);
  assert.equal(contests.canCreateContest(5000), true);
  for (const value of [1000, 999, 0, -10, NaN, Infinity, null, undefined, "1001"]) {
    assert.equal(contests.canCreateContest(value), false);
  }

  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  const value = contests.defaultContestStartValue(now);
  const iso = contests.parseDateTimeLocalValue(value);
  assert.ok(iso);
  assert.equal(Date.parse(iso), now + 10 * 60 * 1000);
  assert.equal(contests.parseDateTimeLocalValue("2026-02-30T10:00"), null);
  assert.equal(contests.parseDateTimeLocalValue("2026-12-21T25:00"), null);
  assert.equal(contests.parseDateTimeLocalValue("not-a-date"), null);

  const base = {
    title: "  Контест  ",
    startAtLocal: value,
    durationMinutes: 120,
    taskIds: [10, 11]
  };
  assert.equal(contests.contestCreateError(base, now), null);
  assert.equal(contests.contestCreateError({
    ...base, organizerParticipates: true, jurySeesSubmissions: false
  }, now), null);
  assert.equal(contests.contestCreateError({ ...base, taskIds: Array.from({ length: 13 }, (_, index) => index + 1) }, now), null);
  assert.match(contests.contestCreateError({ ...base, title: "   " }, now), /название/i);
  assert.match(contests.contestCreateError({ ...base, title: "x".repeat(151) }, now), /150/);
  assert.match(contests.contestCreateError({ ...base, startAtLocal: "bad" }, now), /время старта/i);
  assert.match(contests.contestCreateError({ ...base, startAtLocal: contests.toDateTimeLocalValue(new Date(now - 60_000)) }, now), /будущем/i);
  assert.match(contests.contestCreateError({ ...base, durationMinutes: 14 }, now), /от 15 до 1440/);
  assert.match(contests.contestCreateError({ ...base, durationMinutes: 1441 }, now), /от 15 до 1440/);
  assert.match(contests.contestCreateError({ ...base, durationMinutes: 120.5 }, now), /от 15 до 1440/);
  assert.match(contests.contestCreateError({ ...base, taskIds: [] }, now), /хотя бы одну/i);
  assert.match(contests.contestCreateError({ ...base, taskIds: Array.from({ length: 14 }, (_, index) => index + 1) }, now), /не более 13/i);
  assert.match(contests.contestCreateError({ ...base, taskIds: [10, 10] }, now), /повторяться/i);
  assert.match(contests.contestCreateError({ ...base, taskIds: [0] }, now), /ID/i);
});

test("contests page renders whole clickable cards without nested links in a responsive grid", () => {
  const page = readFileSync(path.join(__dirname, "../app/contests/page.tsx"), "utf8");
  const css = readFileSync(path.join(__dirname, "../app/globals.css"), "utf8");
  const card = page.match(/<Link className="kit-contest-card" href=\{`\/contests\/\$\{contest\.id\}`\}>([\s\S]*?)<\/Link>/);
  assert.ok(card, "contest card should be a single Link");
  const inner = card[1];
  assert.ok(inner.includes("<h2>{contest.title}</h2>"));
  assert.ok(inner.includes("kit-contest-card-head"));
  assert.ok(inner.includes("kit-contest-meta"));
  assert.ok(inner.includes("kit-contest-card-foot"));
  assert.ok(inner.includes("Жюри: @{contest.createdByUsername}"));
  assert.ok(inner.includes("contest.organizerParticipates ? \"Жюри участвует\" : \"Жюри не участвует\""));
  assert.ok(inner.includes("contest.jurySeesSubmissions &&"));
  assert.ok(inner.includes("Открыть →"));
  assert.ok(!inner.includes("<a"));
  assert.ok(!inner.includes("<Link"));
  assert.ok(!inner.includes("<button"));
  assert.ok(!inner.includes("<article"));
  assert.ok(!page.includes('className="qlc-text-link" href={`/contests/${contest.id}`}'));

  assert.match(css, /\.kit-contest-list \{[^}]*grid-template-columns:repeat\(3,minmax\(0,1fr\)\)[^}]*gap:16px/);
  assert.match(css, /@media \(max-width:1099px\) \{[\s\S]*?\.kit-contest-list \{ grid-template-columns:repeat\(2,minmax\(0,1fr\)\); \}/);
  assert.match(css, /@media \(max-width:767px\) \{[\s\S]*?\.kit-contest-list \{ grid-template-columns:minmax\(0,1fr\); gap:12px; \}/);
  assert.match(css, /\.kit-contest-card \{[^}]*display:flex;[^}]*flex-direction:column;[^}]*height:100%;/);
  assert.match(css, /\.kit-contest-card-foot \{[^}]*margin-top:auto;/);
  assert.match(css, /\.kit-contest-card:focus-visible \{/);
  assert.match(css, /\.kit-contest-card:hover \{[^}]*background:var\(--surface-raised\)/);
  assert.match(css, /\.kit-contest-card \.kit-contest-card-head h2 \{/);
  assert.ok(!css.includes(".kit-contest-card-head h2 a:hover"));
  assert.match(css, /\.kit-contest-card:focus-visible \.kit-contest-card-hint \{[^}]*color:var\(--acid\)/);
});

test("contest leaderboard view renders headers, links, self highlight and empty state", () => {
  const html = renderToStaticMarkup(React.createElement(ContestLeaderboardView,
    { data: { entries, me: entries[1], status: "ACTIVE" } }));
  assert.ok(html.includes("<caption"));
  assert.ok(html.includes("Таблица лидеров контеста"));
  for (const head of ["Место", "Участник", "Решено", "Штраф (минут)"]) {
    const escaped = head.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.match(html, new RegExp(`<th scope="col"[^>]*>${escaped}</th>`), `missing header ${head}`);
  }
  const tbody = html.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
  assert.equal((tbody.match(/<tr\b/g) ?? []).length, 2);
  assert.ok(html.includes('href="/users/alice"'));
  assert.ok(html.includes('href="/users/bob"'));
  assert.ok(html.includes('class="is-self"'));
  assert.ok(html.includes('aria-current="true"'));
  assert.ok(html.includes("kit-leaderboard-scroll"));
  assert.ok(html.includes("Вы"));
  assert.ok(html.includes("125 мин"));
  assert.ok(!html.includes("Пока нет участников контеста."));

  const outside = renderToStaticMarkup(React.createElement(ContestLeaderboardView,
    { data: { entries, me: { rank: 5, username: "carol", solved: 1, penaltyMinutes: 10 }, status: "ACTIVE" } }));
  const outsideBody = outside.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
  assert.equal((outsideBody.match(/<tr\b/g) ?? []).length, 3);
  assert.ok(outside.includes('href="/users/carol"'));
  assert.ok(outside.includes('class="is-self"'));
  assert.ok(outside.includes(">5</td>"));

  const empty = renderToStaticMarkup(React.createElement(ContestLeaderboardView,
    { data: { entries: [], me: null, status: "UPCOMING" } }));
  assert.ok(empty.includes("Пока нет участников контеста."));
  assert.ok(!empty.includes("<table"));
});

test("contest API methods use auth, no-store, signals and idempotency keys", async (t) => {
  const task = { id: 10, lessonId: 1, taskType: "CODE", difficulty: 2, language: "CPP23", statementMd: "Условие", hints: [] };
  const board = { entries, me: entries[0], status: "ACTIVE" };
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    let body = contest;
    if (url.endsWith("/api/contests") && options.method === "POST") body = contest;
    else if (url.endsWith("/api/contests")) body = [contest];
    else if (url.includes("/leaderboard")) body = board;
    else if (url.endsWith("/api/contests/7/submissions")) body = submissions;
    else if (url.includes("/tasks/1/submissions")) body = { id: "sub-1", status: "QUEUED" };
    else if (url.includes("/tasks/1/answers")) body = { id: "sub-2", taskId: 10, status: "FINISHED", verdict: "AC", createdAt: "2026-12-21T15:00:00" };
    else if (url.includes("/tasks/1/runs")) body = { id: "run-1", status: "FINISHED", message: null, tests: [] };
    else if (url.includes("/tasks/1")) body = task;
    return new Response(JSON.stringify(body), { status: 200 });
  });

  const previousWindow = globalThis.window;
  globalThis.window = { localStorage: { getItem: (key) => key === "qlc:auth-token" ? "secret-token" : null } };
  try {
    const signal = new AbortController().signal;
    assert.deepEqual(await api.getMyContests(signal), [contest]);
    assert.deepEqual(await api.getContest(7, signal), contest);
    assert.deepEqual(await api.joinContest("tok/en", signal), contest);
    assert.deepEqual(await api.createContest({
      title: "Зимний контест",
      descriptionMd: "**Привет**",
      startAt: contest.startAt,
      durationMinutes: 120,
      taskIds: [10, 11],
      jurySeesSubmissions: true,
      organizerParticipates: false
    }), contest);
    assert.deepEqual(await api.getContestTask(7, 1, signal), task);
    assert.deepEqual(await api.createContestSubmission(7, 1, { language: "CPP23", sourceCode: "int main(){}" }, signal),
      { id: "sub-1", status: "QUEUED" });
    assert.equal((await api.submitContestAnswer(7, 1, { numericAnswer: "42" }, signal)).verdict, "AC");
    assert.equal((await api.createContestCodeRun(7, 1, { language: "CPP23", sourceCode: "x", tests: [] }, signal)).id, "run-1");
    assert.deepEqual(await api.getContestLeaderboard(7, signal), board);
    assert.deepEqual(await api.getContestSubmissions(7, signal), submissions);

    const expected = [
      ["GET", "/api/contests"],
      ["GET", "/api/contests/7"],
      ["POST", "/api/contests/join/tok%2Fen"],
      ["POST", "/api/contests"],
      ["GET", "/api/contests/7/tasks/1"],
      ["POST", "/api/contests/7/tasks/1/submissions"],
      ["POST", "/api/contests/7/tasks/1/answers"],
      ["POST", "/api/contests/7/tasks/1/runs"],
      ["GET", "/api/contests/7/leaderboard"],
      ["GET", "/api/contests/7/submissions"]
    ];
    assert.equal(calls.length, expected.length);
    calls.forEach((call, index) => {
      assert.equal(call.options.method ?? "GET", expected[index][0]);
      assert.ok(call.url.endsWith(expected[index][1]), `${call.url} should end with ${expected[index][1]}`);
      assert.equal(call.options.cache, "no-store");
      assert.equal(call.options.headers.get("Authorization"), "Bearer secret-token");
    });
    for (const index of [0, 1, 2, 4, 5, 6, 7, 8, 9]) {
      assert.equal(calls[index].options.signal, signal);
    }
    const idempotencyKey = calls[5].options.headers.get("Idempotency-Key");
    assert.ok(typeof idempotencyKey === "string" && idempotencyKey.length > 0);
    assert.deepEqual(JSON.parse(calls[5].options.body), { language: "CPP23", sourceCode: "int main(){}" });
    assert.deepEqual(JSON.parse(calls[6].options.body), { numericAnswer: "42" });
    assert.deepEqual(JSON.parse(calls[3].options.body), {
      title: "Зимний контест",
      descriptionMd: "**Привет**",
      startAt: contest.startAt,
      durationMinutes: 120,
      taskIds: [10, 11],
      jurySeesSubmissions: true,
      organizerParticipates: false
    });
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test("contest jury badges reflect participation and submissions visibility", () => {
  const both = renderToStaticMarkup(React.createElement(ContestJuryBadges,
    { organizerParticipates: true, jurySeesSubmissions: true }));
  assert.ok(both.includes("Жюри участвует"));
  assert.ok(both.includes("Жюри видит все посылки"));
  assert.ok(both.includes("is-warning"));

  const hidden = renderToStaticMarkup(React.createElement(ContestJuryBadges,
    { organizerParticipates: false, jurySeesSubmissions: false }));
  assert.ok(hidden.includes("Жюри не участвует"));
  assert.ok(!hidden.includes("Жюри видит все посылки"));
  assert.ok(hidden.includes("is-muted"));
  assert.ok(!hidden.includes("Жюри участвует"));

  const onlyJury = renderToStaticMarkup(React.createElement(ContestJuryBadges,
    { organizerParticipates: true, jurySeesSubmissions: false }));
  assert.ok(onlyJury.includes("Жюри участвует"));
  assert.ok(!onlyJury.includes("Жюри видит все посылки"));
  assert.ok(!onlyJury.includes("is-warning"));
});

test("contest submissions view renders table, expandable payloads, escaped code and empty state", () => {
  const html = renderToStaticMarkup(React.createElement(ContestSubmissionsView, { data: submissions }));
  assert.ok(html.includes("<caption"));
  assert.ok(html.includes("Посылки участников контеста"));
  for (const head of ["Время", "Участник", "Задача", "Язык", "Результат", "Решение"]) {
    const escaped = head.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.match(html, new RegExp(`<th scope="col"[^>]*>${escaped}</th>`), `missing header ${head}`);
  }
  const tbody = html.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
  assert.equal((tbody.match(/<tr\b/g) ?? []).length, 3);
  assert.ok(html.includes('href="/users/bob"'));
  assert.ok(html.includes('href="/users/alice"'));
  assert.ok(html.includes(">@carol</a>"));
  assert.ok(html.includes("Задача 1"));
  assert.ok(html.includes("Задача #11"));
  assert.ok(html.includes("C++"));
  assert.ok(html.includes("AC · Принято"));
  assert.ok(html.includes("WA · Неверный ответ"));
  assert.ok(html.includes("12 мс / 2 МБ"));
  assert.ok(html.includes("В очереди"));
  assert.ok(html.includes("2026-12-21T15:05:00Z"));
  assert.ok(html.includes("<details"));
  assert.ok(html.includes("<summary>Код</summary>"));
  assert.ok(html.includes("<summary>Ответ</summary>"));
  assert.ok(html.includes('<pre class="kit-contest-submission-code">int main(){}</pre>'));
  assert.ok(html.includes('<pre class="kit-contest-submission-code">42</pre>'));
  assert.ok(html.includes("kit-contest-submissions-missing"));
  assert.ok(html.includes("kit-contest-submissions-scroll"));

  const evil = renderToStaticMarkup(React.createElement(ContestSubmissionsView,
    { data: [{ ...submissions[0], sourceCode: '<script>alert("x")</script>' }] }));
  assert.ok(evil.includes("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"));
  assert.ok(!evil.includes("<script>"));

  const empty = renderToStaticMarkup(React.createElement(ContestSubmissionsView, { data: [] }));
  assert.ok(empty.includes("Посылок пока нет."));
  assert.ok(!empty.includes("<table"));
});

test("contest creation and contest page wire jury settings and organizer gates", () => {
  const newPage = readFileSync(path.join(__dirname, "../app/contests/new/page.tsx"), "utf8");
  assert.match(newPage, /const \[organizerParticipates, setOrganizerParticipates\] = useState\(true\)/);
  assert.match(newPage, /const \[jurySeesSubmissions, setJurySeesSubmissions\] = useState\(false\)/);
  assert.ok(newPage.includes("Я участвую"));
  assert.ok(newPage.includes("Жюри видит все посылки"));
  assert.match(newPage, /taskIds: selectedTasks\.map\(\(task\) => task\.id\),\s*organizerParticipates,\s*jurySeesSubmissions/);

  const detailPage = readFileSync(path.join(__dirname, "../app/contests/[id]/page.tsx"), "utf8");
  assert.ok(detailPage.includes("Жюри: @{contest.createdByUsername}"));
  assert.ok(detailPage.includes("<ContestJuryBadges"));
  assert.match(detailPage, /contest\.isCreator && !contest\.organizerParticipates/);
  assert.match(detailPage, /contest\.isCreator && contest\.jurySeesSubmissions/);
  assert.ok(detailPage.includes("<ContestSubmissions"));
  assert.ok(detailPage.includes("canSolve && <div"));
});

test("contest submission requires an auth token before touching the network", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response("{}"));
  const previousWindow = globalThis.window;
  globalThis.window = { localStorage: { getItem: () => null } };
  try {
    await assert.rejects(
      api.createContestSubmission(7, 1, { language: "CPP23", sourceCode: "x" }),
      /войдите в аккаунт/i
    );
    assert.equal(fetchMock.mock.callCount(), 0);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
