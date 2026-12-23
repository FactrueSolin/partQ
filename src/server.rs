//! Server functions：客户端像普通 async 函数一样调用，宏自动生成 HTTP 端点与请求代码。

use crate::data::Question;
use dioxus::prelude::*;
use serde::{Deserialize, Serialize};

/// 筛选选项：由 CSV 实际存在的类型/等级生成，UI 数据驱动（没有数据的不显示）。
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Filters {
    pub categories: Vec<String>,
    pub levels: Vec<u8>,
    pub base_url: String,
}

/// 抽题结果：附绝对分享链接（改题后带 `?v=` 绕缓存参数）。
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct DrawResult {
    pub question: Question,
    pub share_url: String,
}

/// 分享页所需的一切：题目 + 每题独立的卡片元数据（SSR 直出）。
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct SharePage {
    pub question: Option<Question>,
    pub title: String,
    pub description: String,
    pub url: String,
    pub image: String,
}

/// 封面图：走 asset 管线，保证 dev/prod 路径一致（仅服务端 meta 使用）。
#[cfg(feature = "server")]
const COVER: Asset = asset!("/assets/share-cover.png");

/// 筛选选项 + 公网基础 URL。
#[get("/api/filters")]
pub async fn get_filters() -> Result<Filters, ServerFnError> {
    use crate::data::store;
    let qs = store::questions();
    let mut categories: Vec<String> = qs.iter().map(|q| q.category.clone()).collect();
    categories.sort();
    categories.dedup();
    let mut levels: Vec<u8> = qs.iter().map(|q| q.level).collect();
    levels.sort();
    levels.dedup();
    Ok(Filters {
        categories,
        levels,
        base_url: store::base_url(),
    })
}

/// 当前筛选下的题目列表：抽奖页老虎机滚动素材。
#[get("/api/questions")]
pub async fn list_questions(category: String, level: u8) -> Result<Vec<Question>, ServerFnError> {
    Ok(crate::data::store::questions()
        .iter()
        .filter(|q| q.category == category && q.level == level)
        .cloned()
        .collect())
}

/// 随机抽一题（第一期纯随机，不做防重复）。
#[post("/api/draw")]
pub async fn draw_question(
    category: String,
    level: u8,
) -> Result<Option<DrawResult>, ServerFnError> {
    use crate::data::store;
    use rand::seq::SliceRandom;

    let pool: Vec<Question> = store::questions()
        .iter()
        .filter(|q| q.category == category && q.level == level)
        .cloned()
        .collect();
    let Some(q) = pool.choose(&mut rand::thread_rng()) else {
        return Ok(None);
    };
    Ok(Some(DrawResult {
        question: q.clone(),
        share_url: q.share_url(&store::base_url()),
    }))
}

/// 分享页数据：每题独立卡片元数据，标题即题干，群友不点开也能读题。
#[get("/api/share/:id")]
pub async fn get_share_page(id: u32) -> Result<SharePage, ServerFnError> {
    use crate::data::{category_name, level_name, store};

    let base = store::base_url();
    let image = format!("{base}{COVER}");
    match store::questions().iter().find(|q| q.id == id) {
        Some(q) => Ok(SharePage {
            title: q.card_title(),
            description: format!(
                "{}｜{} · {}，点开回答，或抽一道属于你的题。",
                q.question,
                category_name(&q.category),
                level_name(q.level)
            ),
            url: q.share_url(&base),
            image,
            question: Some(q.clone()),
        }),
        None => Ok(SharePage {
            question: None,
            title: "partQ · 聚会问题抽奖".to_string(),
            description: "随机抽一道聚会问题，活跃气氛！".to_string(),
            url: format!("{base}/q/{id}"),
            image,
        }),
    }
}
