const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const load = require("./load-ts.cjs");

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

function loadLeaderboardTile(apiMock) {
  const file = path.join(__dirname, "../components/Leaderboard.tsx");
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
    if (name === "../services/rating") return load(path.join(__dirname, "../services/rating.ts"));
    if (name === "../services/social") return load(path.join(__dirname, "../services/social.ts"));
    return nativeRequire(name);
  };
  compiled._compile(ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText, file);
  const render = userId => {
    cursor = 0;
    return compiled.exports.LeaderboardTile({ userId });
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
  return { render, flushEffects, cleanupEffects };
}

const entries = [
  { rank: 1, username: "alice", rating: 700, solvedTasks: 20 },
  { rank: 2, username: "bob", rating: 200, solvedTasks: 10 }
];

test("LeaderboardTile shows loading, rank, opens the leaderboard dialog and handles closing", async () => {
  const requests = [];
  const apiMock = {
    getLeaderboard(signal) {
      return new Promise((resolve, reject) => requests.push({ signal, resolve, reject }));
    }
  };
  const tile = loadLeaderboardTile(apiMock);

  const loadingTree = tile.render(1);
  tile.flushEffects();
  assert.equal(requests.length, 1);
  assert.ok(requests[0].signal instanceof AbortSignal);
  const loadingHtml = renderToStaticMarkup(loadingTree);
  assert.ok(loadingHtml.includes('class="kit-profile-tile kit-profile-tile-button"'));
  assert.ok(loadingHtml.includes("utility-icons/grid.svg"));
  assert.ok(loadingHtml.includes(">—<"));
  assert.ok(loadingHtml.includes(">Загрузка…<"));
  assert.ok(loadingHtml.includes('role="status"'));
  assert.ok(loadingHtml.includes('class="kit-profile-tile-caption">Лидеры<'));
  assert.ok(loadingHtml.includes('type="button"'));
  assert.ok(loadingHtml.includes('aria-label="Таблица лидеров: загрузка…"'));
  assert.ok(!loadingHtml.includes("<dialog"));

  const loadingButton = findAll(loadingTree, el => el.type === "button" && el.props.className?.includes("kit-profile-tile-button"))[0];
  loadingButton.props.onClick();
  assert.equal(requests.length, 1, "click while loading must not fetch again or open the dialog");
  assert.ok(!renderToStaticMarkup(loadingTree).includes("<dialog"));

  requests[0].resolve({
    entries,
    me: { rank: 7, username: "carol", rating: 50, solvedTasks: 4 }
  });
  await flush();
  const loadedTree = tile.render(1);
  const loadedHtml = renderToStaticMarkup(loadedTree);
  assert.ok(loadedHtml.includes(">#7<"));
  assert.ok(loadedHtml.includes('class="kit-profile-tile-caption">Лидеры<'));
  assert.ok(loadedHtml.includes('aria-label="Таблица лидеров — открыть"'));
  assert.ok(loadedHtml.includes('aria-haspopup="dialog"'));
  assert.ok(loadedHtml.includes('class="kit-dialog kit-leaderboard-dialog"'));
  assert.ok(loadedHtml.includes('aria-labelledby="leaderboard-dialog-title"'));
  assert.ok(loadedHtml.includes('<h2 id="leaderboard-dialog-title">Таблица лидеров</h2>'));
  assert.ok(loadedHtml.includes('aria-label="Закрыть таблицу лидеров"'));
  assert.ok(loadedHtml.includes('href="/users/alice"'));
  assert.ok(loadedHtml.includes(">@carol</a>"));
  assert.ok(loadedHtml.includes("kit-leaderboard-table"));
  assert.ok(!loadedHtml.includes("Загрузка…"));

  const dialogEl = findAll(loadedTree, el => el.type === "dialog")[0];
  assert.ok(dialogEl, "dialog must render once leaderboard data is loaded");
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
  const openTree = tile.render(1);
  assert.ok(renderToStaticMarkup(openTree).includes('aria-expanded="true"'));

  const closeButton = findAll(openTree, el => el.type === "button" && el.props.className === "kit-leaderboard-dialog-close")[0];
  assert.ok(closeButton);
  closeButton.props.onClick();
  assert.deepEqual(dialogCalls, ["showModal", "close"]);
  assert.ok(renderToStaticMarkup(tile.render(1)).includes('aria-expanded="false"'));

  const reopenedTree = tile.render(1);
  const reopenButton = findAll(reopenedTree, el => el.type === "button" && el.props.className?.includes("kit-profile-tile-button"))[0];
  reopenButton.props.onClick();
  assert.deepEqual(dialogCalls, ["showModal", "close", "showModal"]);
  const reopenedDialog = findAll(tile.render(1), el => el.type === "dialog")[0];
  reopenedDialog.props.onClose();
  assert.ok(renderToStaticMarkup(tile.render(1)).includes('aria-expanded="false"'));

  tile.cleanupEffects();
  assert.equal(requests[0].signal.aborted, true);
});

test("LeaderboardTile shows an error, retries on activation, handles unranked state and reloads on userId change", async () => {
  const requests = [];
  const apiMock = {
    getLeaderboard(signal) {
      return new Promise((resolve, reject) => requests.push({ signal, resolve, reject }));
    }
  };
  const tile = loadLeaderboardTile(apiMock);

  const loadingTree = tile.render(1);
  tile.flushEffects();
  const loadingButton = findAll(loadingTree, el => el.type === "button" && el.props.className?.includes("kit-profile-tile-button"))[0];
  loadingButton.props.onClick();
  assert.equal(requests.length, 1);

  requests[0].reject(new Error("offline"));
  await flush();
  const errorTree = tile.render(1);
  const errorHtml = renderToStaticMarkup(errorTree);
  assert.ok(errorHtml.includes(">—<"));
  assert.ok(errorHtml.includes('role="alert"'));
  assert.ok(errorHtml.includes("Ошибка · повторить"));
  assert.ok(errorHtml.includes('aria-label="Не удалось загрузить таблицу лидеров. Нажмите, чтобы повторить"'));
  assert.ok(!errorHtml.includes("<dialog"));

  const errorButton = findAll(errorTree, el => el.type === "button" && el.props.className?.includes("kit-profile-tile-button"))[0];
  errorButton.props.onClick();
  tile.cleanupEffects();
  assert.equal(requests[0].signal.aborted, true);
  tile.render(1);
  tile.flushEffects();
  assert.equal(requests.length, 2);
  assert.notEqual(requests[1].signal, requests[0].signal);

  requests[1].resolve({
    entries,
    me: { rank: 0, username: "newbie", rating: 0, solvedTasks: 0 }
  });
  await flush();
  const unrankedHtml = renderToStaticMarkup(tile.render(1));
  assert.ok(unrankedHtml.includes(">—<"));
  assert.ok(unrankedHtml.includes('aria-label="Таблица лидеров — открыть"'));
  assert.ok(unrankedHtml.includes("Пока нет рейтинга — решайте задачи, чтобы попасть в таблицу лидеров."));

  tile.cleanupEffects();
  tile.render(2);
  tile.flushEffects();
  assert.equal(requests.length, 3, "changing userId must refetch the leaderboard");
  assert.equal(requests[1].signal.aborted, true);
  assert.notEqual(requests[2].signal, requests[1].signal);

  tile.cleanupEffects();
  assert.equal(requests[2].signal.aborted, true);
});

test("leaderboard dialog is fixed, centered and responsive", () => {
  const css = readFileSync(path.join(__dirname, "../app/globals.css"), "utf8");
  assert.match(css, /\.kit-leaderboard-dialog \{[^}]*position:fixed;[^}]*inset:0;[^}]*margin:auto/);
  assert.match(css, /\.kit-leaderboard-dialog \{[^}]*max-width:900px/);
  assert.match(css, /\.kit-leaderboard-dialog \{[^}]*max-height:90vh/);
  assert.match(css, /\.kit-leaderboard-dialog \{[^}]*overflow:auto/);
  assert.match(css, /\.kit-leaderboard-dialog::backdrop \{[^}]*background:rgba\(0,0,0,\.75\)/);
  assert.match(css, /\.kit-leaderboard-dialog-close \{[^}]*position:absolute/);
  assert.match(css, /@media \(max-width:767px\) \{[\s\S]*?\.kit-leaderboard-dialog \{[^}]*width:calc\(100% - 16px\)/);
});

test("leaderboard request is authenticated, no-store and forwards the abort signal", async t => {
  const api = load(path.join(__dirname, "../services/api.ts"));
  const previousWindow = globalThis.window;
  globalThis.window = { localStorage: { getItem: key => key === "qlc:auth-token" ? "secret-token" : null } };
  try {
    const board = { entries, me: entries[0] };
    const calls = [];
    t.mock.method(globalThis, "fetch", async (url, options) => {
      calls.push({ url, options });
      return new Response(JSON.stringify(board), { status: 200 });
    });
    const controller = new AbortController();
    assert.deepEqual(await api.getLeaderboard(controller.signal), board);
    assert.equal(calls.length, 1);
    assert.ok(calls[0].url.endsWith("/api/leaderboard"));
    assert.equal(calls[0].options.cache, "no-store");
    assert.equal(calls[0].options.signal, controller.signal);
    assert.equal(calls[0].options.headers.get("Authorization"), "Bearer secret-token");
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
