const assert = require("node:assert/strict");
const path = require("node:path");
const { test } = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { readFileSync } = require("node:fs");
const Module = require("node:module");
const ts = require("typescript");
const load = require("./load-ts.cjs");
const { ProfileArt, ProfileArtEditor, validateProfileArtText } = load(path.join(__dirname, "../components/ProfileArt.tsx"));
const { updateProfileArtText } = load(path.join(__dirname, "../services/api.ts"));

const AUTOSAVE_DELAY_MS = 750;

function mountEditor({ profileText = "old", fail = false } = {}) {
  const file = path.join(__dirname, "../components/ProfileArt.tsx");
  const slots = [];
  const effectSlots = new Map();
  const pendingEffects = [];
  const requests = [];
  let cursor = 0;
  let shouldFail = fail;
  let update = async (id, text) => {
    requests.push({ id, text });
    if (shouldFail) throw new TypeError("offline");
    return { profileArtText: text };
  };
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = initial;
      return [slots[index], value => {
        slots[index] = typeof value === "function" ? value(slots[index]) : value;
      }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = { current: initial };
      return slots[index];
    },
    useEffect(effect, deps) {
      const index = cursor++;
      const previous = effectSlots.get(index);
      if (!previous || deps.length !== previous.deps.length || deps.some((value, i) => value !== previous.deps[i])) {
        pendingEffects.push({ index, effect, deps });
      }
    }
  };
  const api = {
    getPublicProfile: async () => ({ id: 1, accessible: true, profileArtText: profileText }),
    updateProfileArtText: (...args) => update(...args)
  };
  const compiled = new Module(file, module);
  compiled.paths = Module._nodeModulePaths(path.dirname(file));
  const nativeRequire = compiled.require.bind(compiled);
  compiled.require = name => name === "react" ? hooks : name === "@/services/api" ? api : nativeRequire(name);
  compiled._compile(ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 }
  }).outputText, file);
  const render = () => {
    cursor = 0;
    return compiled.exports.ProfileArtEditor({ username: "a", userId: 1 });
  };
  const flushEffects = () => {
    while (pendingEffects.length) {
      const batch = pendingEffects.splice(0);
      for (const { index, effect, deps } of batch) {
        const previous = effectSlots.get(index);
        if (previous && typeof previous.cleanup === "function") previous.cleanup();
        const cleanup = effect();
        effectSlots.set(index, { deps, cleanup });
      }
    }
  };
  const settle = () => {
    let tree;
    for (let i = 0; i < 8; i += 1) {
      tree = render();
      flushEffects();
    }
    return tree;
  };
  const unmount = () => {
    for (const { cleanup } of effectSlots.values()) {
      if (typeof cleanup === "function") cleanup();
    }
    effectSlots.clear();
  };
  return {
    settle,
    unmount,
    requests,
    setFail(value) { shouldFail = value; },
    setUpdate(fn) { update = fn; }
  };
}

const children = node => React.isValidElement(node) ? React.Children.toArray(node.props.children).flatMap(children).concat(node) : [];
const findButton = (tree, label) => children(tree).find(node => node.type === "button" && node.props.children === label);
const textarea = tree => children(tree).find(node => node.type === "textarea");
const statusTexts = tree => children(tree).filter(node => node.props.role === "status").map(node => node.props.children).flat().join(" ");
const hasAlert = tree => children(tree).some(node => node.props.role === "alert");
const flush = async () => {
  for (let i = 0; i < 8; i += 1) await new Promise(resolve => setImmediate(resolve));
};
const change = (tree, value) => textarea(tree).props.onChange({ target: { value } });

test("text preserves whitespace, escapes HTML and is contained on narrow screens", () => {
  const html = renderToStaticMarkup(React.createElement(ProfileArt, { text: "  <img>\n x " }));
  assert.ok(html.includes("  &lt;img&gt;\n x "));
  assert.match(html, /overflow-x-auto/);
  assert.match(html, /whitespace-pre/);
  assert.equal(renderToStaticMarkup(React.createElement(ProfileArt, { text: null })), "");
  const editor = renderToStaticMarkup(React.createElement(ProfileArtEditor, { username: "a", userId: 1 }));
  assert.match(editor, /<textarea/);
  assert.match(editor, /min-w-0/);
  assert.match(editor, /h-32/);
  assert.match(editor, /overflow-auto/);
  assert.match(editor, /resize-none/);
  assert.doesNotMatch(editor, /resize-y/);
  assert.match(editor, /Текст профиля/);
  assert.doesNotMatch(editor, /Сохранить/);
  assert.doesNotMatch(editor, /Очистить/);
  assert.doesNotMatch(editor, /<button/);
});

test("validation limits size and rejects controls and bidi", () => {
  assert.equal(validateProfileArtText(" 😀\n x"), "");
  for (const value of ["x".repeat(4001), "\n".repeat(40), "\u202e", "\t", "\ud800"]) {
    assert.notEqual(validateProfileArtText(value), "");
  }
  assert.equal(validateProfileArtText("x".repeat(4000)), "");
});

test("save and clear use authenticated no-store PUT with expected account", async t => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, options });
    return new Response(options.body, { status: 200 });
  });
  await updateProfileArtText(42, " a\n b");
  await updateProfileArtText(42, null);
  for (const [i, value] of [" a\n b", null].entries()) {
    assert.ok(requests[i].url.endsWith("/api/users/me/profile-art-text"));
    assert.equal(requests[i].options.method, "PUT");
    assert.equal(requests[i].options.cache, "no-store");
    assert.deepEqual(JSON.parse(requests[i].options.body), { userId: 42, profileArtText: value });
  }
});

test("autosave debounces edits, shows statuses, hides saved message and saves empty text as null", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const editor = mountEditor({ profileText: "old" });
  let tree = editor.settle();
  await flush();
  tree = editor.settle();
  assert.equal(textarea(tree).props.value, "old");
  assert.equal(textarea(tree).props.disabled, false);
  assert.equal(findButton(tree, "Сохранить"), undefined);
  assert.equal(findButton(tree, "Очистить"), undefined);
  assert.deepEqual(editor.requests, []);

  change(tree, "  draft\nx");
  tree = editor.settle();
  assert.equal(textarea(tree).props.value, "  draft\nx");
  t.mock.timers.tick(AUTOSAVE_DELAY_MS - 1);
  await flush();
  tree = editor.settle();
  assert.deepEqual(editor.requests, [], "debounce must wait before PUT");

  t.mock.timers.tick(1);
  await flush();
  tree = editor.settle();
  assert.deepEqual(editor.requests, [{ id: 1, text: "  draft\nx" }]);
  assert.match(statusTexts(tree), /Сохранено\./);

  t.mock.timers.tick(2000);
  await flush();
  tree = editor.settle();
  assert.doesNotMatch(statusTexts(tree), /Сохранено\./);

  change(tree, "");
  tree = editor.settle();
  t.mock.timers.tick(AUTOSAVE_DELAY_MS);
  await flush();
  tree = editor.settle();
  assert.deepEqual(editor.requests.map(request => request.text), ["  draft\nx", null]);
  assert.equal(textarea(tree).props.value, "");

  t.mock.timers.tick(5000);
  await flush();
  editor.settle();
  assert.equal(editor.requests.length, 2, "no extra PUT when draft matches saved");
  editor.unmount();
});

test("failed save retains draft, does not loop, and retries after a new edit; invalid text is not sent", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const editor = mountEditor({ profileText: "old", fail: true });
  let tree = editor.settle();
  await flush();
  tree = editor.settle();

  change(tree, "  draft\nx");
  editor.settle();
  t.mock.timers.tick(AUTOSAVE_DELAY_MS);
  await flush();
  tree = editor.settle();
  assert.deepEqual(editor.requests, [{ id: 1, text: "  draft\nx" }]);
  assert.equal(textarea(tree).props.value, "  draft\nx");
  assert.equal(hasAlert(tree), true);
  assert.doesNotMatch(statusTexts(tree), /Сохранено\./);

  t.mock.timers.tick(5000);
  await flush();
  tree = editor.settle();
  assert.equal(editor.requests.length, 1, "failed text must not retry automatically");
  assert.equal(hasAlert(tree), true);

  editor.setFail(false);
  change(tree, "  fixed\nx");
  editor.settle();
  t.mock.timers.tick(AUTOSAVE_DELAY_MS);
  await flush();
  tree = editor.settle();
  assert.deepEqual(editor.requests.map(request => request.text), ["  draft\nx", "  fixed\nx"]);
  assert.equal(textarea(tree).props.value, "  fixed\nx");
  assert.equal(hasAlert(tree), false);
  assert.match(statusTexts(tree), /Сохранено\./);

  const invalid = "x".repeat(4001);
  change(tree, invalid);
  editor.settle();
  t.mock.timers.tick(AUTOSAVE_DELAY_MS);
  await flush();
  tree = editor.settle();
  assert.equal(editor.requests.length, 2, "invalid text must not be sent");
  assert.equal(hasAlert(tree), true);
  assert.equal(textarea(tree).props.value, invalid);

  change(tree, "ok");
  editor.settle();
  t.mock.timers.tick(AUTOSAVE_DELAY_MS);
  await flush();
  tree = editor.settle();
  assert.deepEqual(editor.requests.map(request => request.text), ["  draft\nx", "  fixed\nx", "ok"]);
  assert.equal(hasAlert(tree), false);
  editor.unmount();
});

test("editing during an in-flight save keeps input enabled, avoids parallel PUTs and saves the latest draft", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const editor = mountEditor({ profileText: "old" });
  const pending = [];
  editor.setUpdate((id, text) => {
    editor.requests.push({ id, text });
    return new Promise(resolve => pending.push(() => resolve({ profileArtText: text })));
  });
  let tree = editor.settle();
  await flush();
  tree = editor.settle();

  change(tree, "first");
  editor.settle();
  t.mock.timers.tick(AUTOSAVE_DELAY_MS);
  await flush();
  tree = editor.settle();
  assert.equal(editor.requests.length, 1);
  assert.equal(textarea(tree).props.disabled, false, "saving must not block textarea");
  assert.match(statusTexts(tree), /Сохраняем…/);
  assert.equal(pending.length, 1);

  change(tree, "second");
  tree = editor.settle();
  assert.equal(textarea(tree).props.value, "second");
  t.mock.timers.tick(AUTOSAVE_DELAY_MS);
  await flush();
  assert.equal(editor.requests.length, 1, "must not send a parallel PUT");

  pending.shift()();
  await flush();
  editor.settle();
  t.mock.timers.tick(AUTOSAVE_DELAY_MS);
  await flush();
  editor.settle();
  assert.deepEqual(editor.requests.map(request => request.text), ["first", "second"]);

  pending.shift()();
  await flush();
  tree = editor.settle();
  assert.equal(textarea(tree).props.value, "second");
  assert.equal(hasAlert(tree), false);
  assert.match(statusTexts(tree), /Сохранено\./);
  editor.unmount();
});
