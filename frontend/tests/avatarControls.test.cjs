const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");
const React = require("react");

const pageFile = path.join(__dirname, "../app/profile/page.tsx");

function readSource(file) {
  return readFileSync(file, "utf8");
}

function collect(element, result = []) {
  if (!React.isValidElement(element)) return result;
  result.push(element);
  React.Children.forEach(element.props.children, child => collect(child, result));
  return result;
}

function find(tree, predicate) {
  return collect(tree).find(predicate);
}

const flush = async () => {
  for (let i = 0; i < 8; i += 1) await new Promise(resolve => setImmediate(resolve));
};

function loadProfilePage({ avatar = false } = {}) {
  const file = pageFile;
  const slots = [];
  const effects = [];
  const requests = [];
  let cursor = 0;
  const user = { id: 7, username: "ada", email: "ada@example.com", emailVerified: true };
  const router = { replace() {} };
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
      if (!slots[index] || deps.some((value, i) => value !== slots[index][i])) {
        slots[index] = deps;
        effects.push(effect);
      }
    }
  };
  const empty = () => null;
  const api = {
    deleteMyAvatar: async () => {},
    formatRussianCountWord: (count, forms) => forms[0],
    getMyAvatar: async () => {
      requests.push("avatar");
      return avatar ? new Blob(["x"], { type: "image/png" }) : null;
    },
    getMyLearningCourses: async () => {
      requests.push("courses");
      return [];
    },
    requestEmailVerification: async () => {},
    uploadMyAvatar: async () => {}
  };
  const compiled = new Module(file, module);
  compiled.paths = Module._nodeModulePaths(path.dirname(file));
  const nativeRequire = compiled.require.bind(compiled);
  compiled.require = name => {
    if (name === "react") return hooks;
    if (name === "next/link") {
      return { __esModule: true, default: ({ children, ...props }) => React.createElement("a", props, children) };
    }
    if (name === "next/navigation") return { useRouter: () => router };
    if (name === "@/components/AuthProvider") return { useAuth: () => ({ loading: false, user }) };
    if (name === "@/components/courseLanguages") return { courseLanguage: value => ({ label: value }) };
    if (name === "@/components/DesignKit") return { CourseArtwork: empty, KitIcon: empty };
    if (name === "@/components/AchievementsGrid") return { AchievementsTile: empty };
    if (name === "@/components/SiteFooter") return { SiteFooter: empty };
    if (name === "@/components/ContinueLearning") return { ContinueLearningTile: empty };
    if (name === "@/components/Leaderboard") return { LeaderboardTile: empty };
    if (name === "@/components/RatingSummary") return { RatingSummary: empty };
    if (name === "@/components/ProfileSocial") return { ProfileSocial: empty };
    if (name === "@/components/FriendsTile") return { FriendsTile: empty };
    if (name === "@/components/StreakTile") return { StreakTile: empty };
    if (name === "@/components/ProfileArt") return { ProfileArtEditor: empty };
    if (name === "@/components/PageState") return { PageState: empty };
    if (name === "@/components/ui") return { Alert: empty, ButtonLink: empty, Progress: empty };
    if (name === "@/services/api") return api;
    if (name === "@/services/learningProgress") return { getLearningHref: () => "#", getNextLearningLesson: () => null };
    return nativeRequire(name);
  };
  compiled._compile(ts.transpileModule(readSource(file), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText, file);
  const render = () => {
    cursor = 0;
    return compiled.exports.default();
  };
  const flushEffects = () => {
    for (const effect of effects.splice(0)) effect();
  };
  return { render, flushEffects, requests };
}

test("profile avatar controls live inside the avatar box with accessible trigger and feedback below it", () => {
  const source = readSource(pageFile);
  const css = readSource(path.join(__dirname, "../app/globals.css"));

  assert.ok(source.includes("md:!grid-cols-[176px_minmax(0,1fr)_minmax(0,1fr)]"));
  assert.ok(source.includes('kit-avatar-box${avatarControlsOpen ? " is-open" : ""}'));

  const boxStart = source.indexOf('<div className={`kit-avatar-box');
  const detailsStart = source.indexOf('<div className="kit-profile-details">');
  const artStart = source.indexOf("<ProfileArtEditor");
  assert.ok(boxStart > -1 && detailsStart > boxStart && artStart > detailsStart);

  const avatarColumn = source.slice(boxStart, detailsStart);
  const detailsColumn = source.slice(detailsStart, artStart);
  const controlsStart = avatarColumn.indexOf('<div className="kit-profile-avatar-controls"');
  const feedbackStart = avatarColumn.indexOf("kit-profile-avatar-feedback");

  assert.ok(avatarColumn.includes('<div className="kit-avatar">'));
  assert.ok(avatarColumn.includes('className="kit-profile-avatar-trigger"'));
  assert.ok(avatarColumn.includes('aria-label="Действия с аватаркой"'));
  assert.ok(avatarColumn.includes("aria-expanded={avatarControlsOpen}"));
  assert.ok(avatarColumn.includes('aria-controls="profile-avatar-controls"'));
  assert.ok(avatarColumn.includes('id="profile-avatar-controls"'));
  assert.ok(avatarColumn.includes('className="kit-profile-avatar-change"'));
  assert.ok(avatarColumn.includes('className="kit-profile-avatar-delete"'));
  assert.ok(avatarColumn.includes('aria-label="Удалить фото"'));
  assert.ok(controlsStart > -1 && feedbackStart > controlsStart, "feedback should sit below the avatar box instead of inside controls");
  assert.ok(!avatarColumn.slice(controlsStart, feedbackStart).includes("avatar-feedback"));
  assert.ok(!detailsColumn.includes("kit-profile-avatar-controls"));
  assert.ok(!detailsColumn.includes("kit-profile-avatar-actions"));
  assert.ok(source.includes('className="sr-only"'), "file input must stay visually hidden");
  assert.ok(source.includes("avatarError") && source.includes("avatarMessage"));
  assert.ok(avatarColumn.includes('role="alert"') && avatarColumn.includes('role="status"'));

  assert.match(css, /\.kit-profile-header \{[^}]*grid-template-columns:176px minmax\(0,1fr\)/);
  assert.match(css, /\.kit-avatar-box \{[^}]*position:relative[^}]*width:176px; height:176px/);
  assert.match(css, /\.kit-avatar \{[^}]*width:176px; height:176px; font-size:56px/);
  assert.match(css, /\.kit-profile-avatar-trigger \{[^}]*position:absolute[^}]*inset:0[^}]*z-index:2/);
  assert.match(css, /\.kit-profile-avatar-trigger:focus-visible \{[^}]*outline:2px solid var\(--paper\)/);
  assert.match(css, /\.kit-profile-avatar-controls \{[^}]*position:absolute; left:0; right:0; bottom:0; z-index:3[^}]*background:linear-gradient\([^}]*opacity:0; transform:translateY\(4px\); pointer-events:none/);
  assert.match(css, /\.kit-profile-avatar-actions button \{[^}]*min-height:28px[^}]*font-size:11px[^}]*pointer-events:none/);
  assert.match(css, /\.kit-profile-avatar-actions button:focus-visible \{[^}]*outline:2px solid var\(--paper\)/);
  assert.match(css, /@media \(hover:hover\) \{\s*\.kit-avatar-box:hover \.kit-profile-avatar-controls \{[^}]*opacity:1; transform:translateY\(0\)/);
  assert.match(css, /@media \(hover:hover\) \{[\s\S]*?\.kit-avatar-box:hover \.kit-profile-avatar-actions button \{ pointer-events:auto; \}/);
  assert.match(css, /\.kit-avatar-box:focus-within \.kit-profile-avatar-controls,\s*\.kit-avatar-box\.is-open \.kit-profile-avatar-controls \{[^}]*opacity:1; transform:translateY\(0\)/);
  assert.match(css, /\.kit-avatar-box:focus-within \.kit-profile-avatar-actions button,\s*\.kit-avatar-box\.is-open \.kit-profile-avatar-actions button \{ pointer-events:auto; \}/);
  assert.match(css, /\.kit-profile-header \{ grid-template-columns:148px minmax\(0,1fr\); gap:16px; \}/);
  assert.match(css, /\.kit-avatar-box \{ width:148px; height:148px; \}/);
  assert.match(css, /\.kit-avatar \{ width:148px; height:148px; font-size:44px; \}/);
});

test("avatar trigger toggles is-open on click, keeps keyboard focus and controls include change/delete actions", async t => {
  t.mock.method(globalThis.URL, "createObjectURL", () => "blob:avatar");
  const page = loadProfilePage({ avatar: true });
  page.render();
  page.flushEffects();
  await flush();
  let tree = page.render();

  const box = find(tree, element => typeof element.props.className === "string" && element.props.className.startsWith("kit-avatar-box"));
  assert.ok(box, "avatar box should render after loading");
  assert.equal(box.props.className, "kit-avatar-box");

  const trigger = find(box, element => element.type === "button" && element.props["aria-label"] === "Действия с аватаркой");
  assert.ok(trigger, "avatar trigger must be inside the avatar box");
  assert.equal(trigger.props["aria-expanded"], false);
  assert.equal(trigger.props["aria-controls"], "profile-avatar-controls");

  const controls = find(box, element => element.props.id === "profile-avatar-controls");
  assert.ok(controls, "controls must be inside the avatar box");
  const change = find(box, element => element.type === "button" && element.props.className === "kit-profile-avatar-change");
  const remove = find(box, element => element.type === "button" && element.props.className === "kit-profile-avatar-delete");
  assert.ok(change && remove, "change and delete buttons must be inside the avatar box");
  assert.equal(change.props.children, "Изменить");
  assert.equal(remove.props.children, "Удалить");
  assert.equal(change.props.disabled, false);
  assert.equal(remove.props.disabled, false);
  assert.ok(find(box, element => element.type === "img" && element.props.alt === "Аватар ada"));

  let blurred = 0;
  trigger.props.onClick({ detail: 1, currentTarget: { blur() { blurred += 1; } } });
  tree = page.render();
  let updatedBox = find(tree, element => typeof element.props.className === "string" && element.props.className.startsWith("kit-avatar-box"));
  let updatedTrigger = find(updatedBox, element => element.type === "button" && element.props["aria-label"] === "Действия с аватаркой");
  assert.equal(updatedBox.props.className, "kit-avatar-box is-open");
  assert.equal(updatedTrigger.props["aria-expanded"], true);
  assert.equal(blurred, 0);

  updatedTrigger.props.onClick({ detail: 1, currentTarget: { blur() { blurred += 1; } } });
  tree = page.render();
  updatedBox = find(tree, element => typeof element.props.className === "string" && element.props.className.startsWith("kit-avatar-box"));
  updatedTrigger = find(updatedBox, element => element.type === "button" && element.props["aria-label"] === "Действия с аватаркой");
  assert.equal(updatedBox.props.className, "kit-avatar-box");
  assert.equal(updatedTrigger.props["aria-expanded"], false);
  assert.equal(blurred, 1, "pointer close should drop focus so focus-within does not keep controls open");

  updatedTrigger.props.onClick({ detail: 0, currentTarget: { blur() { blurred += 1; } } });
  tree = page.render();
  updatedBox = find(tree, element => typeof element.props.className === "string" && element.props.className.startsWith("kit-avatar-box"));
  assert.equal(updatedBox.props.className, "kit-avatar-box is-open");
  assert.equal(blurred, 1, "keyboard activation should keep focus");
});
