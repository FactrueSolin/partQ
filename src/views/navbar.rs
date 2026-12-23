use crate::Route;
use dioxus::prelude::*;

/// 共享布局：品牌头部 + 内容出口。深色派对氛围，布局用 Tailwind 工具类。
#[component]
pub fn Navbar() -> Element {
    rsx! {
        div { class: "min-h-screen bg-gradient-to-br from-indigo-950 via-purple-950 to-slate-950 text-slate-100",
            header { class: "mx-auto flex max-w-3xl items-center justify-between px-6 py-5",
                Link { to: Route::Home {}, class: "text-2xl font-bold tracking-wide",
                    span { class: "text-amber-300", "part" }
                    "Q"
                }
                span { class: "text-sm text-slate-400", "抽一题，热全场" }
            }
            main { class: "mx-auto max-w-3xl px-6 pb-16",
                Outlet::<Route> {}
            }
        }
    }
}
