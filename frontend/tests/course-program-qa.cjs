// Production-browser regression: 297 lesson fixtures; no real API/database writes.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.QLC_PLAYWRIGHT_MODULE || "playwright");
const base = process.env.QLC_QA_URL || "http://127.0.0.1:3100";
const out = process.env.QLC_QA_OUTPUT || path.join(require("node:os").tmpdir(), "qlc-course-program-qa");
const course = { id: 2, name: "Алгоритмы QA", description: "Курс из 297 уроков", price: 0, priceInStars: 0, multilingual: false };
const modules = Array.from({ length: 33 }, (_, m) => ({
  module: { id: m + 1, courseId: 2, name: `Модуль ${m + 1}`, description: "Описание раздела", level: Math.floor(m / 11) + 1, position: m + 1 },
  lessons: Array.from({ length: 9 }, (_, n) => {
    const id = m * 9 + n + 1;
    return { id, moduleId: m + 1, name: [42, 150, 285].includes(id) ? `Бинарный поиск ${id}` : `Урок ${id}`, description: id === 120 ? "Подсчёт рёбер" : `Тема ${id}`, published: true, position: n + 1, contentMd: `# Теория ${id}` };
  })
}));
const lessons = modules.flatMap(item => item.lessons);
const errors = [], report = [];
let learningReads = 0, inFlight = 0, maxInFlight = 0;
const makeTasks = id => Array.from({length: 5}, (_, i) => ({id: id * 10 + i + 1, taskType: "NUMERIC", difficulty: i % 3 + 1, statementMd: `# Задача ${id}.${i + 1}`, hints: []}));
async function fixture(context, emptyCourseResponses = 0) {
  await context.addInitScript(() => localStorage.setItem("qlc:auth-token", "qa-only"));
  await context.route("**/api/**", async route => {
    const url = new URL(route.request().url()).pathname;
    if (url === "/api/catalog/courses/2" && emptyCourseResponses > 0) {
      emptyCourseResponses--;
      return route.fulfill({ status: 200, contentType: "application/json", body: "" });
    }
    let body;
    if (url === "/api/auth/me") body = { id: 999, username: "qa", role: "ROLE_USER" };
    else if (url === "/api/courses/2/language") body = { selectedLanguage: "CPP23", availableLanguages: ["CPP23", "JAVA21"] };
    else if (/^\/api\/catalog\/courses\/[23]$/.test(url)) {
      await new Promise(resolve => setTimeout(resolve, 250));
      body = { course: url.endsWith("3") ? { ...course, id: 3, price: 1000 } : course, modules };
    } else if (url === "/api/courses/3/access") body = { access: false };
    else if (/^\/api\/lessons\/\d+\/learn$/.test(url)) {
      learningReads++; inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise(resolve => setTimeout(resolve, 100)); inFlight--;
      const lesson = lessons.find(item => item.id === Number(url.split("/")[3]));
      body = { course, module: modules.find(item => item.module.id === lesson.moduleId).module, lesson, tasks: makeTasks(lesson.id), hasAccess: true };
    } else if (/^\/api\/modules\/\d+\/lessons$/.test(url)) body = modules.find(item => item.module.id === Number(url.split("/")[3])).lessons;
    else if (/\/task-outline$/.test(url)) {
      await new Promise(resolve => setTimeout(resolve, 200));
      body = [{ id: 901, taskType: "CODE", difficulty: 2 }, { id: 902, taskType: "TEST", difficulty: 1 }, { id: 903, taskType: "NUMERIC", difficulty: 3 }];
    } else if (/^\/api\/users\/me\/learning-position\/tasks\//.test(url)) body = {taskId: Number(url.split("/").at(-1))};
    else if (url === "/api/users/me/learning-courses") body = [];
    else if (url === "/api/cart") body = { courseIds: [] };
    else return route.fulfill({ status: 404, json: { message: `Missing fixture: ${url}` } });
    return route.fulfill({ status: 200, json: body });
  });
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ headless: true, ...(process.env.QLC_CHROMIUM_PATH ? { executablePath: process.env.QLC_CHROMIUM_PATH } : {}) });
  try {
    for (const width of [1440, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      await fixture(context);
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      const search = page.getByRole('searchbox', {name: 'Найти тему или урок', exact: true});
      const rows = page.locator('[data-program-lesson]');
      const sidebar = page.locator('[data-program-sidebar]');
      learningReads = 0; maxInFlight = 0;
      await page.goto(base + '/courses/course-2');
      await page.getByRole('link', {name: 'Задача 9.5', exact: true}).waitFor();
      assert.equal(await rows.count(), 9);
      assert.equal(learningReads, 9, 'Only selected module requests are allowed');
      assert(maxInFlight <= 3, 'Lesson loads must stay bounded');
      assert.equal(await page.locator('.kit-course-topic[aria-current]').innerText(), 'Модуль 1');
      assert((await page.getByRole('search').boundingBox()).height <= 44);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (width < 768) await page.getByRole('button', {name: 'Темы курса', exact: true}).click();
      await page.getByRole('button', {name: 'Уровень 3', exact: true}).click();
      await page.getByRole('button', {name: 'Модуль 30', exact: true}).click();
      await page.getByRole('link', {name: 'Задача 270.5', exact: true}).waitFor();
      assert.equal(await rows.count(), 9);
      assert.equal(await page.locator('.kit-course-content-heading h2').innerText(), 'Модуль 30');
      const row = page.locator('#program-lesson-270');
      await page.evaluate(() => document.fonts.ready);
      await row.evaluate(el => window.scrollTo({top: scrollY + el.getBoundingClientRect().top - 300, behavior: 'instant'}));
      if (width >= 768) await sidebar.evaluate(el => { el.scrollTop = 500; });
      const before = await page.evaluate(() => scrollY);
      const sidebarBefore = await sidebar.evaluate(el => el.scrollTop);
      await row.getByRole('link', {name: 'Материал: Урок 270', exact: true}).click();
      await page.getByRole('heading', {name: 'Теория 270', exact: true}).waitFor();
      await page.goBack();
      await page.getByRole('link', {name: 'Задача 270.5', exact: true}).waitFor();
      await page.waitForFunction(y => Math.abs(scrollY - y) < 5, before);
      assert.equal(await sidebar.evaluate(el => el.scrollTop), sidebarBefore);
      assert.equal(await page.locator('.kit-course-topic[aria-current]').innerText(), 'Модуль 30');
      await row.getByRole('link', {name: 'Материал: Урок 270', exact: true}).click();
      await page.getByRole('heading', {name: 'Теория 270', exact: true}).waitFor();
      await page.getByRole('link', {name: '← Алгоритмы QA', exact: true}).click();
      await page.getByRole('link', {name: 'Задача 270.5', exact: true}).waitFor();
      await page.waitForFunction(y => Math.abs(scrollY - y) < 5, before);
      await search.fill('ПОИСК бинарный');
      assert.equal(await rows.count(), 3);
      assert.equal(await page.locator('.kit-course-task').count(), 0, 'Search must not eagerly load tasks');
      await page.reload();
      await search.waitFor();
      assert.equal(await search.inputValue(), 'ПОИСК бинарный');
      assert.equal(await rows.count(), 3);
      await search.fill('ребер');
      assert.equal(await rows.count(), 1);
      await search.fill('297');
      assert.equal(await rows.count(), 1);
      await page.getByRole('button', {name: 'Урок 297', exact: true}).click();
      await page.getByRole('link', {name: 'Задача 297.3', exact: true}).click();
      await page.getByRole('heading', {name: 'Задача 297.3', exact: true}).waitFor();
      assert(page.url().endsWith('/lessons/297?task=2973'));
      await page.goBack();
      await page.getByRole('link', {name: 'Задача 297.3', exact: true}).waitFor();
      assert.equal(await search.inputValue(), '297');
      await search.fill('несуществующая тема');
      await page.getByText('Ничего не найдено. Попробуйте другое название.').waitFor();
      await page.getByRole('button', {name: 'Очистить поиск'}).click();
      await page.getByRole('link', {name: 'Задача 270.5', exact: true}).waitFor();
      await page.getByRole('button', {name: 'Урок 270', exact: true}).click();
      await page.getByRole('button', {name: 'Урок 269', exact: true}).click();
      await page.reload();
      await search.waitFor();
      assert.equal(await page.getByRole('button', {name: 'Урок 270', exact: true}).getAttribute('aria-expanded'), 'false');
      assert.equal(await page.getByRole('button', {name: 'Урок 269', exact: true}).getAttribute('aria-expanded'), 'false');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({path: path.join(out, `course-${width}.png`)});
      await page.goto(base + '/courses/course-3');
      await search.waitFor();
      assert.equal(await search.inputValue(), '');
      assert.equal(await page.locator('.kit-curriculum a[href^="/lessons/"]').count(), 0);
      report.push({width, backScroll:before, sidebarBefore, maxInFlight});
      await context.close();
    }
    for (const emptyResponses of [1, 2]) {
      const context = await browser.newContext(); await fixture(context, emptyResponses);
      const page = await context.newPage();
      await page.goto(base + '/courses/course-2');
      if (emptyResponses === 2) {
        await page.getByText('Сервер вернул неполный или некорректный ответ.', {exact:true}).waitFor();
        await page.getByRole('button', {name:'Повторить загрузку', exact:true}).click();
      }
      await page.getByRole('searchbox', {name:'Найти тему или урок'}).waitFor();
      report.push({emptyResponses, recovered:true}); await context.close();
    }
    const context = await browser.newContext(); await fixture(context);
    await context.addInitScript(() => Object.defineProperty(window, 'sessionStorage', {get(){throw new DOMException('Blocked','SecurityError')}}));
    const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
    await page.goto(base + '/courses/course-2');
    await page.getByRole('searchbox', {name:'Найти тему или урок'}).fill('297');
    await page.getByRole('link', {name:'Материал: Урок 297',exact:true}).waitFor();
    await context.close();
    // Anonymous users get the public outline, without authenticated lesson reads.
    const anonymous = await browser.newContext(); await fixture(anonymous);
    await anonymous.addInitScript(() => localStorage.removeItem("qlc:auth-token"));
    await anonymous.route("**/api/auth/me", route => route.fulfill({status:401,json:{message:"Unauthorized"}}));
    const anonymousPage = await anonymous.newPage(); learningReads = 0;
    await anonymousPage.goto(base + "/courses/course-2");
    await anonymousPage.locator("#program-lesson-9 .kit-course-task").last().waitFor();
    assert.equal(learningReads, 0);
    assert.equal(await anonymousPage.locator("#program-lesson-1 .kit-course-task").count(), 3);
    await anonymous.close();
    // A failed lesson must allow an individual retry while the others remain usable.
    const failure = await browser.newContext(); await fixture(failure);
    let failOnce = true;
    await failure.route("**/api/lessons/1/learn", route => {
      if (failOnce) {failOnce=false;return route.fulfill({status:503,json:{message:"Unavailable"}});}
      return route.fallback();
    });
    const failurePage = await failure.newPage();
    await failurePage.goto(base + "/courses/course-2");
    await failurePage.locator("#program-lesson-1").getByRole("button", {name:"Повторить", exact:true}).click();
    await failurePage.getByRole("link", {name:"Задача 1.1", exact:true}).waitFor();
    await failure.close();
    course.multilingual = true;
    const language = await browser.newContext(); await fixture(language);
    const languagePage = await language.newPage();
    await languagePage.goto(base + "/courses/course-2");
    await languagePage.getByRole("button", {name:"Язык решений: C++",exact:true}).click();
    await languagePage.getByRole("dialog").waitFor();
    await languagePage.getByRole("button", {name:"Отмена",exact:true}).click();
    await language.close();
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({result:'PASS', lessons:297, report, errors, out}));
  } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode=1});
