const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const load = require("./load-ts.cjs");

test("ContinueLearningTile links to the next lesson with play icon, compact title and caption", () => {
  const { ContinueLearningTile } = load(path.join(__dirname, "../components/ContinueLearning.tsx"));
  const nextLesson = {
    course: { id: 2, name: "Java-разработчик" },
    module: { name: "Коллекции" },
    lesson: { id: 301, name: "HashMap: поиск по ключу", description: "", solvedTasks: 0, totalTasks: 1, progressPercent: 0 },
    taskId: 401
  };
  const html = renderToStaticMarkup(React.createElement(ContinueLearningTile, { nextLesson }));
  assert.ok(html.startsWith("<a "));
  assert.ok(html.includes('href="/lessons/301?task=401"'));
  assert.ok(html.includes('class="kit-profile-tile kit-profile-tile-link"'));
  assert.ok(html.includes("utility-icons/play.svg"));
  assert.ok(html.includes('class="kit-profile-tile-continue-title">HashMap: поиск по ключу<'));
  assert.ok(html.includes('class="kit-profile-tile-caption">Продолжить<'));
  assert.ok(html.includes('aria-label="Продолжить обучение: Java-разработчик — HashMap: поиск по ключу"'));

  const noTaskHtml = renderToStaticMarkup(React.createElement(ContinueLearningTile, { nextLesson: { ...nextLesson, taskId: undefined } }));
  assert.ok(noTaskHtml.includes('href="/lessons/301"'));
});

test("profile tiles show continue, achievements, leaders, streak, contests and friends and the wide panels are gone", () => {
  const profile = readFileSync(path.join(__dirname, "../app/profile/page.tsx"), "utf8");
  const social = readFileSync(path.join(__dirname, "../components/ProfileSocial.tsx"), "utf8");
  const friendsPage = readFileSync(path.join(__dirname, "../app/friends/page.tsx"), "utf8");
  const css = readFileSync(path.join(__dirname, "../app/globals.css"), "utf8");

  assert.ok(!social.includes("FriendsPanel"), "personal profile must not render the wide FriendsPanel");
  assert.ok(social.includes("ActivityCalendar"));
  assert.ok(!social.includes("Моя страница"), "ProfileSocial must not duplicate the profile link");
  assert.ok(!social.includes("profileHref"), "ProfileSocial must not keep an unused profile link helper");
  assert.ok(social.includes("Закрытый профиль"));
  assert.ok(!profile.includes("FriendsPanel"));
  assert.ok(!profile.includes("ContinueLearningCard"), "wide continue strip must be removed from profile");
  assert.ok(profile.includes('import { ContinueLearningTile } from "@/components/ContinueLearning";'));
  assert.ok(profile.includes('import { AchievementsTile } from "@/components/AchievementsGrid";'));
  assert.ok(profile.includes('import { LeaderboardTile } from "@/components/Leaderboard";'));
  assert.ok(profile.includes('import { StreakTile } from "@/components/StreakTile";'));
  assert.ok(!profile.includes('import { Leaderboard } from "@/components/Leaderboard";'), "full leaderboard section import must be removed");
  assert.ok(!profile.includes("<Leaderboard "), "full leaderboard section must be removed from profile");
  assert.ok(!profile.includes("import { Achievements }"), "full achievements section must be removed from profile");
  assert.ok(!profile.includes("<Achievements "), "full achievements section must be removed from profile");
  assert.ok(profile.includes('id="profile-courses"'));
  assert.ok(!profile.includes("overallProgress"));
  assert.ok(!/const\s+totalTasks\b/.test(profile));
  assert.ok(!/const\s+solvedTasks\b/.test(profile));

  const tiles = profile.match(/<section aria-label="Сводка профиля" className="kit-profile-tiles">([\s\S]*?)<\/section>/);
  assert.ok(tiles, "profile tiles section should exist");
  const section = tiles[1];
  assert.ok(section.includes("{nextLesson && <ContinueLearningTile nextLesson={nextLesson} />}"));
  assert.ok(section.includes("<AchievementsTile key={`achievements:${user.id}`} />"));
  assert.ok(section.includes("<LeaderboardTile key={`leaderboard:${user.id}`} />"));
  assert.ok(section.includes("<StreakTile key={`streak:${user.id}`} username={user.username} />"));
  assert.ok(section.includes('href="/contests"'));
  assert.ok(section.includes("Контесты"));
  assert.ok(section.includes("<FriendsTile key={`friends:${user.id}`} userId={user.id} />"));
  assert.ok(section.indexOf("ContinueLearningTile") < section.indexOf("AchievementsTile"));
  assert.ok(section.indexOf("AchievementsTile") < section.indexOf("LeaderboardTile"));
  assert.ok(section.indexOf("LeaderboardTile") < section.indexOf("StreakTile"));
  assert.ok(section.indexOf("StreakTile") < section.indexOf("Контесты"));
  assert.ok(section.indexOf("Контесты") < section.indexOf("<FriendsTile"));
  assert.equal((section.match(/<ContinueLearningTile|<AchievementsTile|<LeaderboardTile|<StreakTile|<Link |<FriendsTile/g) ?? []).length, 6, "profile must render six tiles");
  assert.doesNotMatch(section, />\s*(Курсы|Решено|Прогресс)\s*</, "old statistic tiles must be removed");

  assert.ok(friendsPage.includes('"use client"'));
  assert.ok(friendsPage.includes('href="/profile"'));
  assert.ok(friendsPage.includes("← В профиль"));
  assert.ok(friendsPage.includes("<h1>Друзья</h1>"));
  assert.ok(friendsPage.includes('router.replace("/login?redirectTo=%2Ffriends")'));
  assert.ok(friendsPage.includes("<FriendsPanel key={user.id} userId={user.id} />"));
  assert.ok(friendsPage.includes('className="kit-shell"'));

  assert.match(css, /\.kit-profile-tiles \{[^}]*grid-template-columns:repeat\(auto-fit,minmax\(140px,1fr\)\)[^}]*gap:16px[^}]*margin:32px 0/);
  assert.match(css, /\.kit-profile-tile \{[^}]*aspect-ratio:1\/1/);
  assert.match(css, /\.kit-profile-tile:focus-visible \{[^}]*outline:/);
  assert.match(css, /\.kit-profile-tile-continue-title \{[^}]*-webkit-line-clamp:2[^}]*overflow-wrap:anywhere/);
  assert.match(css, /\.kit-profile-tile-button \{[^}]*appearance:none[^}]*cursor:pointer/);
  assert.match(css, /\.kit-profile-tile-meta \{[^}]*overflow-wrap:anywhere/);
  assert.match(css, /@media \(max-width:1023px\) \{ \.kit-profile-tiles \{ grid-template-columns:repeat\(3,minmax\(0,1fr\)\); \} \}/);
  assert.match(css, /@media \(max-width:767px\) \{[\s\S]*?\.kit-profile-tiles \{ grid-template-columns:repeat\(2,minmax\(0,1fr\)\); gap:16px; max-width:420px; \}/);
  assert.match(css, /\.kit-continue \{/, "shared home continue styles must stay");
});

test("continueTaskPosition prefers the saved task, then the first unfinished task, then the lesson start", () => {
  const { continueTaskPosition, continueTaskLabel } = load(path.join(__dirname, "../components/ContinueLearning.tsx"));
  const tasks = [{ id: 401 }, { id: 402 }, { id: 403 }];

  assert.deepEqual(continueTaskPosition(tasks, [401], 402), { number: 2, total: 3 });
  assert.deepEqual(continueTaskPosition(tasks, [401, 402], 402), { number: 2, total: 3 });
  assert.deepEqual(continueTaskPosition(tasks, [401, 402], 999), { number: 3, total: 3 });
  assert.deepEqual(continueTaskPosition(tasks, [401, 402], undefined), { number: 3, total: 3 });
  assert.deepEqual(continueTaskPosition(tasks, [401, 402, 403], undefined), { number: 1, total: 3 });
  assert.deepEqual(continueTaskPosition(tasks, null, null), { number: 1, total: 3 });
  assert.equal(continueTaskPosition([], [401], 402), null);

  assert.equal(continueTaskLabel({ number: 2, total: 3 }), "Задача 2 из 3");
  assert.equal(continueTaskLabel({ number: 2, total: 0 }), "Задача 2");
  assert.equal(continueTaskLabel(null), "");
});

function loadContinueTile(api) {
  const file = path.join(__dirname, "../components/ContinueLearning.tsx");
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
    },
    useLayoutEffect(effect, deps) {
      return hooks.useEffect(effect, deps);
    }
  };
  const Link = ({ href, children, ...props }) => React.createElement("a", { href, ...props }, children);
  const compiled = new Module(file, module);
  compiled.paths = Module._nodeModulePaths(path.dirname(file));
  const nativeRequire = compiled.require.bind(compiled);
  compiled.require = name => {
    if (name === "react") return hooks;
    if (name === "next/link") return { __esModule: true, default: Link };
    if (name === "@/components/DesignKit") return load(path.join(__dirname, "../components/DesignKit.tsx"));
    if (name === "@/components/LearningOverviewProvider") {
      return { useLearningOverview: () => [], useLearningOverviewLoaded: () => true };
    }
    if (name === "@/components/ui") return { ButtonLink: () => null, Progress: () => null };
    if (name === "@/services/learningProgress") return load(path.join(__dirname, "../services/learningProgress.ts"));
    if (name === "@/services/api") return api;
    return nativeRequire(name);
  };
  compiled._compile(ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText, file);
  const render = nextLesson => {
    cursor = 0;
    return compiled.exports.ContinueLearningTile({ nextLesson });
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

const flush = async () => {
  for (let i = 0; i < 6; i += 1) await new Promise(resolve => setImmediate(resolve));
};

test("ContinueLearningTile loads the task number, aborts stale requests and hides it on errors", async () => {
  const requests = [];
  const api = {
    getLessonForUser(id, signal) {
      return new Promise((resolve, reject) => requests.push({ id, signal, resolve, reject }));
    }
  };
  const tile = loadContinueTile(api);
  const nextLesson = {
    course: { id: 2, name: "Java-разработчик" },
    module: { name: "Коллекции" },
    lesson: { id: 301, name: "HashMap: поиск по ключу", description: "", solvedTasks: 0, totalTasks: 3, progressPercent: 0 },
    taskId: 403
  };

  const loadingTree = tile.render(nextLesson);
  tile.flushEffects();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].id, 301);
  assert.ok(requests[0].signal instanceof AbortSignal);
  const loadingHtml = renderToStaticMarkup(loadingTree);
  assert.ok(loadingHtml.includes('class="kit-profile-tile kit-profile-tile-link"'));
  assert.ok(loadingHtml.includes('class="kit-profile-tile-continue-title">HashMap: поиск по ключу<'));
  assert.ok(loadingHtml.includes('class="kit-profile-tile-caption">Продолжить<'));
  assert.ok(!loadingHtml.includes("kit-profile-tile-meta"), "loading must render the tile without a task line");

  requests[0].resolve({ tasks: [{ id: 401 }, { id: 402 }, { id: 403 }], acceptedTaskIds: [401] });
  await flush();
  const loadedHtml = renderToStaticMarkup(tile.render(nextLesson));
  assert.ok(loadedHtml.includes('class="kit-profile-tile-meta">Задача 3 из 3<'));
  assert.ok(loadedHtml.includes('href="/lessons/301?task=403"'));

  const reloadedLesson = { ...nextLesson, lesson: { ...nextLesson.lesson, id: 302 }, taskId: undefined };
  tile.cleanupEffects();
  assert.equal(requests[0].signal.aborted, true);
  tile.render(reloadedLesson);
  tile.flushEffects();
  assert.equal(requests.length, 2);
  assert.equal(requests[1].id, 302);
  assert.notEqual(requests[1].signal, requests[0].signal);

  requests[1].reject(new Error("403"));
  await flush();
  const errorHtml = renderToStaticMarkup(tile.render(reloadedLesson));
  assert.ok(errorHtml.includes("HashMap: поиск по ключу"));
  assert.ok(errorHtml.includes('class="kit-profile-tile-caption">Продолжить<'));
  assert.ok(!errorHtml.includes("kit-profile-tile-meta"), "errors must leave the tile without a task line");

  tile.cleanupEffects();
  assert.equal(requests[1].signal.aborted, true);
});
