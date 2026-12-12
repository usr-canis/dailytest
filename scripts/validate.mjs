import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

export const ALLOWED_DIFFICULTIES = new Set(["Moderate", "Hard", "Very hard"]);
export const FIXED_SUBJECTS = {
  Medicine: 2,
  Surgery: 2,
  OBG: 1,
  PSM: 1,
  Pharmacology: 1,
  Pathology: 1,
  Paediatrics: 1
};
export const ROTATING_SUBJECTS = [
  "Anatomy",
  "Physiology",
  "Biochemistry",
  "Microbiology",
  "Forensic Medicine",
  "Ophthalmology",
  "ENT",
  "Orthopaedics",
  "Psychiatry",
  "Dermatology",
  "Anaesthesia",
  "Radiology"
];
export const ALL_SUBJECTS = new Set([...Object.keys(FIXED_SUBJECTS), ...ROTATING_SUBJECTS]);

function isNonEmptyString(val) {
  return typeof val === "string" && val.trim().length > 0;
}

function normalizeText(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function validateBankData(raw, rootDir = ROOT_DIR) {
  const errors = [];
  const questions = Array.isArray(raw) ? raw : raw?.questions;

  if (!Array.isArray(questions)) {
    errors.push("Bank JSON must be an array or an object containing a 'questions' array.");
    return { valid: false, errors, count: 0 };
  }

  const seenIds = new Set();
  const seenStems = new Set();
  const seenTopics = new Set();

  questions.forEach((q, idx) => {
    const label = q?.id ? `Question[${idx}] (${q.id})` : `Question[${idx}]`;

    if (!q || typeof q !== "object") {
      errors.push(`${label}: entry must be an object.`);
      return;
    }

    if (!isNonEmptyString(q.id)) {
      errors.push(`${label}: missing or empty 'id'.`);
    } else if (seenIds.has(q.id)) {
      errors.push(`${label}: duplicate question id '${q.id}'.`);
    } else {
      seenIds.add(q.id);
    }

    if (!isNonEmptyString(q.subject) || !ALL_SUBJECTS.has(q.subject)) {
      errors.push(`${label}: invalid or missing 'subject' ('${q.subject}').`);
    }

    if (!isNonEmptyString(q.topic)) {
      errors.push(`${label}: missing or empty 'topic'.`);
    } else if (!q.allowDuplicateTopic) {
      const topicKey = `${normalizeText(q.subject)}::${normalizeText(q.topic)}`;
      if (seenTopics.has(topicKey)) {
        errors.push(`${label}: unintended duplicate topic '${q.topic}' in subject '${q.subject}'.`);
      }
      seenTopics.add(topicKey);
    }

    if (!ALLOWED_DIFFICULTIES.has(q.difficulty)) {
      errors.push(`${label}: 'difficulty' must be one of Moderate, Hard, Very hard.`);
    }

    if (!isNonEmptyString(q.stem)) {
      errors.push(`${label}: missing or empty 'stem'.`);
    } else {
      const normStem = normalizeText(q.stem);
      if (seenStems.has(normStem)) {
        errors.push(`${label}: duplicate 'stem' detected.`);
      }
      seenStems.add(normStem);
    }

    if (!Array.isArray(q.options) || q.options.length !== 4 || q.options.some((o) => !isNonEmptyString(o))) {
      errors.push(`${label}: 'options' must be an array of exactly 4 non-empty strings.`);
    }

    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) {
      errors.push(`${label}: 'answer' must be an integer between 0 and 3.`);
    }

    if (!Number.isInteger(q.trap) || q.trap < 0 || q.trap > 3) {
      errors.push(`${label}: 'trap' must be an integer between 0 and 3.`);
    } else if (q.trap === q.answer) {
      errors.push(`${label}: 'trap' (${q.trap}) must differ from 'answer' (${q.answer}).`);
    }

    if (!Array.isArray(q.explanations) || q.explanations.length !== 4) {
      errors.push(`${label}: 'explanations' must be an array of exactly 4 entries.`);
    } else if (Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3) {
      if (q.explanations[q.answer] !== null) {
        errors.push(`${label}: 'explanations[${q.answer}]' for the correct answer must be null.`);
      }
      for (let i = 0; i < 4; i++) {
        if (i !== q.answer && !isNonEmptyString(q.explanations[i])) {
          errors.push(`${label}: 'explanations[${i}]' for incorrect option must be a non-empty string.`);
        }
      }
    }

    if (!isNonEmptyString(q.correctExplanation)) {
      errors.push(`${label}: missing or empty 'correctExplanation'.`);
    }
    if (!isNonEmptyString(q.trapReason)) {
      errors.push(`${label}: missing or empty 'trapReason'.`);
    }
    if (!isNonEmptyString(q.keyPoint)) {
      errors.push(`${label}: missing or empty 'keyPoint'.`);
    }
    if (!isNonEmptyString(q.pearl)) {
      errors.push(`${label}: missing or empty 'pearl'.`);
    }

    if (!q.metadata || typeof q.metadata !== "object" || Array.isArray(q.metadata)) {
      errors.push(`${label}: missing 'metadata' object.`);
    }

    const genRef = q.imageGenerator || (q.image && typeof q.image === "object" ? q.image.generator : null);
    if (genRef) {
      const resolvedGen = path.resolve(rootDir, genRef);
      if (!fs.existsSync(resolvedGen)) {
        errors.push(`${label}: referenced image generator '${genRef}' does not exist.`);
      }
    }

    const imgSrc = typeof q.image === "string" ? q.image : (q.image && typeof q.image === "object" ? q.image.src : null);
    if (imgSrc && !/^(https?:|data:)/i.test(imgSrc)) {
      const resolvedImg = path.resolve(rootDir, "docs", imgSrc.replace(/^\.\//, ""));
      const resolvedRootImg = path.resolve(rootDir, imgSrc.replace(/^\.\//, ""));
      if (!fs.existsSync(resolvedImg) && !fs.existsSync(resolvedRootImg)) {
        errors.push(`${label}: referenced local image '${imgSrc}' does not exist.`);
      }
    }
  });

  return {
    valid: errors.length === 0,
    errors,
    count: questions.length
  };
}

export function validateBankFile(bankPath = path.join(ROOT_DIR, "bank", "index.json"), rootDir = ROOT_DIR) {
  if (!fs.existsSync(bankPath)) {
    return { valid: false, errors: [`Bank file not found: ${bankPath}`], count: 0 };
  }
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(bankPath, "utf8"));
  } catch (err) {
    return { valid: false, errors: [`Invalid JSON in ${bankPath}: ${err.message}`], count: 0 };
  }
  return validateBankData(raw, rootDir);
}

// CLI entrypoint
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const bankArgIdx = process.argv.indexOf("--bank");
  const bankPath = bankArgIdx !== -1 && process.argv[bankArgIdx + 1]
    ? path.resolve(process.argv[bankArgIdx + 1])
    : path.join(ROOT_DIR, "bank", "index.json");

  const result = validateBankFile(bankPath, ROOT_DIR);
  if (!result.valid) {
    console.error(`Validation FAILED (${result.errors.length} error(s)):`);
    result.errors.forEach((e) => console.error(`  - ${e}`));
    process.exit(1);
  }
  console.log(`Validation PASSED: ${result.count} question(s) verified in ${path.relative(ROOT_DIR, bankPath) || bankPath}.`);
}
