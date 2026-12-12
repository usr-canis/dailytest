import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  FIXED_SUBJECTS,
  ROTATING_SUBJECTS,
  normalizeSubject,
  resolveBankQuestions,
  validateBankFile
} from "./validate.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

const TARGET_DIFFICULTIES = {
  Moderate: 5,
  Hard: 8,
  "Very hard": 2
};
const TARGET_IMAGE_COUNT = 3;
const TOTAL_DAILY_QUESTIONS = 15;

function parseArg(flag, fallback) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  return fallback;
}

function getTodayDateString() {
  if (process.env.MOCK_DATE) return process.env.MOCK_DATE;
  return new Date().toISOString().slice(0, 10);
}

function hasImage(q) {
  if (!q || !q.image) return false;
  if (typeof q.image === "string") return q.image.trim().length > 0;
  return Boolean(q.image.src || q.image.generator);
}

function scoreCandidate(q, diffCounts, imageCount) {
  let score = 0;
  const diffNeed = (TARGET_DIFFICULTIES[q.difficulty] || 0) - (diffCounts[q.difficulty] || 0);
  score += diffNeed * 10;
  if (hasImage(q) && imageCount < TARGET_IMAGE_COUNT) {
    score += 12;
  }
  if (!hasImage(q) && imageCount >= TARGET_IMAGE_COUNT) {
    score += 2;
  }
  return score;
}

export function selectDailyQuestions(allQuestions, state) {
  const usedSet = new Set(Array.isArray(state.usedIds) ? state.usedIds : []);
  let unused = allQuestions.filter((q) => !usedSet.has(q.id));
  const warnings = [];

  if (allQuestions.length > 0 && unused.length === 0) {
    warnings.push("All questions in bank have been used. Resetting usedIds cycle.");
    state.usedIds = [];
    unused = [...allQuestions];
  }

  const rotIdx = Number.isInteger(state.rotationIndex) ? state.rotationIndex % 2 : 0;
  const half = ROTATING_SUBJECTS.length / 2;
  const todaysRotating = rotIdx === 0
    ? ROTATING_SUBJECTS.slice(0, half)
    : ROTATING_SUBJECTS.slice(half);

  const slotPlan = [];
  for (const [subj, count] of Object.entries(FIXED_SUBJECTS)) {
    for (let i = 0; i < count; i++) slotPlan.push(subj);
  }
  for (const subj of todaysRotating) {
    slotPlan.push(subj);
  }

  const selected = [];
  const selectedIds = new Set();
  const diffCounts = { Moderate: 0, Hard: 0, "Very hard": 0 };
  let imageCount = 0;

  for (const subject of slotPlan) {
    const candidates = unused.filter(
      (q) => normalizeSubject(q.subject) === subject && !selectedIds.has(q.id)
    );
    if (candidates.length === 0) {
      warnings.push(`Missing unused question for subject '${subject}'.`);
      continue;
    }
    candidates.sort((a, b) => scoreCandidate(b, diffCounts, imageCount) - scoreCandidate(a, diffCounts, imageCount));
    const pick = candidates[0];
    selected.push(pick);
    selectedIds.add(pick.id);
    diffCounts[pick.difficulty] = (diffCounts[pick.difficulty] || 0) + 1;
    if (hasImage(pick)) imageCount += 1;
  }

  if (selected.length < TOTAL_DAILY_QUESTIONS) {
    warnings.push(`Daily test has ${selected.length}/${TOTAL_DAILY_QUESTIONS} questions due to bank availability.`);
  }

  return {
    selected,
    warnings,
    nextRotationIndex: (rotIdx + 1) % 2
  };
}

async function materializeQuestionImage(q, rootDir) {
  if (!q.image || typeof q.image !== "object" || !q.image.generator) {
    return q;
  }
  const genPath = path.resolve(rootDir, q.image.generator);
  const mod = await import(pathToFileURL(genPath).href);
  const fnName = q.image.fn || Object.keys(mod).find((k) => typeof mod[k] === "function");
  if (!fnName || typeof mod[fnName] !== "function") {
    return q;
  }
  const svg = mod[fnName](q.image.params || {});
  const dataUri = `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
  return {
    ...q,
    image: {
      src: dataUri,
      alt: q.image.caption || q.image.alt || "Clinical image"
    }
  };
}

function getArchiveEntries(archiveDir, currentDate, currentCount) {
  const entriesMap = new Map();
  if (fs.existsSync(archiveDir)) {
    const files = fs.readdirSync(archiveDir).filter((f) => /^\d{4}-\d{2}-\d{2}\.html$/.test(f));
    for (const file of files) {
      const date = file.replace(/\.html$/, "");
      let count = 15;
      try {
        const html = fs.readFileSync(path.join(archiveDir, file), "utf8");
        const match = html.match(/window\.__DAILY_TEST_DATA__\s*=\s*(\{[\s\S]*?\});/);
        if (match) {
          const parsed = JSON.parse(match[1]);
          if (Array.isArray(parsed.questions)) count = parsed.questions.length;
        }
      } catch {
        // fallback count
      }
      entriesMap.set(date, { date, count });
    }
  }
  entriesMap.set(currentDate, { date: currentDate, count: currentCount });
  return Array.from(entriesMap.values()).sort((a, b) => b.date.localeCompare(a.date));
}

function renderHtml(templateStr, payload, archiveList, basePath) {
  return templateStr
    .replace("/*__DAILY_TEST_DATA__*/null", JSON.stringify(payload))
    .replace("/*__ARCHIVE_LIST__*/[]", JSON.stringify(archiveList))
    .replace('/*__BASE_PATH__*/"."', JSON.stringify(basePath));
}

export async function runBuild({
  rootDir = ROOT_DIR,
  bankPath = path.join(ROOT_DIR, "bank", "index.json"),
  statePath = path.join(ROOT_DIR, "state", "used.json"),
  templatePath = path.join(ROOT_DIR, "template", "index.html"),
  docsDir = path.join(ROOT_DIR, "docs"),
  dateStr = getTodayDateString()
} = {}) {
  const validation = validateBankFile(bankPath, rootDir);
  if (!validation.valid) {
    console.error("Build aborted: validation failed.");
    validation.errors.forEach((e) => console.error(`  - ${e}`));
    process.exit(1);
  }

  const rawBank = JSON.parse(fs.readFileSync(bankPath, "utf8"));
  const allQuestions = resolveBankQuestions(rawBank, rootDir);

  let state = { usedIds: [], rotationIndex: 0, lastBuildDate: null, history: [] };
  if (fs.existsSync(statePath)) {
    state = JSON.parse(fs.readFileSync(statePath, "utf8"));
  }

  // Make same-day rebuilds idempotent so re-running the workflow on the same date doesn't double-consume questions
  if (state.lastBuildDate === dateStr && Array.isArray(state.history)) {
    const prevToday = state.history.find((h) => h.date === dateStr);
    if (prevToday && Array.isArray(prevToday.ids)) {
      const prevSet = new Set(prevToday.ids);
      state.usedIds = (state.usedIds || []).filter((id) => !prevSet.has(id));
      state.rotationIndex = ((state.rotationIndex || 0) + 1) % 2;
    }
  }

  const { selected, warnings, nextRotationIndex } = selectDailyQuestions(allQuestions, state);
  warnings.forEach((w) => console.warn(`[WARN] ${w}`));

  const materialized = await Promise.all(selected.map((q) => materializeQuestionImage(q, rootDir)));

  const payload = {
    date: dateStr,
    generatedAt: new Date().toISOString(),
    totalExpected: TOTAL_DAILY_QUESTIONS,
    warning: materialized.length === 0 ? "No questions available in the question bank for this date." : null,
    questions: materialized
  };

  const archiveDir = path.join(docsDir, "archive");
  fs.mkdirSync(archiveDir, { recursive: true });
  fs.writeFileSync(path.join(docsDir, ".nojekyll"), "");

  const archiveList = getArchiveEntries(archiveDir, dateStr, materialized.length);
  const templateStr = fs.readFileSync(templatePath, "utf8");

  const rootHtml = renderHtml(templateStr, payload, archiveList, ".");
  const archiveHtml = renderHtml(templateStr, payload, archiveList, "..");

  fs.writeFileSync(path.join(docsDir, "index.html"), rootHtml, "utf8");
  fs.writeFileSync(path.join(archiveDir, `${dateStr}.html`), archiveHtml, "utf8");

  const newUsedIds = [...new Set([...(state.usedIds || []), ...selected.map((q) => q.id)])];
  const updatedHistory = Array.isArray(state.history) ? state.history.filter((h) => h.date !== dateStr) : [];
  updatedHistory.unshift({
    date: dateStr,
    count: selected.length,
    ids: selected.map((q) => q.id)
  });

  const nextState = {
    usedIds: newUsedIds,
    rotationIndex: nextRotationIndex,
    lastBuildDate: dateStr,
    history: updatedHistory.slice(0, 90)
  };
  fs.mkdirSync(path.dirname(statePath), { recursive: true });
  fs.writeFileSync(statePath, JSON.stringify(nextState, null, 2) + "\n", "utf8");

  console.log(`Build complete for ${dateStr}: ${selected.length} question(s) written to docs/index.html and docs/archive/${dateStr}.html.`);
  return { dateStr, selectedCount: selected.length, warnings };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const bankArg = parseArg("--bank", null);
  const stateArg = parseArg("--state", null);
  const outArg = parseArg("--out", null);
  const dateArg = parseArg("--date", getTodayDateString());

  await runBuild({
    bankPath: bankArg ? path.resolve(bankArg) : path.join(ROOT_DIR, "bank", "index.json"),
    statePath: stateArg ? path.resolve(stateArg) : path.join(ROOT_DIR, "state", "used.json"),
    docsDir: outArg ? path.resolve(outArg) : path.join(ROOT_DIR, "docs"),
    dateStr: dateArg
  });
}
