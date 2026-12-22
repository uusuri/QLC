const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const load = require("./load-ts.cjs");

const adminUsers = load(path.join(__dirname, "../services/adminUsers.ts"));
const { AdminUsersSearchView, AdminUserDetailsView, AdminAchievementsView } = load(
  path.join(__dirname, "../components/admin/AdminUsers.tsx")
);
const api = load(path.join(__dirname, "../services/api.ts"));

const baseUser = {
  id: 7,
  username: "alice",
  email: "alice@example.com",
  role: "ROLE_USER",
  banned: false,
  banReason: null
};

const bannedUser = {
  ...baseUser,
  id: 8,
  username: "bob",
  email: "bob@example.com",
  role: "ROLE_ADMIN",
  banned: true,
  banReason: "спам"
};

function makeItems(count = 30) {
  return Array.from({ length: count }, (_, index) => {
    const n = String(index + 1).padStart(2, "0");
    return {
      code: `ACH-${n}`,
      title: `Достижение ${n}`,
      description: `Описание достижения ${n}.`,
      category: index % 2 === 0 ? "Прогресс" : "Задачи",
      icon: `Achievement-${n}`,
      earned: index < 15,
      override: index === 0 ? "granted" : index === 1 ? "revoked" : null
    };
  });
}

function makeAchievementsPayload() {
  return { userId: baseUser.id, username: baseUser.username, items: makeItems(30) };
}

test("parseAdminUserSearch accepts valid users and ignores unknown fields", () => {
  assert.deepEqual(
    adminUsers.parseAdminUserSearch([baseUser, bannedUser]),
    [baseUser, bannedUser]
  );
  const withExtra = { ...baseUser, extra: "ignored" };
  assert.deepEqual(adminUsers.parseAdminUserSearch([withExtra]), [baseUser]);
  assert.deepEqual(adminUsers.parseAdminUserSearch([]), []);
});

test("parseAdminUserSearch rejects malformed lists and fields", () => {
  const invalid = [
    null,
    undefined,
    {},
    "users",
    [null],
    [{}],
    [{ ...baseUser, id: 0 }],
    [{ ...baseUser, id: -1 }],
    [{ ...baseUser, id: 1.5 }],
    [{ ...baseUser, id: "7" }],
    [{ ...baseUser, username: "" }],
    [{ ...baseUser, username: "   " }],
    [{ ...baseUser, username: null }],
    [{ ...baseUser, email: "" }],
    [{ ...baseUser, email: 42 }],
    [{ ...baseUser, role: "" }],
    [{ ...baseUser, role: "  " }],
    [{ ...baseUser, banned: "false" }],
    [{ ...baseUser, banned: 1 }],
    [{ ...baseUser, banReason: 123 }],
    [{ ...baseUser, banReason: "" }],
    [{ ...baseUser, banReason: "   " }],
    [{ ...baseUser, banReason: undefined }]
  ];
  for (const value of invalid) {
    assert.throws(() => adminUsers.parseAdminUserSearch(value), /пользовател/i, JSON.stringify(value));
  }
});

test("parseAdminUserAchievements accepts override states and rejects malformed items", () => {
  const payload = makeAchievementsPayload();
  assert.deepEqual(adminUsers.parseAdminUserAchievements(payload), payload);
  const withExtra = {
    ...payload,
    extra: true,
    items: [{ ...payload.items[0], extra: "x" }, payload.items[1], payload.items[2]]
  };
  const parsed = adminUsers.parseAdminUserAchievements(withExtra);
  assert.equal(parsed.items.length, 3);
  assert.deepEqual(parsed.items[0], payload.items[0]);
  assert.equal(parsed.items[0].override, "granted");
  assert.equal(parsed.items[1].override, "revoked");
  assert.equal(parsed.items[2].override, null);

  const item = makeItems(1)[0];
  const invalid = [
    null,
    undefined,
    [],
    "achievements",
    {},
    { ...payload, userId: 0 },
    { ...payload, userId: -2 },
    { ...payload, userId: 1.5 },
    { ...payload, userId: "7" },
    { ...payload, username: "" },
    { ...payload, username: "  " },
    { ...payload, items: {} },
    { ...payload, items: "no" },
    { ...payload, items: [null] },
    { ...payload, items: [{ ...item, code: "" }] },
    { ...payload, items: [{ ...item, title: "  " }] },
    { ...payload, items: [{ ...item, description: "" }] },
    { ...payload, items: [{ ...item, category: "" }] },
    { ...payload, items: [{ ...item, icon: "Achievement-1" }] },
    { ...payload, items: [{ ...item, icon: "Achievement-01.svg" }] },
    { ...payload, items: [{ ...item, icon: "../Achievement-01" }] },
    { ...payload, items: [{ ...item, earned: "yes" }] },
    { ...payload, items: [{ ...item, override: "none" }] },
    { ...payload, items: [{ ...item, override: false }] },
    { ...payload, items: [{ ...item, override: undefined }] },
    { ...payload, items: [(() => { const copy = { ...item }; delete copy.override; return copy; })()] }
  ];
  for (const value of invalid) {
    assert.throws(() => adminUsers.parseAdminUserAchievements(value), /достижения/i, JSON.stringify(value));
  }
});

test("parseAdminBanResult validates ban payloads and labels helpers are stable", () => {
  assert.deepEqual(adminUsers.parseAdminBanResult(bannedUser), bannedUser);
  assert.deepEqual(adminUsers.parseAdminBanResult({ ...baseUser, extra: "x" }), baseUser);
  for (const value of [null, [], {}, { ...bannedUser, id: 0 }, { ...bannedUser, banned: "yes" }, { ...bannedUser, banReason: 1 }]) {
    assert.throws(() => adminUsers.parseAdminBanResult(value), /блокировк/i, JSON.stringify(value));
  }

  assert.equal(adminUsers.adminAchievementEarnedLabel(true), "Получено");
  assert.equal(adminUsers.adminAchievementEarnedLabel(false), "Закрыто");
  assert.equal(adminUsers.adminAchievementOverrideLabel("granted"), "Выдано вручную");
  assert.equal(adminUsers.adminAchievementOverrideLabel("revoked"), "Забрано вручную");
  assert.equal(adminUsers.adminAchievementOverrideLabel(null), null);
  assert.equal(adminUsers.adminAchievementStatusLabel({ earned: true, override: null }), "Получено");
  assert.equal(adminUsers.adminAchievementStatusLabel({ earned: false, override: null }), "Закрыто");
  assert.equal(adminUsers.adminAchievementStatusLabel({ earned: false, override: "granted" }), "Выдано вручную");
  assert.equal(adminUsers.adminAchievementStatusLabel({ earned: true, override: "revoked" }), "Забрано вручную");
  assert.equal(adminUsers.adminUserRoleLabel("ROLE_ADMIN"), "Администратор");
  assert.equal(adminUsers.adminUserRoleLabel("ROLE_USER"), "Студент");
  assert.equal(adminUsers.adminUserRoleLabel("STUDENT"), "Студент");
  assert.equal(adminUsers.adminUserRoleLabel("ROLE_TUTOR"), "Преподаватель");
  assert.equal(adminUsers.adminUserRoleLabel("ROLE_CUSTOM"), "ROLE_CUSTOM");
  assert.equal(adminUsers.adminBanStatusLabel(true), "Забанен");
  assert.equal(adminUsers.adminBanStatusLabel(false), "Активен");
  assert.equal(adminUsers.normalizeAdminBanReason("  спам  "), "спам");
  assert.equal(adminUsers.normalizeAdminBanReason("   "), null);
  assert.equal(adminUsers.adminBanSuccessMessage("alice", true), "Пользователь @alice забанен.");
  assert.equal(adminUsers.adminBanSuccessMessage("alice", false), "Пользователь @alice разбанен.");
  assert.match(adminUsers.adminAchievementSuccessMessage("Первый шаг", true), /выдано/i);
  assert.match(adminUsers.adminAchievementSuccessMessage("Первый шаг", false), /забрано/i);
  assert.match(adminUsers.adminAchievementSuccessMessage("Первый шаг", null), /сброшена/i);
  assert.equal(adminUsers.adminActionErrorMessage(new Error("backend fail"), "fallback"), "backend fail");
  assert.equal(adminUsers.adminActionErrorMessage("bad", "fallback"), "fallback");
  assert.equal(adminUsers.adminActionErrorMessage(new Error("  "), "fallback"), "fallback");
});

test("admin user API helpers use auth, no-store, encoded paths, PUT bodies and abort signals", async t => {
  const previousWindow = globalThis.window;
  globalThis.window = { localStorage: { getItem: key => key === "qlc:auth-token" ? "secret-token" : null } };
  try {
    const searchPayload = [baseUser, bannedUser];
    const achievementsPayload = makeAchievementsPayload();
    const banPayload = bannedUser;
    const responses = [
      searchPayload,
      achievementsPayload,
      achievementsPayload,
      achievementsPayload,
      banPayload,
      { ...baseUser, banned: false, banReason: null }
    ];
    const calls = [];
    const controller = new AbortController();
    const mock = t.mock.method(globalThis, "fetch", async (url, options) => {
      calls.push({ url: String(url), options });
      return new Response(JSON.stringify(responses[calls.length - 1]), { status: 200 });
    });

    const search = await api.searchAdminUsers("  al ice  ", controller.signal);
    assert.deepEqual(search, searchPayload);
    assert.ok(calls[0].url.endsWith("/api/admin/users/search?q=al%20ice"));
    assert.equal(calls[0].options.method, undefined);
    assert.equal(calls[0].options.cache, "no-store");
    assert.equal(calls[0].options.signal, controller.signal);
    assert.equal(calls[0].options.headers.get("Authorization"), "Bearer secret-token");

    const achievements = await api.getAdminUserAchievements(7, controller.signal);
    assert.deepEqual(achievements, achievementsPayload);
    assert.ok(calls[1].url.endsWith("/api/admin/users/7/achievements"));
    assert.equal(calls[1].options.method, undefined);
    assert.equal(calls[1].options.cache, "no-store");
    assert.equal(calls[1].options.signal, controller.signal);
    assert.equal(calls[1].options.headers.get("Authorization"), "Bearer secret-token");

    const granted = await api.setAdminUserAchievement(7, "ACH/01", true);
    assert.deepEqual(granted, achievementsPayload);
    assert.ok(calls[2].url.endsWith("/api/admin/users/7/achievements/ACH%2F01"));
    assert.equal(calls[2].options.method, "PUT");
    assert.equal(calls[2].options.body, JSON.stringify({ granted: true }));
    assert.equal(calls[2].options.cache, "no-store");
    assert.equal(calls[2].options.headers.get("Authorization"), "Bearer secret-token");

    await api.setAdminUserAchievement(7, "ACH-02", null);
    assert.equal(calls[3].options.method, "PUT");
    assert.equal(calls[3].options.body, JSON.stringify({ granted: null }));

    const banned = await api.setAdminUserBanned(8, true, "  спам  ");
    assert.deepEqual(banned, banPayload);
    assert.ok(calls[4].url.endsWith("/api/admin/users/8/ban"));
    assert.equal(calls[4].options.method, "PUT");
    assert.equal(calls[4].options.body, JSON.stringify({ banned: true, reason: "спам" }));
    assert.equal(calls[4].options.cache, "no-store");
    assert.equal(calls[4].options.headers.get("Authorization"), "Bearer secret-token");

    await api.setAdminUserBanned(8, false);
    assert.equal(calls[5].options.method, "PUT");
    assert.equal(calls[5].options.body, JSON.stringify({ banned: false }));

    mock.mock.restore();

    const bad = t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ users: [] }), { status: 200 }));
    await assert.rejects(api.searchAdminUsers("alice"), /пользовател/i);
    assert.equal(bad.mock.callCount(), 1);
    bad.mock.restore();

    const badBan = t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ id: 7 }), { status: 200 }));
    await assert.rejects(api.setAdminUserBanned(7, false), /блокировк/i);
    assert.equal(badBan.mock.callCount(), 1);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test("AdminUsersSearchView renders search form, results, selected user, empty and error states", () => {
  const baseProps = {
    query: "al",
    onQueryChange() {},
    onSubmit() {},
    onRetry() {},
    searching: false,
    error: "",
    results: null,
    selectedId: null,
    onSelect() {}
  };

  const resultsHtml = renderToStaticMarkup(React.createElement(AdminUsersSearchView, {
    ...baseProps,
    results: [baseUser, bannedUser],
    selectedId: baseUser.id
  }));
  assert.match(resultsHtml, /<section[^>]*aria-labelledby="admin-users-search-title"/);
  assert.ok(resultsHtml.includes('role="search"'));
  assert.ok(resultsHtml.includes('for="admin-user-search"'));
  assert.ok(resultsHtml.includes('id="admin-user-search"'));
  assert.ok(resultsHtml.includes('type="search"'));
  assert.ok(resultsHtml.includes('aria-describedby="admin-user-search-hint"'));
  assert.equal((resultsHtml.match(/Минимум/g) || []).length, 1);
  assert.ok(resultsHtml.includes('минимум') === false);
  assert.ok(resultsHtml.includes("@alice"));
  assert.ok(resultsHtml.includes("alice@example.com"));
  assert.ok(resultsHtml.includes("Студент"));
  assert.ok(resultsHtml.includes("@bob"));
  assert.ok(resultsHtml.includes("Администратор"));
  assert.ok(resultsHtml.includes("Забанен"));
  assert.equal((resultsHtml.match(/aria-pressed="true"/g) || []).length, 1);
  assert.equal((resultsHtml.match(/aria-pressed="false"/g) || []).length, 1);
  assert.ok(resultsHtml.includes(">Найти</button>"));

  const emptyHtml = renderToStaticMarkup(React.createElement(AdminUsersSearchView, {
    ...baseProps,
    results: []
  }));
  assert.ok(emptyHtml.includes("Пользователи не найдены."));

  const errorHtml = renderToStaticMarkup(React.createElement(AdminUsersSearchView, {
    ...baseProps,
    error: "Поиск сломался",
    results: null
  }));
  assert.ok(errorHtml.includes('role="alert"'));
  assert.ok(errorHtml.includes("Поиск сломался"));
  assert.ok(errorHtml.includes("Повторить поиск"));

  const searchingHtml = renderToStaticMarkup(React.createElement(AdminUsersSearchView, {
    ...baseProps,
    searching: true,
    query: "alice"
  }));
  assert.ok(searchingHtml.includes('role="status"'));
  assert.ok(searchingHtml.includes("Ищем пользователей…"));
  assert.ok(searchingHtml.includes(">Ищем…</button>"));

  const shortHtml = renderToStaticMarkup(React.createElement(AdminUsersSearchView, {
    ...baseProps,
    query: "a"
  }));
  assert.match(shortHtml, /<button[^>]*disabled=""[^>]*type="submit"/);
});

test("AdminUserDetailsView renders user facts, ban confirmation, banned reason and self protection", () => {
  const baseProps = {
    user: baseUser,
    isSelf: false,
    busy: false,
    error: "",
    banReason: "",
    banConfirming: false,
    onBanReasonChange() {},
    onRequestBan() {},
    onConfirmBan() {},
    onCancelBan() {},
    onUnban() {}
  };

  const activeHtml = renderToStaticMarkup(React.createElement(AdminUserDetailsView, baseProps));
  assert.match(activeHtml, /<section[^>]*aria-labelledby="admin-user-details-title"/);
  assert.ok(activeHtml.includes(">@alice</h2>"));
  assert.ok(!activeHtml.includes("alice@example.com"));
  assert.ok(!activeHtml.includes("Студент"));
  assert.ok(activeHtml.includes("<dt>ID</dt><dd>7</dd>"));
  assert.ok(activeHtml.includes("Активен"));
  assert.ok(activeHtml.includes('for="admin-user-ban-reason"'));
  assert.ok(activeHtml.includes('id="admin-user-ban-reason"'));
  assert.ok(activeHtml.includes("Причина бана (необязательно)"));
  assert.ok(activeHtml.includes(">Забанить</button>"));
  assert.ok(!activeHtml.includes("Подтвердить"));
  assert.ok(!activeHtml.includes("Разбанить"));

  const confirmHtml = renderToStaticMarkup(React.createElement(AdminUserDetailsView, {
    ...baseProps,
    banConfirming: true,
    banReason: "нарушение правил"
  }));
  assert.ok(confirmHtml.includes('aria-label="Подтверждение бана"'));
  assert.ok(confirmHtml.includes("Забанить @alice?"));
  assert.ok(!confirmHtml.includes("Пользователь потеряет доступ"));
  assert.ok(confirmHtml.includes(">Подтвердить</button>"));
  assert.ok(confirmHtml.includes(">Отмена</button>"));
  assert.match(confirmHtml, /<textarea[^>]*>нарушение правил<\/textarea>/);

  const bannedHtml = renderToStaticMarkup(React.createElement(AdminUserDetailsView, {
    ...baseProps,
    user: bannedUser
  }));
  assert.ok(bannedHtml.includes("Забанен"));
  assert.ok(bannedHtml.includes("Причина бана: спам"));
  assert.ok(bannedHtml.includes(">Разбанить</button>"));
  assert.ok(!bannedHtml.includes(">Забанить</button>"));

  const noReasonHtml = renderToStaticMarkup(React.createElement(AdminUserDetailsView, {
    ...baseProps,
    user: { ...bannedUser, banReason: null }
  }));
  assert.ok(noReasonHtml.includes("Причина бана: не указана"));

  const selfHtml = renderToStaticMarkup(React.createElement(AdminUserDetailsView, {
    ...baseProps,
    isSelf: true
  }));
  assert.ok(selfHtml.includes("Нельзя изменить бан собственного аккаунта."));
  assert.equal((selfHtml.match(/Нельзя изменить бан собственного аккаунта\./g) || []).length, 1);
  assert.match(selfHtml, /<button[^>]*disabled=""[^>]*>Забанить<\/button>/);

  const selfBannedHtml = renderToStaticMarkup(React.createElement(AdminUserDetailsView, {
    ...baseProps,
    user: bannedUser,
    isSelf: true
  }));
  assert.ok(selfBannedHtml.includes("Нельзя изменить бан собственного аккаунта."));
  assert.equal((selfBannedHtml.match(/Нельзя изменить бан собственного аккаунта\./g) || []).length, 1);
  assert.match(selfBannedHtml, /<button[^>]*disabled=""[^>]*>Разбанить<\/button>/);

  const busyHtml = renderToStaticMarkup(React.createElement(AdminUserDetailsView, {
    ...baseProps,
    user: bannedUser,
    busy: true
  }));
  assert.ok(busyHtml.includes("Разбаниваем…"));
  assert.match(busyHtml, /<button[^>]*disabled=""[^>]*>Разбаниваем…<\/button>/);

  const feedbackHtml = renderToStaticMarkup(React.createElement(AdminUserDetailsView, {
    ...baseProps,
    error: "Ошибка бана"
  }));
  assert.ok(feedbackHtml.includes('role="alert"'));
  assert.ok(feedbackHtml.includes("Ошибка бана"));
  assert.ok(!feedbackHtml.includes('role="status"'));
});

test("AdminAchievementsView renders 30 cards with icons, statuses, override badges and action buttons", () => {
  const payload = makeAchievementsPayload();
  payload.items[0] = {
    ...payload.items[0],
    title: "<script>alert(1)</script>",
    description: "a < b <img src=x onerror=alert(1)>"
  };
  const html = renderToStaticMarkup(React.createElement(AdminAchievementsView, {
    data: payload,
    loading: false,
    error: "",
    onRetry() {},
    busy: false,
    busyCode: null,
    actionError: "",
    actionSuccess: "",
    onSet() {}
  }));

  assert.match(html, /<section[^>]*aria-labelledby="admin-achievements-title"/);
  assert.match(html, /<section[^>]*aria-busy="false"/);
  assert.ok(html.includes("Достижения @alice"));
  assert.ok(html.includes("30 шт."));
  assert.equal((html.match(/class="kit-admin-achievement-card /g) || []).length, 30);
  assert.equal((html.match(/kit-admin-achievement-card is-earned/g) || []).length, 15);
  assert.equal((html.match(/kit-admin-achievement-card is-locked/g) || []).length, 15);
  assert.equal((html.match(/loading="lazy"/g) || []).length, 30);
  assert.equal((html.match(/width="48"/g) || []).length, 30);
  assert.equal((html.match(/height="48"/g) || []).length, 30);
  assert.equal((html.match(/alt=""/g) || []).length, 30);
  for (let index = 1; index <= 30; index += 1) {
    const icon = `Achievement-${String(index).padStart(2, "0")}`;
    assert.ok(html.includes(`src="/design/achievement-symbols/${icon}.svg"`), icon);
  }
  assert.ok(html.includes("Получено"));
  assert.ok(html.includes("Закрыто"));
  assert.ok(html.includes("Выдано вручную"));
  assert.ok(html.includes("Забрано вручную"));
  assert.equal((html.match(/>Выдать<\/button>/g) || []).length, 29);
  assert.equal((html.match(/>Забрать<\/button>/g) || []).length, 29);
  assert.equal((html.match(/>Сбросить<\/button>/g) || []).length, 2);
  assert.equal((html.match(/<button/g) || []).length, 60);
  assert.ok(html.includes('aria-label="Выдать достижение «Достижение 02»"'));
  assert.ok(!html.includes('aria-label="Забрать достижение «Достижение 02»"'));
  assert.ok(html.includes('aria-label="Сбросить ручную корректировку достижения «Достижение 02»"'));
  assert.ok(html.includes('aria-label="Забрать достижение «&lt;script&gt;alert(1)&lt;/script&gt;»"'));
  assert.ok(!html.includes('aria-label="Выдать достижение «&lt;script&gt;alert(1)&lt;/script&gt;»"'));
  assert.ok(html.includes('aria-label="Выдать достижение «Достижение 03»"'));
  assert.ok(html.includes('aria-label="Забрать достижение «Достижение 03»"'));
  assert.ok(!html.includes('aria-label="Сбросить ручную корректировку достижения «Достижение 03»"'));
  assert.ok(!html.includes("is-override-granted"));
  assert.ok(!html.includes("is-override-revoked"));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
  assert.ok(!html.includes("<script>alert(1)</script>"));
  assert.ok(!html.includes("<img src=x"));

  const busyHtml = renderToStaticMarkup(React.createElement(AdminAchievementsView, {
    data: payload,
    loading: false,
    error: "",
    onRetry() {},
    busy: true,
    busyCode: "ACH-02",
    actionError: "",
    actionSuccess: "",
    onSet() {}
  }));
  assert.match(busyHtml, /<section[^>]*aria-busy="true"/);
  assert.equal((busyHtml.match(/<button[^>]*disabled=""/g) || []).length, 60);
  assert.ok(busyHtml.includes('aria-busy="true"'));

  const loadingHtml = renderToStaticMarkup(React.createElement(AdminAchievementsView, {
    data: null,
    loading: true,
    error: "",
    onRetry() {},
    busy: false,
    busyCode: null,
    actionError: "",
    actionSuccess: "",
    onSet() {}
  }));
  assert.ok(loadingHtml.includes("Загружаем достижения…"));
  assert.ok(loadingHtml.includes('role="status"'));
  assert.ok(!loadingHtml.includes("kit-admin-achievement-card"));

  const errorHtml = renderToStaticMarkup(React.createElement(AdminAchievementsView, {
    data: null,
    loading: false,
    error: "Ошибка загрузки",
    onRetry() {},
    busy: false,
    busyCode: null,
    actionError: "",
    actionSuccess: "",
    onSet() {}
  }));
  assert.ok(errorHtml.includes('role="alert"'));
  assert.ok(errorHtml.includes("Ошибка загрузки"));
  assert.ok(errorHtml.includes("Повторить загрузку"));

  const feedbackHtml = renderToStaticMarkup(React.createElement(AdminAchievementsView, {
    data: payload,
    loading: false,
    error: "",
    onRetry() {},
    busy: false,
    busyCode: null,
    actionError: "Не удалось выдать",
    actionSuccess: "Достижение выдано",
    onSet() {}
  }));
  assert.ok(feedbackHtml.includes('role="alert"'));
  assert.ok(feedbackHtml.includes("Не удалось выдать"));
  assert.ok(feedbackHtml.includes('role="status"'));
  assert.ok(feedbackHtml.includes("Достижение выдано"));
});

test("admin users page and styles wire search, guards, abort, reset, responsive grid and navigation", () => {
  const page = readFileSync(path.join(__dirname, "../app/admin/users/page.tsx"), "utf8");
  const views = readFileSync(path.join(__dirname, "../components/admin/AdminUsers.tsx"), "utf8");
  const contentPage = readFileSync(path.join(__dirname, "../app/admin/content/page.tsx"), "utf8");
  const css = readFileSync(path.join(__dirname, "../app/globals.css"), "utf8");

  assert.ok(page.includes("AdminGuard"));
  assert.ok(page.includes("SEARCH_MIN_LENGTH = 2"));
  assert.ok(page.includes("SEARCH_DEBOUNCE_MS"));
  assert.ok(page.includes("searchAdminUsers"));
  assert.ok(page.includes("getAdminUserAchievements"));
  assert.ok(page.includes("setAdminUserAchievement"));
  assert.ok(page.includes("setAdminUserBanned"));
  assert.ok(page.includes("new AbortController"));
  assert.ok(page.includes("controller.abort()"));
  assert.ok(page.includes("searchController.current?.abort()"));
  assert.ok(page.includes("selectedIdRef"));
  assert.ok(page.includes("selectionVersion"));
  assert.ok(page.includes("achievementsBusyRef"));
  assert.ok(page.includes("normalizeAdminBanReason"));
  assert.ok(page.includes("isSelf"));
  assert.ok(page.includes("setBanConfirming"));
  assert.ok(views.includes("Повторить поиск"));
  assert.ok(views.includes("Повторить загрузку"));

  assert.ok(!contentPage.includes('href="/admin/users"'));
  assert.ok(!contentPage.includes("Пользователи ↗"));
  assert.ok(!page.includes('href="/admin/content"'));
  assert.ok(!page.includes("Управление контентом ↗"));

  assert.match(css, /\.kit-admin-users-layout \{[^}]*display:grid;[^}]*grid-template-columns:minmax\(0,360px\) minmax\(0,1fr\)/);
  assert.match(css, /\.kit-admin-users-panel, \.kit-admin-achievements \{[^}]*min-width:0;[^}]*border:1px solid var\(--line\)/);
  assert.match(css, /\.kit-admin-achievements-grid \{[^}]*grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
  assert.match(css, /@media \(max-width:1099px\) \{[\s\S]*?\.kit-admin-achievements-grid \{ grid-template-columns:repeat\(3,minmax\(0,1fr\)\); \}/);
  assert.match(css, /@media \(max-width:767px\) \{[\s\S]*?\.kit-admin-achievements-grid \{ grid-template-columns:repeat\(2,minmax\(0,1fr\)\); gap:8px; \}/);
  assert.match(css, /\.kit-admin-users-button:focus-visible,[^}]*outline:2px solid var\(--paper\)/);
  assert.match(css, /\.kit-admin-user-result:focus-visible/);
  assert.match(css, /overflow-wrap:anywhere/);
  assert.match(css, /\.kit-admin-users-results \{[^}]*overflow:auto;/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\) \{\s*\.kit-admin-users-layout/);
});
