const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const Module = require("node:module");
const ts = require("typescript");
const load = require("./load-ts.cjs");

function loadFriendsTile(api) {
  const file = path.join(__dirname, "../components/FriendsTile.tsx");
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
  const Link = ({ href, children, ...props }) => React.createElement("a", { href, ...props }, children);
  const compiled = new Module(file, module);
  compiled.paths = Module._nodeModulePaths(path.dirname(file));
  const nativeRequire = compiled.require.bind(compiled);
  compiled.require = name => {
    if (name === "react") return hooks;
    if (name === "next/link") return { __esModule: true, default: Link };
    if (name === "@/services/api") return api;
    if (name === "@/components/DesignKit") return load(path.join(__dirname, "../components/DesignKit.tsx"));
    return nativeRequire(name);
  };
  compiled._compile(ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText, file);
  const render = userId => { cursor = 0; return compiled.exports.FriendsTile({ userId }); };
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

test("FriendsTile fetches /api/friends with auth, no-store signal, renders count and links to /friends", async t => {
  const previousWindow = globalThis.window;
  globalThis.window = { localStorage: { getItem: key => key === "qlc:auth-token" ? "friends-token" : null } };
  t.after(() => {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  });
  const requests = [];
  let payload = [{ id: 1 }, { id: 2 }, { id: 3 }];
  let fail = false;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, options });
    if (fail) throw new TypeError("offline");
    return new Response(JSON.stringify(payload), { status: 200 });
  });
  const api = load(path.join(__dirname, "../services/api.ts"));
  const tile = loadFriendsTile(api);

  const loadingTree = tile.render(7);
  tile.flushEffects();
  const loadingHtml = renderToStaticMarkup(loadingTree);
  assert.ok(loadingHtml.includes('href="/friends"'));
  assert.ok(loadingHtml.includes(">—<"));
  assert.ok(loadingHtml.includes("Друзья. Перейти к списку друзей"));
  await flush();

  assert.equal(requests.length, 1);
  assert.ok(requests[0].url.endsWith("/api/friends"));
  assert.equal(requests[0].options.cache, "no-store");
  assert.equal(requests[0].options.headers.get("Authorization"), "Bearer friends-token");
  assert.ok(requests[0].options.signal instanceof AbortSignal);

  const loaded = tile.render(7);
  const html = renderToStaticMarkup(loaded);
  assert.ok(html.includes('href="/friends"'));
  assert.match(html, /class="kit-profile-tile kit-profile-tile-link"/);
  assert.ok(html.includes("kit-profile-tile-icon"));
  assert.ok(html.includes("utility-icons/user.svg"));
  assert.ok(html.includes(">3<"));
  assert.ok(html.includes("Друзья"));
  assert.ok(html.includes('aria-label="Друзья: 3. Перейти к списку друзей"'));

  tile.cleanupEffects();
  assert.equal(requests[0].options.signal.aborted, true);

  payload = [{ id: 9 }];
  const nextTree = tile.render(8);
  tile.flushEffects();
  await flush();
  assert.equal(requests.length, 2);
  assert.notEqual(requests[1].options.signal, requests[0].options.signal);
  const nextHtml = renderToStaticMarkup(tile.render(8));
  assert.ok(nextHtml.includes(">1<"));
  assert.ok(nextHtml.includes('aria-label="Друзья: 1. Перейти к списку друзей"'));
  assert.ok(nextTree);

  tile.cleanupEffects();
  fail = true;
  tile.render(9);
  tile.flushEffects();
  await flush();
  const errorHtml = renderToStaticMarkup(tile.render(9));
  assert.ok(errorHtml.includes(">—<"));
  assert.ok(errorHtml.includes("Друзья. Перейти к списку друзей"));
});
