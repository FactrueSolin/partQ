/**
 * 解析 resources/question.csv → src/data/questions.json，并做标准化校验。
 *
 * 对应 Rust 侧的 include_str! + OnceLock 解析 + expect 校验
 * （方案见 docs/nextjs-migration-plan.md §4-D2）。predev/prebuild 钩子自动执行；
 * CSV 仍是唯一数据源，改 CSV 后重新构建即生效。
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "csv-parse/sync";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const csvPath = resolve(root, "resources", "question.csv");
const outPath = resolve(root, "src", "data", "questions.json");

const KNOWN_CATEGORIES = new Set(["party", "couple", "bros"]);
const KNOWN_LEVELS = new Set([1, 2, 3]);

/** added_at/updated_at：YYYY-MM-DD 且为真实日期。 */
function validIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

let content;
try {
  content = readFileSync(csvPath, "utf8");
} catch (err) {
  console.error(`✗ 无法读取 ${csvPath}：${err.message}`);
  process.exit(1);
}

let records;
try {
  records = parse(content, { columns: true, skip_empty_lines: true });
} catch (err) {
  console.error(`✗ question.csv 解析失败：${err.message}`);
  process.exit(1);
}

const errors = [];
const warnings = [];
let prevId = 0;

records.forEach((raw, i) => {
  const line = i + 2; // CSV 有表头，数据从第 2 行起
  const id = Number(raw.id);
  const category = String(raw.category ?? "");
  const level = Number(raw.level);
  const question = String(raw.question ?? "");
  const addedAt = String(raw.added_at ?? "");
  const updatedAt = String(raw.updated_at ?? "");

  if (!Number.isInteger(id) || id < 1) {
    errors.push(`第 ${line} 行：id 必须是不小于 1 的整数，实际为 "${raw.id ?? ""}"`);
  }
  if (!category) {
    errors.push(`第 ${line} 行：category 不能为空`);
  } else if (!KNOWN_CATEGORIES.has(category)) {
    warnings.push(`第 ${line} 行：未知场景代码 "${category}"（界面将显示为「未知」）`);
  }
  if (!Number.isInteger(level) || level < 0 || level > 255) {
    errors.push(`第 ${line} 行：level 必须为 0–255 的整数，实际为 "${raw.level ?? ""}"`);
  } else if (!KNOWN_LEVELS.has(level)) {
    warnings.push(`第 ${line} 行：未知等级 ${level}`);
  }
  if (!question) {
    errors.push(`第 ${line} 行：question 不能为空`);
  }
  if (!validIsoDate(addedAt)) {
    errors.push(`第 ${line} 行：added_at 必须为 YYYY-MM-DD 且是真实日期，实际为 "${addedAt}"`);
  }
  if (updatedAt !== "" && !validIsoDate(updatedAt)) {
    errors.push(`第 ${line} 行：updated_at 必须为空或 YYYY-MM-DD，实际为 "${updatedAt}"`);
  }
  if (Number.isInteger(id) && id <= prevId) {
    errors.push(`第 ${line} 行：id 必须唯一且递增（上一行 ${prevId}，本行 ${id}）`);
  }
  if (Number.isInteger(id) && id > prevId) prevId = id;
});

if (errors.length > 0) {
  console.error("✗ question.csv 标准化校验失败：");
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

const rows = records.map((raw) => ({
  id: Number(raw.id),
  category: String(raw.category ?? ""),
  level: Number(raw.level),
  question: String(raw.question ?? ""),
  topic: String(raw.topic ?? ""),
  added_at: String(raw.added_at ?? ""),
  updated_at: String(raw.updated_at ?? ""),
}));

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(rows));

const byLevel = rows.reduce((acc, q) => {
  acc[q.level] = (acc[q.level] ?? 0) + 1;
  return acc;
}, {});
const dist = Object.entries(byLevel)
  .map(([level, n]) => `等级${level}×${n}`)
  .join(" / ");
console.log(`✓ question.csv → questions.json：${rows.length} 行（${dist}）`);
for (const w of warnings) console.warn(`  ⚠ ${w}`);
