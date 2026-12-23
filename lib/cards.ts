/**
 * 分享卡片纯函数：无服务端依赖，可被 node:test 直接单测。
 * 平移自 Rust `src/data.rs` 的 card_title / share_url / category_name / level_name。
 */
import type { Question } from "./types";

/** QQ 卡片标题：题干去掉括号注释，剥空回退原文，超 30 字（码点）截断加 `…`。 */
export function cardTitle(question: Question): string {
  // 按码点遍历（对应 Rust chars()），避免截断劈开代理对。
  const chars = Array.from(question.question);
  const stripped: string[] = [];
  let depth = 0;
  for (const ch of chars) {
    if (ch === "（" || ch === "(") {
      depth += 1;
    } else if (ch === "）" || ch === ")") {
      depth = Math.max(0, depth - 1);
    } else if (depth === 0) {
      stripped.push(ch);
    }
  }
  const trimmed = stripped.join("").trim();
  const base = trimmed === "" ? question.question.trim() : trimmed;
  if (Array.from(base).length > 30) {
    return Array.from(base)
      .slice(0, 30)
      .join("") + "…";
  }
  return base;
}

/** 分享链接：`updated_at` 非空时附加 `?v=`，绕开腾讯按完整 URL 键控的旧卡片缓存。 */
export function shareUrl(question: Question, baseUrl: string): string {
  const base = `${baseUrl}/q/${question.id}`;
  return question.updated_at === "" ? base : `${base}?v=${question.updated_at}`;
}

/** 场景代码 → 显示名。 */
export function categoryName(code: string): string {
  switch (code) {
    case "party":
      return "聚会";
    case "couple":
      return "情侣";
    case "bros":
      return "兄弟";
    default:
      return "未知";
  }
}

/** 等级 → 显示名。 */
export function levelName(level: number): string {
  switch (level) {
    case 1:
      return "初级";
    case 2:
      return "中级";
    case 3:
      return "高级";
    default:
      return "未知";
  }
}
