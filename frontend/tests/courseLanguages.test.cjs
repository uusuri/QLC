const assert = require("node:assert/strict");
const { test } = require("node:test");
const path = require("node:path");
const load = require("./load-ts.cjs");
const { COURSE_LANGUAGES, codeExecutionLimits, isLanguageRunnable } = load(path.join(__dirname, "../components/courseLanguages.tsx"));

// Mirror of the backend LanguageProfile coefficients (time = base * mult + startup, memory = max(base * mult, minKb)).
const EXPECTED = {
  CPP23: { timeMultiplier: 1, startupMs: 0, memoryMultiplier: 1, minKb: 0 },
  C17: { timeMultiplier: 1, startupMs: 0, memoryMultiplier: 1, minKb: 0 },
  PYTHON312: { timeMultiplier: 3, startupMs: 0, memoryMultiplier: 2, minKb: 128 },
  PYPY312: { timeMultiplier: 3, startupMs: 0, memoryMultiplier: 4, minKb: 256 },
  JAVA21: { timeMultiplier: 2, startupMs: 500, memoryMultiplier: 3, minKb: 256 },
  RUST2021: { timeMultiplier: 1, startupMs: 0, memoryMultiplier: 2, minKb: 128 },
  GO120: { timeMultiplier: 1, startupMs: 0, memoryMultiplier: 2, minKb: 128 },
  JAVASCRIPT_ES2022: { timeMultiplier: 2, startupMs: 100, memoryMultiplier: 3, minKb: 256 },
  TYPESCRIPT5: { timeMultiplier: 2, startupMs: 100, memoryMultiplier: 3, minKb: 256 },
  CSHARP_12: { timeMultiplier: 2, startupMs: 500, memoryMultiplier: 3, minKb: 256 },
  PHP81: { timeMultiplier: 3, startupMs: 0, memoryMultiplier: 2, minKb: 128 }
};

test("all 11 course languages are present, unique and runnable", () => {
  const ids = COURSE_LANGUAGES.map(item => item.id);
  assert.equal(ids.length, 11);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual([...ids].sort(), Object.keys(EXPECTED).sort());
  for (const id of ids) {
    assert.equal(isLanguageRunnable(id), true, `${id} should be runnable`);
  }
});

test("execution limits mirror the backend LanguageProfile coefficients", () => {
  const baseTimeMs = 2000;
  const baseMemoryKb = 4096;
  for (const [language, profile] of Object.entries(EXPECTED)) {
    const limits = codeExecutionLimits(language, baseTimeMs, baseMemoryKb);
    assert.deepEqual(limits, {
      timeMs: baseTimeMs * profile.timeMultiplier + profile.startupMs,
      memoryKb: Math.max(baseMemoryKb * profile.memoryMultiplier, profile.minKb * 1024)
    }, `${language} coefficients drifted from backend LanguageProfile`);
  }
});

test("memory minimum applies when scaled baseline is smaller", () => {
  for (const [language, profile] of Object.entries(EXPECTED)) {
    const limits = codeExecutionLimits(language, 1000, 1024);
    assert.equal(limits.memoryKb, Math.max(1024 * profile.memoryMultiplier, profile.minKb * 1024), language);
  }
});

test("unknown languages are not runnable and have no limits", () => {
  for (const language of ["PYTHON311", "cpp23", "", null, undefined]) {
    assert.equal(isLanguageRunnable(language), false);
    assert.equal(codeExecutionLimits(language, 2000, 4096), null);
  }
});

test("legacy null limits stay null for runnable languages", () => {
  for (const language of Object.keys(EXPECTED)) {
    assert.deepEqual(codeExecutionLimits(language, null, null), { timeMs: null, memoryKb: null });
    assert.equal(codeExecutionLimits(language, 2000, null).memoryKb, null);
    assert.equal(codeExecutionLimits(language, null, 4096).timeMs, null);
    assert.equal(isLanguageRunnable(language), true);
  }
});
