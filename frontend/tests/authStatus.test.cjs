const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const load = require("./load-ts.cjs");
const {
  ACCOUNT_MENU_ID,
  AuthStatusView,
  accountMenuItems
} = load(path.join(__dirname, "../components/AuthStatus.tsx"));

const authUser = (role = "ROLE_USER", username = "tester") => ({
  id: 1,
  username,
  email: "tester@example.invalid",
  role
});

const baseProps = {
  loading: false,
  loginHref: "/login?redirectTo=%2Fcourses%3Fpage%3D2",
  menuOpen: false,
  onToggleMenu() {},
  onCloseMenu() {},
  onLogout() {},
  user: null
};

function renderHtml(options = {}) {
  return renderToStaticMarkup(React.createElement(AuthStatusView, { ...baseProps, ...options }));
}

function collectElements(node, result = []) {
  if (!node || typeof node !== "object") {
    return result;
  }

  if (Array.isArray(node)) {
    node.forEach((child) => collectElements(child, result));
    return result;
  }

  if (node.props) {
    result.push(node);
    collectElements(node.props.children, result);
  }

  return result;
}

test("account menu exposes profile and logout to every user and content management only to admins", () => {
  assert.deepEqual(accountMenuItems(null), []);

  for (const role of ["ROLE_USER", "ROLE_ADMIN", "ROLE_UNKNOWN", undefined]) {
    const items = accountMenuItems(authUser(role));
    const keys = items.map((item) => item.key);
    assert.ok(keys.includes("profile"), String(role));
    assert.ok(keys.includes("logout"), String(role));
    assert.equal(keys.includes("admin"), role === "ROLE_ADMIN", String(role));
    assert.equal(keys.includes("admin-users"), role === "ROLE_ADMIN", String(role));
    assert.equal(items.find((item) => item.key === "profile").href, "/profile");
    if (role === "ROLE_ADMIN") {
      assert.equal(items.find((item) => item.key === "admin").href, "/admin/content");
      assert.equal(items.find((item) => item.key === "admin").label, "Управление контентом");
      assert.equal(items.find((item) => item.key === "admin-users").href, "/admin/users");
      assert.equal(items.find((item) => item.key === "admin-users").label, "Пользователи");
      const adminIndex = items.findIndex((item) => item.key === "admin");
      assert.equal(items[adminIndex + 1].key, "admin-users");
    }
  }
});

test("loading state keeps its status placeholder and guest keeps the login redirect", () => {
  const loadingHtml = renderHtml({ loading: true });
  assert.ok(loadingHtml.includes('role="status"'));
  assert.ok(loadingHtml.includes('aria-label="Проверяем сессию"'));
  assert.ok(!loadingHtml.includes("<button"));
  assert.ok(!loadingHtml.includes("<a "));

  const guestHtml = renderHtml({ user: null });
  assert.ok(guestHtml.includes('href="/login?redirectTo=%2Fcourses%3Fpage%3D2"'));
  assert.ok(guestHtml.includes("Войти"));
  assert.ok(!guestHtml.includes("<button"));
  assert.ok(!guestHtml.includes(ACCOUNT_MENU_ID));
});

test("username is a real button visible on mobile and starts with its menu collapsed", () => {
  const html = renderHtml({ user: authUser("ROLE_USER") });
  const trigger = html.match(/<button\b[^>]*>/)?.[0] ?? "";

  assert.match(trigger, /type="button"/);
  assert.match(trigger, /aria-expanded="false"/);
  assert.doesNotMatch(trigger, /aria-controls=/);
  assert.doesNotMatch(trigger, /aria-haspopup=/);
  assert.match(trigger, /min-h-11/);
  assert.match(trigger, /inline-flex/);
  assert.ok(!/\bhidden\b/.test(trigger), "trigger must stay visible on narrow screens");
  assert.ok(!html.includes("sm:inline-flex"));
  assert.ok(!html.includes('role="menu"'));
  assert.ok(!html.includes("Профиль"));
  assert.ok(!html.includes("Выйти"));
});

test("open menu renders profile and logout for a user, and adds admin content management only for an admin", () => {
  const userHtml = renderHtml({ user: authUser("ROLE_USER"), menuOpen: true });
  assert.ok(userHtml.includes('id="auth-account-menu"'));
  assert.ok(!userHtml.includes('role="menu"'));
  assert.ok(!userHtml.includes('role="menuitem"'));
  assert.ok(userHtml.includes('aria-expanded="true"'));
  assert.ok(userHtml.includes('aria-controls="auth-account-menu"'));
  assert.ok(!userHtml.includes("aria-haspopup"));
  assert.ok(!userHtml.includes("tabindex="));
  assert.ok(userHtml.includes('href="/profile"'));
  assert.ok(userHtml.includes("Профиль"));
  assert.ok(userHtml.includes("Выйти"));
  assert.ok(!userHtml.includes("Управление контентом"));
  assert.ok(!userHtml.includes("/admin/content"));
  assert.ok(!userHtml.includes("/admin/users"));
  assert.ok(!userHtml.includes(">Пользователи<"));

  const adminHtml = renderHtml({ user: authUser("ROLE_ADMIN"), menuOpen: true });
  assert.ok(adminHtml.includes('href="/profile"'));
  assert.ok(adminHtml.includes('href="/admin/content"'));
  assert.ok(adminHtml.includes('href="/admin/users"'));
  assert.ok(adminHtml.includes("Управление контентом"));
  assert.ok(adminHtml.includes("Пользователи"));
  assert.ok(adminHtml.includes("Выйти"));
  assert.match(adminHtml, /<button(?=[^>]*type="button")[^>]*>Выйти<\/button>/);
  assert.ok(!adminHtml.includes('role="menuitem"'));
});

test("menu stays inside narrow viewports and escapes the username", () => {
  const html = renderHtml({ user: authUser("ROLE_ADMIN", "<script>alert(1)</script>"), menuOpen: true });
  assert.ok(html.includes("@&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("max-w-44"));
  assert.ok(html.includes("max-w-[calc(100vw-2.5rem)]"));
  assert.ok((html.match(/min-h-11/g) ?? []).length >= 4);
});

test("menu controls are wired to toggle, navigation close and logout handlers", () => {
  let toggles = 0;
  let closes = 0;
  let logouts = 0;
  const tree = AuthStatusView({
    ...baseProps,
    user: authUser("ROLE_ADMIN"),
    menuOpen: true,
    onToggleMenu: () => { toggles += 1; },
    onCloseMenu: () => { closes += 1; },
    onLogout: () => { logouts += 1; }
  });
  const nodes = collectElements(tree);
  const trigger = nodes.find((node) => node.type === "button" && node.props["aria-expanded"] === true);
  const logout = nodes.find((node) => node.type === "button" && node.props.children === "Выйти");
  const profile = nodes.find((node) => node.props.href === "/profile");
  const admin = nodes.find((node) => node.props.href === "/admin/content");

  assert.ok(trigger);
  assert.ok(logout);
  assert.ok(profile);
  assert.ok(admin);

  trigger.props.onClick();
  profile.props.onClick();
  admin.props.onClick();
  logout.props.onClick();

  assert.equal(toggles, 1);
  assert.equal(closes, 2);
  assert.equal(logouts, 1);
});

test("trigger toggles the disclosure and its controlled container", () => {
  let menuOpen = false;
  const renderView = () => AuthStatusView({
    ...baseProps,
    user: authUser(),
    menuOpen,
    onToggleMenu: () => { menuOpen = !menuOpen; }
  });
  const nodes = () => collectElements(renderView());
  const trigger = () => nodes().find((node) => node.type === "button" && "aria-expanded" in node.props);

  assert.equal(trigger().props["aria-expanded"], false);
  assert.equal(trigger().props["aria-controls"], undefined);
  assert.ok(!nodes().some((node) => node.props.id === ACCOUNT_MENU_ID));

  trigger().props.onClick();
  assert.equal(trigger().props["aria-expanded"], true);
  assert.equal(trigger().props["aria-controls"], ACCOUNT_MENU_ID);
  assert.ok(nodes().some((node) => node.props.id === ACCOUNT_MENU_ID));

  trigger().props.onClick();
  assert.equal(trigger().props["aria-expanded"], false);
  assert.ok(!nodes().some((node) => node.props.id === ACCOUNT_MENU_ID));
});

test("menu dismisses on Escape, outside click and route change, returning focus to the trigger", () => {
  const source = readFileSync(path.join(__dirname, "../components/AuthStatus.tsx"), "utf8");
  assert.match(source, /event\.key !== "Escape"/);
  assert.match(source, /triggerRef\.current\?\.focus\(\)/);
  assert.match(source, /document\.addEventListener\("keydown", closeOnEscape\)/);
  assert.match(source, /document\.addEventListener\("pointerdown", closeOnOutsideClick\)/);
  assert.match(source, /document\.removeEventListener\("keydown", closeOnEscape\)/);
  assert.match(source, /document\.removeEventListener\("pointerdown", closeOnOutsideClick\)/);
  assert.match(source, /useEffect\(\(\) => \{\s*setMenuOpen\(false\);\s*\}, \[pathname\]\)/);
});
