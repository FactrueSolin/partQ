use dioxus::prelude::*;

use views::{Home, Navbar, QuestionPage};

/// 问题数据模型与 CSV 加载。
mod data;
/// Server functions（抽题 / 分享页数据）。
mod server;
/// 页面视图。
mod views;

/// 一期只有两个路由：抽奖页与问题分享页（QQ 卡片落地页）。
#[derive(Debug, Clone, Routable, PartialEq)]
#[rustfmt::skip]
enum Route {
    #[layout(Navbar)]
        #[route("/")]
        Home {},
        #[route("/q/:id")]
        QuestionPage { id: u32 },
}

const FAVICON: Asset = asset!("/assets/favicon.ico");
const MAIN_CSS: Asset = asset!("/assets/styling/main.css");
const TAILWIND_CSS: Asset = asset!("/assets/tailwind.css");

fn main() {
    dioxus::launch(App);
}

#[component]
fn App() -> Element {
    rsx! {
        document::Link { rel: "icon", href: FAVICON }
        document::Link { rel: "stylesheet", href: MAIN_CSS }
        document::Link { rel: "stylesheet", href: TAILWIND_CSS }
        Router::<Route> {}
    }
}
