const assert = require("node:assert/strict");
const path = require("node:path");
const { test } = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const load = require("./load-ts.cjs");
const { parseRatingSummary, parseLeaderboard, formatAcceptedRating, ratingTitle, RATING_TITLES, MAX_RATING } = load(path.join(__dirname, "../services/rating.ts"));
const { RatingSummaryView } = load(path.join(__dirname, "../components/RatingSummary.tsx"));
const { LeaderboardView } = load(path.join(__dirname, "../components/Leaderboard.tsx"));
const { getMyRating, getLeaderboard } = load(path.join(__dirname, "../services/api.ts"));

const entries = [
  { rank: 1, username: "alice", rating: 700, solvedTasks: 20 },
  { rank: 2, username: "bob", rating: 200, solvedTasks: 10 }
];

test("accepted answer shows rating only for a confirmed positive reward", () => {
  for (const value of [10, 20, 30]) assert.equal(formatAcceptedRating(value), `Верно. +${value} к рейтингу`);
  assert.equal(formatAcceptedRating(1200), `Верно. +${new Intl.NumberFormat("ru-RU").format(1200)} к рейтингу`);
  for (const value of [0, undefined, null, NaN, Infinity, -10, 1.5, "10", Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(formatAcceptedRating(value), "Верно");
  }
});

test("ratingTitle maps every threshold boundary and rejects invalid values", () => {
  assert.equal(MAX_RATING, 5000);
  assert.deepEqual(RATING_TITLES.map(band => band.min), [0, 200, 600, 1100, 1800, 2800, 3900]);
  assert.deepEqual(RATING_TITLES.map(band => band.title), [
    "Новичок", "Ученик", "Специалист", "Эксперт", "Мастер", "Гроссмейстер", "Абсолютный гроссмейстер"
  ]);
  assert.ok(RATING_TITLES[RATING_TITLES.length - 1].min <= MAX_RATING);
  for (const [rating, title] of [
    [0, "Новичок"], [199, "Новичок"],
    [200, "Ученик"], [599, "Ученик"],
    [600, "Специалист"], [1099, "Специалист"],
    [1100, "Эксперт"], [1799, "Эксперт"],
    [1800, "Мастер"], [2799, "Мастер"],
    [2800, "Гроссмейстер"], [3899, "Гроссмейстер"],
    [3900, "Абсолютный гроссмейстер"], [5000, "Абсолютный гроссмейстер"], [5001, "Абсолютный гроссмейстер"]
  ]) {
    assert.equal(ratingTitle(rating), title, `rating ${rating}`);
  }
  for (const value of [
    null, undefined, NaN, Infinity, -Infinity, -1, -100, 1.5, 99.9, 4999.5, 5000.5, 5001.5,
    "100", "5000", Number.MAX_SAFE_INTEGER + 1
  ]) {
    assert.equal(ratingTitle(value), "", `invalid ${String(value)}`);
  }
});

test("rating summary accepts non-negative integers and a zero or valid rank", () => {
  for (const summary of [
    { rating: 0, rank: 0, totalUsers: 0 },
    { rating: 0, rank: 0, totalUsers: 10 },
    { rating: 15, rank: 1, totalUsers: 1 },
    { rating: 15, rank: 3, totalUsers: 3 }
  ]) {
    assert.deepEqual(parseRatingSummary(summary), summary);
  }
  for (const value of [
    null, undefined, [], {}, { rating: 10, rank: 0 }, { rating: 10, rank: 1, totalUsers: 2.5 },
    { rating: -1, rank: 1, totalUsers: 2 }, { rating: 10, rank: -1, totalUsers: 2 },
    { rating: 10, rank: 3, totalUsers: 2 }, { rating: 10, rank: 1, totalUsers: 0 },
    { rating: "10", rank: 1, totalUsers: 2 }, { rating: NaN, rank: 1, totalUsers: 2 },
    { rating: Infinity, rank: 1, totalUsers: 2 }, { rating: Number.MAX_SAFE_INTEGER + 1, rank: 0, totalUsers: 2 }
  ]) {
    assert.throws(() => parseRatingSummary(value));
  }
  assert.deepEqual(parseRatingSummary({ rating: 10, rank: 1, totalUsers: 2, extra: true }),
    { rating: 10, rank: 1, totalUsers: 2 });
});

test("leaderboard accepts entries and null me and rejects malformed payloads", () => {
  assert.deepEqual(parseLeaderboard({ entries, me: null }), { entries, me: null });
  const me = { rank: 0, username: "closed", rating: 0, solvedTasks: 0 };
  assert.deepEqual(parseLeaderboard({ entries: [], me }), { entries: [], me });
  for (const value of [
    null, undefined, [], {}, { entries: "no", me: null }, { entries: [], },
    { entries: [], me: "me" }, { entries: [{ ...entries[0], username: "" }], me: null },
    { entries: [{ ...entries[0], username: "   " }], me: null },
    { entries: [{ ...entries[0], rank: -1 }], me: null },
    { entries: [{ ...entries[0], rating: 1.5 }], me: null },
    { entries: [{ ...entries[0], solvedTasks: "3" }], me: null },
    { entries: [{ rank: 1, username: "a", rating: 1 }], me: null },
    { entries: [], me: { ...me, rank: -1 } }
  ]) {
    assert.throws(() => parseLeaderboard(value));
  }
});

test("rating summary renders rating without place accessibly", () => {
  const ranked = renderToStaticMarkup(React.createElement(RatingSummaryView,
    { summary: { rating: 120, rank: 3, totalUsers: 42 } }));
  assert.ok(ranked.includes('aria-label="Рейтинг"'));
  assert.ok(ranked.includes("Рейтинг 120"));
  assert.ok(ranked.includes("·"));
  assert.ok(ranked.includes("Новичок"));
  assert.ok(ranked.includes("kit-rating-title"));
  assert.ok(!ranked.includes("Место"));
  assert.ok(!ranked.includes("из 42"));
  assert.ok(ranked.includes("kit-rating"));

  for (const summary of [{ rating: 0, rank: 0, totalUsers: 42 }, { rating: 0, rank: 0, totalUsers: 0 }]) {
    const unranked = renderToStaticMarkup(React.createElement(RatingSummaryView, { summary }));
    assert.ok(unranked.includes("Рейтинг 0"));
    assert.ok(unranked.includes("Новичок"));
    assert.ok(!unranked.includes("Место"));
    assert.ok(!unranked.includes("NaN"));
  }
});

test("rating titles render the new bands in SSR up to the maximum rating", () => {
  const number = new Intl.NumberFormat("ru-RU");
  for (const [rating, title] of [
    [199, "Новичок"], [200, "Ученик"], [600, "Специалист"], [1100, "Эксперт"],
    [1800, "Мастер"], [2800, "Гроссмейстер"], [3900, "Абсолютный гроссмейстер"],
    [MAX_RATING, "Абсолютный гроссмейстер"], [5001, "Абсолютный гроссмейстер"]
  ]) {
    const html = renderToStaticMarkup(React.createElement(RatingSummaryView,
      { summary: { rating, rank: 1, totalUsers: 1 } }));
    assert.ok(html.includes(`Рейтинг ${number.format(rating)}`), `rating ${rating}`);
    assert.ok(html.includes(`<span class="kit-rating-title">${title}</span>`), `title for ${rating}`);
  }
  const board = renderToStaticMarkup(React.createElement(LeaderboardView, {
    data: {
      entries: [
        { rank: 1, username: "grand", rating: MAX_RATING, solvedTasks: 100 },
        { rank: 2, username: "expert", rating: 1100, solvedTasks: 50 }
      ],
      me: null
    }
  }));
  assert.ok(board.includes('<td class="kit-leaderboard-title">Абсолютный гроссмейстер</td>'));
  assert.ok(board.includes('<td class="kit-leaderboard-title">Эксперт</td>'));
});

test("leaderboard renders accessible table, links and highlights the current user", () => {
  const html = renderToStaticMarkup(React.createElement(LeaderboardView,
    { data: { entries, me: entries[1] } }));
  assert.ok(html.includes("<caption"));
  assert.ok(html.includes("Таблица лидеров"));
  for (const head of ["Место", "Пользователь", "Ранг", "Рейтинг", "Решено задач"]) {
    assert.match(html, new RegExp(`<th scope="col"[^>]*>${head}</th>`), `missing header ${head}`);
  }
  const tbody = html.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
  assert.equal((tbody.match(/<tr\b/g) ?? []).length, 2);
  assert.ok(tbody.includes("Специалист"));
  assert.ok(tbody.includes("Ученик"));
  assert.ok(tbody.includes("kit-leaderboard-title"));
  assert.ok(html.includes('href="/users/alice"'));
  assert.ok(html.includes('href="/users/bob"'));
  assert.ok(html.includes('class="is-self"'));
  assert.ok(html.includes('aria-current="true"'));
  assert.ok(html.includes("kit-leaderboard-scroll"));
  assert.ok(html.includes("Вы"));
  assert.ok(!html.includes("Закрытый профиль не участвует"));
});

test("leaderboard appends the current user when outside the entries and handles unranked, closed and empty states", () => {
  const outside = renderToStaticMarkup(React.createElement(LeaderboardView,
    { data: { entries, me: { rank: 7, username: "carol", rating: 50, solvedTasks: 4 } } }));
  const outsideBody = outside.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
  assert.equal((outsideBody.match(/<tr\b/g) ?? []).length, 3);
  assert.ok(outside.includes(">@carol</a>"));
  assert.ok(outside.includes('href="/users/carol"'));
  assert.ok(outside.includes(">7</td>"));
  assert.ok(outside.includes("Новичок"));
  assert.ok(outside.includes('class="is-self"'));

  const unranked = renderToStaticMarkup(React.createElement(LeaderboardView,
    { data: { entries, me: { rank: 0, username: "newbie", rating: 0, solvedTasks: 0 } } }));
  assert.ok(unranked.includes("Пока нет рейтинга — решайте задачи, чтобы попасть в таблицу лидеров."));
  assert.ok(!unranked.includes("Закрытый профиль не участвует"));
  assert.ok(!unranked.includes('href="/users/newbie"'));

  const closed = renderToStaticMarkup(React.createElement(LeaderboardView,
    { data: { entries, me: { rank: 0, username: "hidden", rating: 50, solvedTasks: 4 } } }));
  assert.ok(closed.includes("Закрытый профиль не участвует в публичной таблице лидеров."));
  assert.ok(!closed.includes("Пока нет рейтинга"));
  assert.ok(!closed.includes('href="/users/hidden"'));

  const empty = renderToStaticMarkup(React.createElement(LeaderboardView,
    { data: { entries: [], me: null } }));
  assert.ok(empty.includes("Пока нет участников рейтинга."));
  assert.ok(!empty.includes("<table"));
});

test("rating and leaderboard requests are private, cancellable and validate responses", async t => {
  const summary = { rating: 15, rank: 2, totalUsers: 5 };
  const board = { entries, me: entries[0] };
  const received = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    received.push({ url, options });
    return new Response(JSON.stringify(url.endsWith("/api/users/me/rating") ? summary : board), { status: 200 });
  });
  const previousWindow = globalThis.window;
  globalThis.window = { localStorage: { getItem: key => key === "qlc:auth-token" ? "secret-token" : null } };
  try {
    const controller = new AbortController();
    assert.deepEqual(await getMyRating(controller.signal), summary);
    assert.deepEqual(await getLeaderboard(controller.signal), board);
    assert.ok(received[0].url.endsWith("/api/users/me/rating"));
    assert.ok(received[1].url.endsWith("/api/leaderboard"));
    for (const request of received) {
      assert.equal(request.options.signal, controller.signal);
      assert.equal(request.options.cache, "no-store");
      assert.equal(request.options.headers.get("Authorization"), "Bearer secret-token");
    }
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
