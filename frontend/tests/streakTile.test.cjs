const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const { test } = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");
const load = require("./load-ts.cjs");

function loadStreakTile(api, activity) {
  const file = path.join(__dirname, "../components/StreakTile.tsx");
  const slots = [];
  const effects = [];
  const cleanups = [];
  let cursor = 0;
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = initial;
      return [slots[index], value => {
        slots[index] = typeof value === "function" ? value(slots[index]) : value;
      }];
    },
    useEffect(effect, deps) {
      const index = cursor++;
      if (!slots[index] || deps.some((value, i) => value !== slots[index][i])) {
        slots[index] = deps;
        effects.push(effect);
      }
    }
  };
  const compiled = new Module(file, module);
  compiled.paths = Module._nodeModulePaths(path.dirname(file));
  const nativeRequire = compiled.require.bind(compiled);
  compiled.require = name => {
    if (name === "react") return hooks;
    if (name === "@/services/api") return api;
    if (name === "@/services/activity") return activity;
    if (name === "@/components/DesignKit") return load(path.join(__dirname, "../components/DesignKit.tsx"));
    return nativeRequire(name);
  };
  compiled._compile(ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText, file);
  const render = username => { cursor = 0; return compiled.exports.StreakTile({ username }); };
  const flushEffects = () => {
    for (const effect of effects.splice(0)) {
      const cleanup = effect();
      if (typeof cleanup === "function") cleanups.push(cleanup);
    }
  };
  const cleanupEffects = () => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  };
  return { render, flushEffects, cleanupEffects };
}

const flush = async () => {
  for (let i = 0; i < 6; i += 1) await new Promise(resolve => setImmediate(resolve));
};

function activity(from, to, days) {
  return { from, to, timeZone: "Europe/Moscow", totalSubmissions: days.reduce((sum, day) => sum + day.count, 0), days };
}

const activityModule = load(path.join(__dirname, "../services/activity.ts"));

test("StreakTile SSR shows a clock tile with a placeholder and accessible loading label", () => {
  const { StreakTile } = load(path.join(__dirname, "../components/StreakTile.tsx"));
  const html = renderToStaticMarkup(React.createElement(StreakTile, { username: "alice" }));
  assert.match(html, /^<button /);
  assert.ok(html.includes('class="kit-profile-tile kit-profile-tile-button"'));
  assert.ok(html.includes("utility-icons/clock.svg"));
  assert.ok(html.includes('class="kit-profile-tile-value">—<'));
  assert.ok(html.includes('class="kit-profile-tile-caption">Дней подряд<'));
  assert.ok(html.includes('aria-label="Серия дней подряд: загрузка…"'));
});

test("getUserActivity sends an encoded URL with bearer auth, no-store and the abort signal", async t => {
  const previousWindow = globalThis.window;
  globalThis.window = { localStorage: { getItem: key => key === "qlc:auth-token" ? "streak-token" : null } };
  t.after(() => {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  });
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, options });
    return new Response(JSON.stringify(activity("2026-12-22", "2026-12-22", [])), { status: 200 });
  });
  const api = load(path.join(__dirname, "../services/api.ts"));
  const signal = new AbortController().signal;
  await api.getUserActivity("test/name", signal);
  assert.equal(requests.length, 1);
  assert.ok(requests[0].url.endsWith("/api/users/profiles/test%2Fname/activity"));
  assert.equal(requests[0].options.headers.get("Authorization"), "Bearer streak-token");
  assert.equal(requests[0].options.cache, "no-store");
  assert.equal(requests[0].options.signal, signal);
});

test("StreakTile loads the streak, aborts stale requests, resets on username change and retries errors", async () => {
  const requests = [];
  const api = {
    getUserActivity(username, signal) {
      return new Promise((resolve, reject) => requests.push({ username, signal, resolve, reject }));
    }
  };
  const tile = loadStreakTile(api, activityModule);

  const loadingTree = tile.render("alice");
  tile.flushEffects();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].username, "alice");
  assert.ok(requests[0].signal instanceof AbortSignal);
  const loadingHtml = renderToStaticMarkup(loadingTree);
  assert.ok(loadingHtml.includes("utility-icons/clock.svg"));
  assert.ok(loadingHtml.includes(">—<"));
  assert.ok(loadingHtml.includes("Дней подряд"));
  assert.ok(loadingHtml.includes('aria-label="Серия дней подряд: загрузка…"'));

  requests[0].resolve(activity("2026-12-20", "2026-12-22", [
    { date: "2026-12-20", count: 1 },
    { date: "2026-12-21", count: 2 },
    { date: "2026-12-22", count: 3 }
  ]));
  await flush();
  const loadedHtml = renderToStaticMarkup(tile.render("alice"));
  assert.ok(loadedHtml.includes('class="kit-profile-tile-value">3<'));
  assert.ok(loadedHtml.includes('aria-label="Серия дней подряд: 3"'));
  assert.ok(!loadedHtml.includes("kit-profile-tile-meta"));

  tile.cleanupEffects();
  assert.equal(requests[0].signal.aborted, true);

  tile.render("bob");
  tile.flushEffects();
  assert.equal(requests.length, 2);
  assert.equal(requests[1].username, "bob");
  assert.notEqual(requests[1].signal, requests[0].signal);
  const resetHtml = renderToStaticMarkup(tile.render("bob"));
  assert.ok(resetHtml.includes(">—<"), "changing username resets the displayed streak");

  requests[1].reject(new Error("offline"));
  await flush();
  const errorHtml = renderToStaticMarkup(tile.render("bob"));
  assert.ok(errorHtml.includes(">—<"));
  assert.ok(errorHtml.includes("Ошибка · повторить"));
  assert.ok(errorHtml.includes('aria-label="Не удалось загрузить серию дней. Нажмите, чтобы повторить"'));

  tile.render("bob").props.onClick();
  tile.render("bob");
  tile.flushEffects();
  assert.equal(requests.length, 3);
  assert.equal(requests[2].username, "bob");
  requests[2].resolve(activity("2026-12-20", "2026-12-22", [
    { date: "2026-12-20", count: 1 },
    { date: "2026-12-21", count: 1 },
    { date: "2026-12-22", count: 0 }
  ]));
  await flush();
  const retriedHtml = renderToStaticMarkup(tile.render("bob"));
  assert.ok(retriedHtml.includes('class="kit-profile-tile-value">2<'));
  assert.ok(retriedHtml.includes('aria-label="Серия дней подряд: 2"'));

  tile.cleanupEffects();
  assert.equal(requests[2].signal.aborted, true);
});
