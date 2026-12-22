const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");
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

function findAll(node, predicate, out = []) {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const child of node) findAll(child, predicate, out);
    return out;
  }
  if (!React.isValidElement(node)) return out;
  if (predicate(node)) out.push(node);
  findAll(node.props?.children, predicate, out);
  return out;
}

const flush = async () => {
  for (let i = 0; i < 6; i += 1) await new Promise(resolve => setImmediate(resolve));
};

function loadAchievementsTile(apiMock) {
  const file = path.join(__dirname, "../components/AchievementsGrid.tsx");
  const states = [];
  const refs = [];
  const depSlots = [];
  const effects = [];
  const cleanups = [];
  let cursor = 0;
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in states)) states[index] = initial;
      return [states[index], value => {
        states[index] = typeof value === "function" ? value(states[index]) : value;
      }];
    },
    useEffect(effect, deps) {
      const index = cursor++;
      if (!depSlots[index] || deps.some((value, i) => value !== depSlots[index][i])) {
        depSlots[index] = deps;
        effects.push(effect);
      }
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in refs)) refs[index] = { current: initial };
      return refs[index];
    }
  };
  const compiled = new Module(file, module);
  compiled.paths = Module._nodeModulePaths(path.dirname(file));
  const nativeRequire = compiled.require.bind(compiled);
  compiled.require = name => {
    if (name === "react") return hooks;
    if (name === "@/components/DesignKit") return load(path.join(__dirname, "../components/DesignKit.tsx"));
    if (name === "../services/api") return apiMock;
    if (name === "../services/achievements") return load(path.join(__dirname, "../services/achievements.ts"));
    return nativeRequire(name);
  };
  compiled._compile(ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText, file);
  const render = () => {
    cursor = 0;
    return compiled.exports.AchievementsTile();
  };
  const flushEffects = () => {
    for (const effect of effects.splice(0)) {
      const cleanup = effect();
      if (typeof cleanup === "function") cleanups.push(cleanup);
    }
  };
  const cleanupEffects = () => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  };
  return { render, flushEffects, cleanupEffects, exports: compiled.exports };
}

test("achievementPercent rounds progress and guards a zero total", () => {
  const { achievementPercent } = load(path.join(__dirname, "../components/AchievementsGrid.tsx"));
  assert.equal(achievementPercent(15, 30), 50);
  assert.equal(achievementPercent(1, 3), 33);
  assert.equal(achievementPercent(2, 3), 67);
  assert.equal(achievementPercent(30, 30), 100);
  assert.equal(achievementPercent(0, 0), 0);
});

test("AchievementsTile renders loading, percent, earned/total and opens the 30-achievement dialog", async () => {
  const requests = [];
  const apiMock = {
    getMyAchievements(signal) {
      return new Promise((resolve, reject) => requests.push({ signal, resolve, reject }));
    }
  };
  const tile = loadAchievementsTile(apiMock);

  const loadingTree = tile.render();
  tile.flushEffects();
  assert.equal(requests.length, 1);
  assert.ok(requests[0].signal instanceof AbortSignal);
  const loadingHtml = renderToStaticMarkup(loadingTree);
  assert.ok(loadingHtml.includes('class="kit-profile-tile kit-profile-tile-button"'));
  assert.ok(loadingHtml.includes("utility-icons/check.svg"));
  assert.ok(loadingHtml.includes(">—%<"));
  assert.ok(loadingHtml.includes(">Загрузка…<"));
  assert.ok(loadingHtml.includes('role="status"'));
  assert.ok(loadingHtml.includes('class="kit-profile-tile-caption">Достижения<'));
  assert.ok(loadingHtml.includes('type="button"'));
  assert.ok(loadingHtml.includes('aria-label="Достижения: загрузка…"'));
  assert.ok(!loadingHtml.includes("<dialog"));

  requests[0].resolve(makePayload());
  await flush();
  const loadedTree = tile.render();
  const loadedHtml = renderToStaticMarkup(loadedTree);
  assert.ok(loadedHtml.includes(">50%<"));
  assert.ok(loadedHtml.includes(">15 / 30<"));
  assert.ok(loadedHtml.includes('aria-label="Достижения: 50%. Открыть достижения"'));
  assert.ok(loadedHtml.includes('aria-haspopup="dialog"'));
  assert.ok(loadedHtml.includes('class="kit-dialog kit-achievements-dialog"'));
  assert.ok(loadedHtml.includes('aria-labelledby="achievements-dialog-title"'));
  assert.ok(loadedHtml.includes('<h2 id="achievements-dialog-title">Достижения</h2>'));
  assert.ok(loadedHtml.includes('aria-label="Закрыть достижения"'));
  assert.equal((loadedHtml.match(/class="kit-achievement-card /g) || []).length, 30);

  const dialogEl = findAll(loadedTree, el => el.type === "dialog")[0];
  assert.ok(dialogEl, "dialog must render once achievements are loaded");
  const ref = dialogEl.props.ref || dialogEl.ref;
  assert.ok(ref && typeof ref === "object");
  const dialogCalls = [];
  ref.current = {
    open: false,
    showModal() {
      dialogCalls.push("showModal");
      this.open = true;
    },
    close() {
      dialogCalls.push("close");
      this.open = false;
    }
  };

  const tileButton = findAll(loadedTree, el => el.type === "button" && el.props.className?.includes("kit-profile-tile-button"))[0];
  assert.equal(tileButton.props["aria-expanded"], false);
  tileButton.props.onClick();
  assert.deepEqual(dialogCalls, ["showModal"]);
  const openTree = tile.render();
  const openHtml = renderToStaticMarkup(openTree);
  assert.ok(openHtml.includes('aria-expanded="true"'));

  const closeButton = findAll(openTree, el => el.type === "button" && el.props.className === "kit-achievements-dialog-close")[0];
  assert.ok(closeButton);
  closeButton.props.onClick();
  assert.deepEqual(dialogCalls, ["showModal", "close"]);
  assert.ok(renderToStaticMarkup(tile.render()).includes('aria-expanded="false"'));

  const reopenedTree = tile.render();
  const reopenButton = findAll(reopenedTree, el => el.type === "button" && el.props.className?.includes("kit-profile-tile-button"))[0];
  reopenButton.props.onClick();
  assert.deepEqual(dialogCalls, ["showModal", "close", "showModal"]);
  const reopenedDialog = findAll(tile.render(), el => el.type === "dialog")[0];
  reopenedDialog.props.onClose();
  assert.ok(renderToStaticMarkup(tile.render()).includes('aria-expanded="false"'));

  tile.cleanupEffects();
  assert.equal(requests[0].signal.aborted, true);
});

test("AchievementsTile shows an error, retries on activation and never opens without data", async () => {
  const requests = [];
  const apiMock = {
    getMyAchievements(signal) {
      return new Promise((resolve, reject) => requests.push({ signal, resolve, reject }));
    }
  };
  const tile = loadAchievementsTile(apiMock);

  const loadingTree = tile.render();
  tile.flushEffects();
  const loadingButton = findAll(loadingTree, el => el.type === "button" && el.props.className?.includes("kit-profile-tile-button"))[0];
  loadingButton.props.onClick();
  assert.equal(requests.length, 1, "click while loading must not fetch again or open the dialog");
  assert.ok(!renderToStaticMarkup(loadingTree).includes("<dialog"));

  requests[0].reject(new Error("offline"));
  await flush();
  const errorTree = tile.render();
  const errorHtml = renderToStaticMarkup(errorTree);
  assert.ok(errorHtml.includes(">—%<"));
  assert.ok(errorHtml.includes('role="alert"'));
  assert.ok(errorHtml.includes("Ошибка · повторить"));
  assert.ok(errorHtml.includes('aria-label="Не удалось загрузить достижения. Нажмите, чтобы повторить"'));
  assert.ok(!errorHtml.includes("<dialog"));

  const errorButton = findAll(errorTree, el => el.type === "button" && el.props.className?.includes("kit-profile-tile-button"))[0];
  errorButton.props.onClick();
  tile.cleanupEffects();
  tile.render();
  tile.flushEffects();
  assert.equal(requests.length, 2);
  assert.equal(requests[0].signal.aborted, true);
  assert.notEqual(requests[1].signal, requests[0].signal);

  requests[1].resolve(makePayload());
  await flush();
  const recoveredHtml = renderToStaticMarkup(tile.render());
  assert.ok(recoveredHtml.includes(">50%<"));
  assert.ok(recoveredHtml.includes('aria-label="Достижения: 50%. Открыть достижения"'));

  tile.cleanupEffects();
  assert.equal(requests[1].signal.aborted, true);
});

test("personal profile renders the achievements tile while the public profile keeps the full grid", () => {
  const profile = readFileSync(path.join(__dirname, "../app/profile/page.tsx"), "utf8");
  const publicProfile = readFileSync(path.join(__dirname, "../components/PublicProfile.tsx"), "utf8");
  const css = readFileSync(path.join(__dirname, "../app/globals.css"), "utf8");

  assert.ok(profile.includes('import { AchievementsTile } from "@/components/AchievementsGrid";'));
  assert.ok(profile.includes("<AchievementsTile key={`achievements:${user.id}`} />"));
  assert.ok(!profile.includes("import { Achievements }"));
  assert.ok(!profile.includes("<Achievements "));
  assert.ok(!profile.includes("<Achievements key="));
  assert.ok(publicProfile.includes('<Achievements key={`achievements:${profile.username}`} username={profile.username} />'));
  assert.ok(!publicProfile.includes("AchievementsTile"));

  assert.match(css, /\.kit-achievements-dialog \{[^}]*position:fixed;[^}]*inset:0;[^}]*margin:auto/);
  assert.match(css, /\.kit-achievements-dialog \{[^}]*max-width:1100px/);
  assert.match(css, /\.kit-achievements-dialog \{[^}]*max-height:90vh/);
  assert.match(css, /\.kit-achievements-dialog \{[^}]*overflow:auto/);
  assert.match(css, /\.kit-achievements-dialog::backdrop \{[^}]*background:rgba\(0,0,0,\.75\)/);
  assert.match(css, /\.kit-achievements-dialog-close \{[^}]*position:absolute/);
  assert.match(css, /@media \(max-width:767px\) \{[\s\S]*?\.kit-achievements-dialog \{[^}]*width:calc\(100% - 16px\)/);
});
