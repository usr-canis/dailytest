import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  FIXED_SUBJECTS,
  ROTATING_SUBJECTS,
  validateBankData
} from "../scripts/validate.mjs";
import {
  selectDailyQuestions,
  runBuild
} from "../scripts/build.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

function makeQuestion(id, subject, overrides = {}) {
  return {
    id,
    subject,
    topic: `Topic ${id}`,
    difficulty: "Hard",
    stem: `Clinical vignette for ${id} in ${subject}.`,
    options: ["Option A", "Option B", "Option C", "Option D"],
    answer: 1,
    trap: 0,
    trapReason: "Option A is a classic distractor.",
    explanations: [
      "Why A is wrong.",
      null,
      "Why C is wrong.",
      "Why D is wrong."
    ],
    correctExplanation: "Option B is correct because of pathophysiology.",
    keyPoint: "Key learning point.",
    pearl: "High-yield pearl.",
    image: null,
    metadata: { source: "test-fixture", createdAt: "2026-12-12" },
    ...overrides
  };
}

function makeFullTwoDayBank() {
  const bank = [];
  let counter = 1;
  // Create 4 questions per fixed subject, 2 per rotating subject with varied difficulties & images
  const difficulties = ["Moderate", "Hard", "Very hard", "Moderate"];
  for (const [subj, count] of Object.entries(FIXED_SUBJECTS)) {
    for (let i = 0; i < count * 2; i++) {
      const id = `q-${counter++}`;
      bank.push(makeQuestion(id, subj, {
        difficulty: difficulties[i % difficulties.length],
        image: i === 0 ? "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'></svg>" : null
      }));
    }
  }
  for (const subj of ROTATING_SUBJECTS) {
    for (let i = 0; i < 2; i++) {
      const id = `q-${counter++}`;
      bank.push(makeQuestion(id, subj, {
        difficulty: i === 0 ? "Moderate" : "Hard",
        image: (subj === "Radiology" || subj === "Ophthalmology") && i === 0
          ? "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'></svg>"
          : null
      }));
    }
  }
  return bank;
}

test("validateBankData accepts valid empty bank", () => {
  const res = validateBankData({ version: 1, questions: [] }, ROOT_DIR);
  assert.equal(res.valid, true);
  assert.equal(res.count, 0);
});

test("validateBankData rejects invalid answer, trap===answer, non-null correct explanation, duplicate IDs/stems/topics, missing image generator", () => {
  const badBank = [
    makeQuestion("q1", "Medicine", {
      options: ["A", "B", "C"], // not 4
      answer: 1,
      trap: 1, // same as answer
      explanations: ["w0", "not-null", "w2", "w3"], // answer index not null
      imageGenerator: "scripts/nonexistent-gen.mjs"
    }),
    makeQuestion("q1", "Medicine", { // duplicate ID & duplicate topic
      stem: "Clinical vignette for q1 in Medicine." // duplicate stem
    })
  ];
  // Force same stem on q1[0] and q1[1]
  badBank[1].stem = badBank[0].stem;

  const res = validateBankData({ questions: badBank }, ROOT_DIR);
  assert.equal(res.valid, false);
  const joined = res.errors.join("\n");
  assert.match(joined, /exactly 4 non-empty strings/);
  assert.match(joined, /must differ from 'answer'/);
  assert.match(joined, /must be null/);
  assert.match(joined, /duplicate question id/);
  assert.match(joined, /duplicate 'stem'/);
  assert.match(joined, /unintended duplicate topic/);
  assert.match(joined, /does not exist/);
});

test("selectDailyQuestions selects 15 questions and covers all 12 rotating subjects across 2 days without repeats", () => {
  const bank = makeFullTwoDayBank();
  const state = { usedIds: [], rotationIndex: 0 };

  const day1 = selectDailyQuestions(bank, state);
  assert.equal(day1.selected.length, 15);

  const day1Ids = new Set(day1.selected.map((q) => q.id));
  assert.equal(day1Ids.size, 15);

  // Advance state as build.mjs does
  state.usedIds = [...day1Ids];
  state.rotationIndex = day1.nextRotationIndex;

  const day2 = selectDailyQuestions(bank, state);
  assert.equal(day2.selected.length, 15);

  const day2Ids = new Set(day2.selected.map((q) => q.id));
  for (const id of day2Ids) {
    assert.equal(day1Ids.has(id), false, `Repeated ID across days: ${id}`);
  }

  // Verify all 12 rotating subjects appeared across day 1 + day 2
  const coveredSubjects = new Set([
    ...day1.selected.map((q) => q.subject),
    ...day2.selected.map((q) => q.subject)
  ]);
  for (const rotSubj of ROTATING_SUBJECTS) {
    assert.equal(coveredSubjects.has(rotSubj), true, `Missing rotating subject over 2-day window: ${rotSubj}`);
  }
});

test("runBuild generates docs/index.html and docs/archive/YYYY-MM-DD.html with embedded payload and updates state", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dailytest-build-"));
  try {
    const bankPath = path.join(tmpDir, "bank.json");
    const statePath = path.join(tmpDir, "used.json");
    const outDir = path.join(tmpDir, "docs");
    const bank = makeFullTwoDayBank();

    fs.writeFileSync(bankPath, JSON.stringify({ version: 1, questions: bank }), "utf8");
    fs.writeFileSync(statePath, JSON.stringify({ usedIds: [], rotationIndex: 0, history: [] }), "utf8");

    const res = await runBuild({
      rootDir: ROOT_DIR,
      bankPath,
      statePath,
      templatePath: path.join(ROOT_DIR, "template", "index.html"),
      docsDir: outDir,
      dateStr: "2026-12-12"
    });

    assert.equal(res.selectedCount, 15);
    assert.equal(fs.existsSync(path.join(outDir, "index.html")), true);
    assert.equal(fs.existsSync(path.join(outDir, "archive", "2026-12-12.html")), true);
    assert.equal(fs.existsSync(path.join(outDir, ".nojekyll")), true);

    const html = fs.readFileSync(path.join(outDir, "index.html"), "utf8");
    assert.match(html, /"date":"2026-12-12"/);
    assert.match(html, /window\.__ARCHIVE_LIST__\s*=\s*\[\{"date":"2026-12-12","count":15\}\]/);

    const updatedState = JSON.parse(fs.readFileSync(statePath, "utf8"));
    assert.equal(updatedState.usedIds.length, 15);
    assert.equal(updatedState.rotationIndex, 1);
    assert.equal(updatedState.lastBuildDate, "2026-12-12");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
