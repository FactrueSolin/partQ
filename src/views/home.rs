use crate::data::{category_name, level_name, Question};
use crate::server::{draw_question, get_filters, list_questions, DrawResult};
use dioxus::prelude::*;
use std::time::Duration;

/// 抽奖舞台状态机。
#[derive(Clone, PartialEq)]
enum Phase {
    Idle,
    Rolling,
    Done(DrawResult),
}

/// 封面图（与 server.rs 的卡片封面同一 asset）。
const COVER: Asset = asset!("/assets/share-cover.png");

/// 抽奖页：数据驱动筛选 + 老虎机动画 + 结果卡片（复制分享 / 再抽一次）。
#[component]
pub fn Home() -> Element {
    let mut category = use_signal(|| "party".to_string());
    let mut level = use_signal(|| 1u8);
    let mut phase = use_signal(|| Phase::Idle);
    let mut reel = use_signal(String::new);
    let mut copied = use_signal(|| false);

    // 筛选选项与公网基础 URL（SSR 首屏即有）。
    let filters = use_server_future(move || async move { get_filters().await })?;
    // 当前筛选的题目列表：老虎机滚动素材；筛选变化时自动重新请求。
    let pool = use_server_future(move || async move {
        list_questions(category(), level()).await
    })?;

    let reel_texts: Vec<String> = match pool() {
        Some(Ok(qs)) => qs.iter().map(|q: &Question| q.question.clone()).collect(),
        _ => Vec::new(),
    };

    let on_draw = move |_| {
        if matches!(phase(), Phase::Rolling) {
            return;
        }
        let cat = category();
        let lvl = level();
        let texts = reel_texts.clone();
        spawn(async move {
            phase.set(Phase::Rolling);
            copied.set(false);
            let drawn = draw_question(cat, lvl).await.ok().flatten();
            // 老虎机：18 帧，间隔 50ms→152ms 线性减速，总时长约 1.8s。
            if !texts.is_empty() {
                for step in 0..18u64 {
                    let idx = (step as usize * 7 + 3) % texts.len();
                    reel.set(texts[idx].clone());
                    futures_timer::Delay::new(Duration::from_millis(50 + step * 6)).await;
                }
            }
            match drawn {
                Some(d) => {
                    reel.set(d.question.question.clone());
                    phase.set(Phase::Done(d));
                }
                None => phase.set(Phase::Idle),
            }
        });
    };

    rsx! {
        document::Title { "partQ · 聚会问题抽奖" }
        document::Meta { name: "description", itemprop: "description", content: "随机抽一道聚会问题，活跃气氛！" }
        if let Some(Ok(f)) = filters() {
            document::Meta { itemprop: "name", content: "partQ · 聚会问题抽奖" }
            document::Meta { itemprop: "image", content: "{f.base_url}{COVER}" }
            document::Meta { property: "og:title", content: "partQ · 聚会问题抽奖" }
            document::Meta { property: "og:description", content: "随机抽一道聚会问题，活跃气氛！" }
            document::Meta { property: "og:image", content: "{f.base_url}{COVER}" }
            document::Meta { property: "og:type", content: "website" }
            document::Meta { property: "og:url", content: "{f.base_url}/" }
        }

        section { class: "flex flex-col items-center gap-8 pt-6 text-center",
            h1 { class: "text-3xl font-bold sm:text-4xl", "今天聊点什么？" }
            p { class: "text-slate-400", "选好难度，抽一道问题，让聚会热起来。" }

            // 筛选数据驱动：只渲染 CSV 里实际存在的等级/类型。
            if let Some(Ok(f)) = filters() {
                div { class: "flex flex-wrap justify-center gap-3",
                    for l in f.levels.iter().copied() {
                        button {
                            class: if level() == l {
                                "rounded-full bg-amber-400 px-5 py-2 font-semibold text-slate-900"
                            } else {
                                "rounded-full border border-slate-600 px-5 py-2 text-slate-300 transition hover:border-amber-300"
                            },
                            onclick: move |_| {
                                level.set(l);
                                phase.set(Phase::Idle);
                                reel.set(String::new());
                                copied.set(false);
                            },
                            "{level_name(l)}"
                        }
                    }
                }
                // 只有出现第二个场景时才显示类型筛选（第一期只有聚会，整个隐藏）。
                if f.categories.len() > 1 {
                    div { class: "flex flex-wrap justify-center gap-3",
                        for c in f.categories.iter().cloned() {
                            {
                                let name = category_name(&c);
                                let selected = category() == c;
                                rsx! {
                                    button {
                                        class: if selected {
                                            "rounded-full bg-purple-400 px-5 py-2 font-semibold text-slate-900"
                                        } else {
                                            "rounded-full border border-slate-600 px-5 py-2 text-slate-300 transition hover:border-purple-300"
                                        },
                                        onclick: move |_| {
                                            category.set(c.clone());
                                            phase.set(Phase::Idle);
                                            reel.set(String::new());
                                            copied.set(false);
                                        },
                                        "{name}"
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // 抽奖舞台
            div { class: "flex min-h-48 w-full items-center justify-center rounded-3xl border border-slate-700/60 bg-slate-900/60 p-8 shadow-2xl",
                match phase() {
                    Phase::Rolling => rsx! {
                        p { class: "animate-pulse text-xl text-slate-300 blur-[1px] sm:text-2xl", "{reel}" }
                    },
                    Phase::Done(d) => rsx! {
                        div { class: "reveal-pop flex flex-col items-center gap-4",
                            div { class: "flex gap-2 text-xs",
                                span { class: "rounded-full bg-purple-500/20 px-3 py-1 text-purple-300", "{category_name(&d.question.category)}" }
                                span { class: "rounded-full bg-amber-400/20 px-3 py-1 text-amber-300", "{level_name(d.question.level)}" }
                            }
                            p { class: "text-2xl font-semibold leading-relaxed", "{d.question.question}" }
                        }
                    },
                    Phase::Idle => rsx! {
                        p { class: "text-slate-500", "🎲 准备好了吗？" }
                    },
                }
            }

            div { class: "flex flex-wrap justify-center gap-4",
                button {
                    class: "rounded-full bg-amber-400 px-8 py-3 text-lg font-bold text-slate-900 shadow-lg transition hover:bg-amber-300 disabled:opacity-50",
                    disabled: matches!(phase(), Phase::Rolling),
                    onclick: on_draw,
                    if matches!(phase(), Phase::Done(_)) { "再抽一次" } else { "抽问题" }
                }
                if let Phase::Done(d) = phase() {
                    button {
                        class: "rounded-full border border-slate-500 px-8 py-3 text-lg text-slate-200 transition hover:border-amber-300",
                        onclick: move |_| {
                            let url = d.share_url.clone();
                            // clipboard API 需要安全上下文；QQ 内置浏览器等场景回退 execCommand。
                            let _ = document::eval(&format!(
                                "(() => {{ const u = {url:?}; const fb = () => {{ const t = document.createElement('textarea'); t.value = u; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }}; if (navigator.clipboard) {{ navigator.clipboard.writeText(u).catch(fb); }} else {{ fb(); }} }})();"
                            ));
                            copied.set(true);
                        },
                        "复制链接分享"
                    }
                }
            }
            if copied() {
                p { class: "text-sm text-emerald-400", "链接已复制，去 QQ 群里贴吧！" }
            }
        }
    }
}
