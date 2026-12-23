import "server-only";
import questionsJson from "../src/data/questions.json";
import { cardTitle, categoryName, levelName, shareUrl } from "./cards";
import type { DrawResult, Filters, Question, SharePage } from "./types";

/**
 * 服务端数据仓库：编译期嵌入的题目数据 + 查询/抽题/分享页组装。
 * 对应 Rust `src/data.rs` 的 store + `src/server.rs` 的业务逻辑（docs/nextjs-migration-plan.md §3）。
 * questions.json 由 scripts/gen-questions.mjs 在构建期从 CSV 生成（gitignore，不手维）。
 */
const QUESTIONS: Question[] = questionsJson as Question[];
const BY_ID = new Map<number, Question>(QUESTIONS.map((q) => [q.id, q]));

/** 公网基础 URL：og:url 与分享链接共用；本地联调可用环境变量覆盖。 */
export function baseUrl(): string {
  return process.env.PUBLIC_BASE_URL ?? "https://partq.cd.actrue.cn";
}

/** 全部问题。 */
export function questions(): Question[] {
  return QUESTIONS;
}

/** 筛选选项：由 CSV 实际存在的场景/等级生成，UI 数据驱动（没有数据的不显示）。 */
export function getFilters(): Filters {
  const categories = [...new Set(QUESTIONS.map((q) => q.category))].sort();
  const levels = [...new Set(QUESTIONS.map((q) => q.level))].sort((a, b) => a - b);
  return { categories, levels, base_url: baseUrl() };
}

/** 当前筛选下的题目列表：抽奖页老虎机滚动素材。 */
export function listQuestions(category: string, level: number): Question[] {
  return QUESTIONS.filter((q) => q.category === category && q.level === level);
}

/** 随机抽一题（第一期纯随机，不做防重复）；空池返回 null。 */
export function drawQuestion(category: string, level: number): Question | null {
  const pool = listQuestions(category, level);
  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** 抽题结果组装：附绝对分享链接。 */
export function buildDrawResult(question: Question): DrawResult {
  return { question, share_url: shareUrl(question, baseUrl()) };
}

/** 分享页数据：每题独立卡片元数据，标题即题干，群友不点开也能读题。 */
export function getSharePage(rawId: string): SharePage {
  const base = baseUrl();
  const image = `${base}/assets/share-cover.png`;
  const id = /^\d+$/.test(rawId) ? Number(rawId) : null;
  const question = id !== null ? BY_ID.get(id) : undefined;
  if (question) {
    return {
      question,
      title: cardTitle(question),
      description: `${question.question}｜${categoryName(question.category)} · ${levelName(
        question.level,
      )}，点开回答，或抽一道属于你的题。`,
      url: shareUrl(question, base),
      image,
    };
  }
  return {
    question: null,
    title: "partQ · 聚会问题抽奖",
    description: "随机抽一道聚会问题，活跃气氛！",
    url: `${base}/q/${rawId}`,
    image,
  };
}
