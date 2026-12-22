const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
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

test("profile tiles only show continue, contests and friends and the wide panels are gone", () => {
  const profile = readFileSync(path.join(__dirname, "../app/profile/page.tsx"), "utf8");
  const social = readFileSync(path.join(__dirname, "../components/ProfileSocial.tsx"), "utf8");
  const friendsPage = readFileSync(path.join(__dirname, "../app/friends/page.tsx"), "utf8");
  const css = readFileSync(path.join(__dirname, "../app/globals.css"), "utf8");

  assert.ok(!social.includes("FriendsPanel"), "personal profile must not render the wide FriendsPanel");
  assert.ok(social.includes("ActivityCalendar"));
  assert.ok(!profile.includes("FriendsPanel"));
  assert.ok(!profile.includes("ContinueLearningCard"), "wide continue strip must be removed from profile");
  assert.ok(profile.includes('import { ContinueLearningTile } from "@/components/ContinueLearning";'));
  assert.ok(profile.includes('id="profile-courses"'));
  assert.ok(!profile.includes("overallProgress"));
  assert.ok(!/const\s+totalTasks\b/.test(profile));
  assert.ok(!/const\s+solvedTasks\b/.test(profile));

  const tiles = profile.match(/<section aria-label="Сводка профиля" className="kit-profile-tiles">([\s\S]*?)<\/section>/);
  assert.ok(tiles, "profile tiles section should exist");
  const section = tiles[1];
  assert.ok(section.includes("{nextLesson && <ContinueLearningTile nextLesson={nextLesson} />}"));
  assert.ok(section.includes('href="/contests"'));
  assert.ok(section.includes("Контесты"));
  assert.ok(section.includes("<FriendsTile key={`friends:${user.id}`} userId={user.id} />"));
  assert.ok(section.indexOf("ContinueLearningTile") < section.indexOf("Контесты"));
  assert.ok(section.indexOf("Контесты") < section.indexOf("<FriendsTile"));
  assert.doesNotMatch(section, />\s*(Курсы|Решено|Прогресс)\s*</, "old statistic tiles must be removed");

  assert.ok(friendsPage.includes('"use client"'));
  assert.ok(friendsPage.includes('href="/profile"'));
  assert.ok(friendsPage.includes("← В профиль"));
  assert.ok(friendsPage.includes("<h1>Друзья</h1>"));
  assert.ok(friendsPage.includes('router.replace("/login?redirectTo=%2Ffriends")'));
  assert.ok(friendsPage.includes("<FriendsPanel key={user.id} userId={user.id} />"));
  assert.ok(friendsPage.includes('className="kit-shell"'));

  assert.match(css, /\.kit-profile-tiles \{[^}]*grid-template-columns:repeat\(auto-fit,180px\)[^}]*gap:16px[^}]*margin:32px 0/);
  assert.match(css, /\.kit-profile-tile \{[^}]*aspect-ratio:1\/1/);
  assert.match(css, /\.kit-profile-tile:focus-visible \{[^}]*outline:/);
  assert.match(css, /\.kit-profile-tile-continue-title \{[^}]*-webkit-line-clamp:2[^}]*overflow-wrap:anywhere/);
  assert.match(css, /@media \(max-width:1023px\) \{ \.kit-profile-tiles \{ grid-template-columns:repeat\(auto-fit,160px\); \} \}/);
  assert.match(css, /@media \(max-width:767px\) \{[\s\S]*?\.kit-profile-tiles \{ grid-template-columns:repeat\(2,minmax\(0,1fr\)\); gap:16px; max-width:420px; \}/);
  assert.match(css, /\.kit-continue \{/, "shared home continue styles must stay");
});
