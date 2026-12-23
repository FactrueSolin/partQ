/**
 * 数据模型：字段名与 Rust 版 serde 序列化保持一致（snake_case），
 * 保证 API 契约与迁移前逐字段相同（docs/nextjs-migration-plan.md §6.4）。
 */

/** 一道问题。`id` 全局递增，只增、不改、不复用；URL 为 `/q/{id}`。 */
export interface Question {
  id: number;
  category: string;
  level: number;
  question: string;
  topic: string;
  added_at: string;
  updated_at: string;
}

/** 筛选选项：由 CSV 实际存在的场景/等级生成（去重排序）。 */
export interface Filters {
  categories: string[];
  levels: number[];
  base_url: string;
}

/** 抽题结果：附绝对分享链接（改题后带 `?v=` 绕缓存参数）。 */
export interface DrawResult {
  question: Question;
  share_url: string;
}

/** 分享页所需的一切：题目 + 每题独立的卡片元数据（SSR 直出）。 */
export interface SharePage {
  question: Question | null;
  title: string;
  description: string;
  url: string;
  image: string;
}
