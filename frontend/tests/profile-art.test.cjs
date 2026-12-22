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

test("text preserves whitespace, escapes HTML and is contained on narrow screens", () => {
  const html = renderToStaticMarkup(React.createElement(ProfileArt, { text: "  <img>\n x " }));
  assert.ok(html.includes("  &lt;img&gt;\n x "));
  assert.match(html, /overflow-x-auto/);
  assert.match(html, /whitespace-pre/);
  assert.equal(renderToStaticMarkup(React.createElement(ProfileArt, { text: null })), "");
  const editor = renderToStaticMarkup(React.createElement(ProfileArtEditor, { username: "a", userId: 1 }));
  assert.match(editor, /textarea/);
  assert.match(editor, /min-w-0/);
  assert.match(editor, /resize-none/);
  assert.doesNotMatch(editor, /resize-y/);
  assert.match(editor, /Очистить/);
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

test("failed save retains draft, retry succeeds and clearing is saved", async () => {
  const file = path.join(__dirname, "../components/ProfileArt.tsx");
  const slots = [], effects = [], requests = [];
  let cursor = 0, fail = true;
  const hooks = {
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = typeof value === "function" ? value(slots[i]) : value; }]; },
    useRef(initial) { const i = cursor++; if (!(i in slots)) slots[i] = { current: initial }; return slots[i]; },
    useEffect(effect, deps) { const i = cursor++; if (!slots[i] || deps.some((v, j) => v !== slots[i][j])) { slots[i] = deps; effects.push(effect); } }
  };
  const compiled = new Module(file, module);
  compiled.paths = Module._nodeModulePaths(path.dirname(file));
  const nativeRequire = compiled.require.bind(compiled);
  compiled.require = name => name === "react" ? hooks : name === "@/services/api" ? {
    getPublicProfile: async () => ({ id: 1, accessible: true, profileArtText: "old" }),
    updateProfileArtText: async (id, text) => { requests.push({ id, text }); if (fail) throw new TypeError("offline"); return { profileArtText: text }; }
  } : nativeRequire(name);
  compiled._compile(ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText, file);
  const render = () => { cursor = 0; return compiled.exports.ProfileArtEditor({ username: "a", userId: 1 }); };
  const children = node => React.isValidElement(node) ? React.Children.toArray(node.props.children).flatMap(children).concat(node) : [];
  const button = (tree, label) => children(tree).find(n => n.type === "button" && n.props.children === label);
  const textarea = tree => children(tree).find(n => n.type === "textarea");
  const flush = () => new Promise(resolve => setImmediate(resolve));
  render(); effects.splice(0).forEach(effect => effect()); await flush();
  textarea(render()).props.onChange({ target: { value: "  draft\nx" } });
  button(render(), "Сохранить").props.onClick(); await flush();
  assert.equal(textarea(render()).props.value, "  draft\nx");
  assert.ok(children(render()).some(n => n.props.role === "alert"));
  fail = false;
  button(render(), "Сохранить").props.onClick(); await flush();
  button(render(), "Очистить").props.onClick();
  button(render(), "Сохранить").props.onClick(); await flush();
  assert.deepEqual(requests.map(r => r.text), ["  draft\nx", "  draft\nx", null]);
});
