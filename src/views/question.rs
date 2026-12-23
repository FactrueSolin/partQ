use crate::data::{category_name, level_name};
use crate::server::get_share_page;
use crate::Route;
use dioxus::prelude::*;

/// 问题分享页（QQ 卡片落地页）。
///
/// meta 必须 SSR 直出（爬虫不认 JS 注入）：`use_server_future` 保证首屏渲染时数据已就绪；
/// 数据未就绪时不挂载 Meta，避免「首次渲染后 props 不再更新」的限制。
#[component]
pub fn QuestionPage(id: u32) -> Element {
    let page = use_server_future(move || async move { get_share_page(id).await })?;

    let Some(Ok(p)) = page() else {
        return rsx! {
            div { class: "py-24 text-center text-slate-400", "加载中…" }
        };
    };

    rsx! {
        document::Title { "{p.title} - partQ" }
        document::Meta { name: "description", itemprop: "description", content: "{p.description}" }
        document::Meta { itemprop: "name", content: "{p.title}" }
        document::Meta { itemprop: "image", content: "{p.image}" }
        document::Meta { property: "og:title", content: "{p.title}" }
        document::Meta { property: "og:description", content: "{p.description}" }
        document::Meta { property: "og:image", content: "{p.image}" }
        document::Meta { property: "og:type", content: "website" }
        document::Meta { property: "og:url", content: "{p.url}" }

        section { class: "flex flex-col items-center gap-8 pt-10 text-center",
            if let Some(q) = &p.question {
                div { class: "flex gap-2 text-xs",
                    span { class: "rounded-full bg-purple-500/20 px-3 py-1 text-purple-300", "{category_name(&q.category)}" }
                    span { class: "rounded-full bg-amber-400/20 px-3 py-1 text-amber-300", "{level_name(q.level)}" }
                }
                h1 { class: "max-w-2xl text-3xl font-bold leading-relaxed sm:text-4xl", "{q.question}" }
                p { class: "text-slate-400", "这道题来自 partQ 聚会问题包，轮到你了——" }
                Link {
                    to: Route::Home {},
                    class: "rounded-full bg-amber-400 px-8 py-3 text-lg font-bold text-slate-900 shadow-lg transition hover:bg-amber-300",
                    "我也要抽一个"
                }
            } else {
                h1 { class: "text-3xl font-bold", "这个问题不存在或已下线" }
                p { class: "text-slate-400", "链接可能失效了，去抽一道新的吧。" }
                Link {
                    to: Route::Home {},
                    class: "rounded-full bg-amber-400 px-8 py-3 text-lg font-bold text-slate-900 shadow-lg transition hover:bg-amber-300",
                    "去抽问题"
                }
            }
        }
    }
}