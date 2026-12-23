//! 问题数据模型与显示映射。
//!
//! 运行时唯一数据源是 `resources/question.csv`（方案见 docs/phase1-plan.md）：
//! `include_str!` 编译期嵌入，服务端启动时解析一次进内存。

use serde::{Deserialize, Serialize};

/// 编译期嵌入的 CSV 原文（仅服务端解析）。
#[cfg(feature = "server")]
const QUESTION_CSV: &str = include_str!("../resources/question.csv");

/// 一道问题。`id` 全局递增，只增、不改、不复用；URL 为 `/q/{id}`。
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Question {
    pub id: u32,
    pub category: String,
    pub level: u8,
    pub question: String,
    pub topic: String,
    pub added_at: String,
    pub updated_at: String,
}

#[cfg(feature = "server")]
impl Question {
    /// QQ 卡片标题：题干本身，去掉括号注释，超 30 字截断兜底。
    pub fn card_title(&self) -> String {
        let mut stripped = String::new();
        let mut depth = 0usize;
        for ch in self.question.chars() {
            match ch {
                '（' | '(' => depth += 1,
                '）' | ')' => depth = depth.saturating_sub(1),
                _ if depth == 0 => stripped.push(ch),
                _ => {}
            }
        }
        let stripped = stripped.trim();
        let base = if stripped.is_empty() {
            self.question.trim()
        } else {
            stripped
        };
        if base.chars().count() > 30 {
            let head: String = base.chars().take(30).collect();
            format!("{head}…")
        } else {
            base.to_string()
        }
    }

    /// 分享链接：`updated_at` 非空时附加 `?v=`，绕开腾讯按完整 URL 键控的旧卡片缓存。
    pub fn share_url(&self, base_url: &str) -> String {
        if self.updated_at.is_empty() {
            format!("{base_url}/q/{}", self.id)
        } else {
            format!("{base_url}/q/{}?v={}", self.id, self.updated_at)
        }
    }
}

/// 场景代码 → 显示名。
pub fn category_name(code: &str) -> &'static str {
    match code {
        "party" => "聚会",
        "couple" => "情侣",
        "bros" => "兄弟",
        _ => "未知",
    }
}

/// 等级 → 显示名。
pub fn level_name(level: u8) -> &'static str {
    match level {
        1 => "初级",
        2 => "中级",
        3 => "高级",
        _ => "未知",
    }
}

/// 服务端内存数据仓库（方案 A：编译期嵌入 + 启动解析一次）。
#[cfg(feature = "server")]
pub mod store {
    use super::{Question, QUESTION_CSV};
    use std::sync::OnceLock;

    /// 公网基础 URL：og:url 与分享链接共用；本地联调可用环境变量覆盖。
    pub fn base_url() -> String {
        std::env::var("PUBLIC_BASE_URL")
            .unwrap_or_else(|_| "https://partq.cd.actrue.cn".to_string())
    }

    /// 全部问题，启动时解析一次。
    pub fn questions() -> &'static [Question] {
        static DATA: OnceLock<Vec<Question>> = OnceLock::new();
        DATA.get_or_init(|| {
            csv::Reader::from_reader(QUESTION_CSV.as_bytes())
                .deserialize()
                .map(|row| row.expect("resources/question.csv 解析失败"))
                .collect()
        })
    }
}
