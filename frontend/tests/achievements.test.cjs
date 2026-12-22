const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const load = require("./load-ts.cjs");

const achievements = load(path.join(__dirname, "../services/achievements.ts"));
const { AchievementsView } = load(path.join(__dirname, "../components/AchievementsGrid.tsx"));
const api = load(path.join(__dirname, "../services/api.ts"));

function makeItems(count) {
  return Array.from({ length: count }, (_, index) => {
    const n = String(index + 1).padStart(2, "0");
    return {
      code: `ACH-${n}`,
      title: `Достижение ${n}`,
      description: `Описание достижения ${n}.`,
      category: index % 2 === 0 ? "Прогресс" : "Задачи",
      icon: `Achievement-${n}`,
      earned: index < 15
    };
  });
}

function makePayload() {
  return { earned: 15, total: 30, items: makeItems(30) };
}

test("parseAchievements accepts valid payloads and ignores unknown fields", () => {
  const payload = makePayload();
  assert.deepEqual(achievements.parseAchievements(payload), payload);
  const single = { earned: 1, total: 1, items: [{ ...makeItems(1)[0], earned: true, extra: "x" }] };
  assert.deepEqual(achievements.parseAchievements(single), { earned: 1, total: 1, items: [{ ...makeItems(1)[0], earned: true }] });
  assert.deepEqual(achievements.parseAchievements({ ...makePayload(), extra: true }), payload);
  const empty = { earned: 0, total: 0, items: [] };
  assert.deepEqual(achievements.parseAchievements(empty), empty);
  // total may exceed the number of items returned in the list.
  const partial = { earned: 1, total: 30, items: makeItems(2) };
  assert.equal(achievements.parseAchievements(partial).items.length, 2);
});

test("parseAchievements rejects malformed totals, items and fields", () => {
  const base = makePayload();
  const item = makeItems(1)[0];
  const invalid = [
    null, undefined, [], "achievements", {},
    { ...base, earned: -1 },
    { ...base, earned: 31 },
    { ...base, earned: 1.5 },
    { ...base, earned: "15" },
    { ...base, total: -1 },
    { ...base, total: 1.5 },
    { ...base, total: "30" },
    { ...base, total: 10 }, // fewer than items
    { ...base, items: "no" },
    { ...base, items: {} },
    { ...base, items: [null] },
    { ...base, items: [item, { ...item, code: "" }] },
    { ...base, items: [item, { ...item, code: "   " }] },
    { ...base, items: [item, { ...item, title: "" }] },
    { ...base, items: [item, { ...item, description: "" }] },
    { ...base, items: [item, { ...item, category: "  " }] },
    { ...base, items: [item, { ...item, title: null }] },
    { ...base, items: [item, { ...item, earned: "yes" }] },
    { ...base, items: [item, { ...item, earned: 1 }] },
    { ...base, items: [item, { ...item, icon: "" }] },
    { ...base, items: [item, { ...item, icon: "Achievement-1" }] },
    { ...base, items: [item, { ...item, icon: "Achievement-01.svg" }] },
    { ...base, items: [item, { ...item, icon: "../Achievement-01" }] },
    { ...base, items: [item, { ...item, icon: "Achievement-01/../x" }] },
    { ...base, items: [item, { ...item, icon: "/design/achievement-symbols/Achievement-01" }] },
    { ...base, items: [item, { ...item, icon: "https://evil.example/Achievement-01.svg" }] },
    { ...base, items: [item, { ...item, icon: null }] }
  ];
  for (const value of invalid) {
    assert.throws(() => achievements.parseAchievements(value), /достижения/i, JSON.stringify(value));
  }
});

test("achievementIconPath builds local static paths and rejects unsafe icons", () => {
  assert.equal(achievements.achievementIconPath("Achievement-01"), "/design/achievement-symbols/Achievement-01.svg");
  assert.equal(achievements.achievementIconPath("Achievement-30"), "/design/achievement-symbols/Achievement-30.svg");
  for (const icon of ["", "Achievement-1", "Achievement-01.svg", "../Achievement-01", "a/b", "https://evil.example/x", "x\"><script>"]) {
    assert.throws(() => achievements.achievementIconPath(icon), /достижения/i, icon);
  }
});

test("AchievementsView renders all achievements, counter and earned/locked states without raw HTML", () => {
  const payload = makePayload();
  payload.items[0] = { ...payload.items[0], title: "<script>alert(1)</script>", description: "a < b <img src=x onerror=alert(1)>" };
  const html = renderToStaticMarkup(React.createElement(AchievementsView, { data: payload }));

  assert.match(html, /<section[^>]*aria-labelledby="achievements-title"[^>]*class="kit-achievements"/);
  assert.match(html, /<h2 id="achievements-title">Достижения<\/h2>/);
  assert.match(html, /15 \/ 30/);
  assert.equal((html.match(/class="kit-achievement-card /g) || []).length, 30);
  assert.equal((html.match(/kit-achievement-card is-earned/g) || []).length, 15);
  assert.equal((html.match(/kit-achievement-card is-locked/g) || []).length, 15);
  assert.equal((html.match(/loading="lazy"/g) || []).length, 30);
  assert.equal((html.match(/width="64"/g) || []).length, 30);
  assert.equal((html.match(/height="64"/g) || []).length, 30);
  assert.equal((html.match(/alt=""/g) || []).length, 30);
  for (let index = 1; index <= 30; index += 1) {
    const icon = `Achievement-${String(index).padStart(2, "0")}`;
    assert.ok(html.includes(`src="/design/achievement-symbols/${icon}.svg"`), icon);
  }
  assert.ok(!html.includes("title=\"Получено\""));
  assert.ok(!html.includes("title=\"Закрыто\""));
  assert.ok(!html.includes('aria-label="Получено 15 из 30"'));
  assert.ok(html.includes("aria-label=\"Достижение 02 — Получено\""));
  assert.ok(html.includes("aria-label=\"Достижение 16 — Закрыто\""));
  assert.ok(!html.includes('title="Достижение 16 — Закрыто"'));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
  assert.ok(!html.includes("<script>alert(1)</script>"));
  assert.ok(!html.includes("<img src=x"));

  const css = readFileSync(path.join(__dirname, "../app/globals.css"), "utf8");
  assert.match(css, /\.kit-achievement-card\.is-locked \.kit-achievement-icon \{[^}]*filter:grayscale\(1\);[^}]*opacity:\.35;/);
  assert.doesNotMatch(css, /\.kit-achievement-card\.is-locked \{[^}]*opacity/);
});

test("achievement API helpers use auth, no-store, encoded usernames and forward the abort signal", async t => {
  const previousWindow = globalThis.window;
  globalThis.window = { localStorage: { getItem: key => key === "qlc:auth-token" ? "secret-token" : null } };
  try {
    const payload = makePayload();
    const controller = new AbortController();
    const calls = [];
    const mock = t.mock.method(globalThis, "fetch", async (url, options) => {
      calls.push({ url, options });
      return new Response(JSON.stringify(payload), { status: 200 });
    });

    const mine = await api.getMyAchievements(controller.signal);
    assert.deepEqual(mine, payload);
    assert.equal(calls.length, 1);
    assert.ok(calls[0].url.endsWith("/api/users/me/achievements"));
    assert.equal(calls[0].options.method, undefined);
    assert.equal(calls[0].options.cache, "no-store");
    assert.equal(calls[0].options.signal, controller.signal);
    assert.equal(calls[0].options.headers.get("Authorization"), "Bearer secret-token");

    const other = await api.getUserAchievements("a b/c", controller.signal);
    assert.deepEqual(other, payload);
    assert.equal(calls.length, 2);
    assert.ok(calls[1].url.endsWith("/api/users/profiles/a%20b%2Fc/achievements"));
    assert.equal(calls[1].options.cache, "no-store");
    assert.equal(calls[1].options.signal, controller.signal);
    assert.equal(calls[1].options.headers.get("Authorization"), "Bearer secret-token");

    mock.mock.restore();

    const bad = t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ earned: 1, total: 0, items: [] }), { status: 200 }));
    await assert.rejects(api.getMyAchievements(), /достижения/i);
    assert.equal(bad.mock.callCount(), 1);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
