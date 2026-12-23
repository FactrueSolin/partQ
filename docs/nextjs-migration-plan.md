# partQ 技术迁移方案：Rust/Dioxus → Next.js

> 状态：**已确认并开始实施**。起草日期：2026-12-23；决策确认：2026-12-23（FactrueSolin：本地部署、保留全部 4 个 API 端点）。
> 前提（用户确认）：完全放弃 Rust 技术栈，迁移到 Next.js；**功能对齐是唯一目标**，项目中没有必须依赖 Rust 特性才能完成的功能。
> 关联文档：[一期方案](phase1-plan.md)（产品规格与决策记录，继续有效）、[QQ 卡片渲染规则](qq-link-rendering.md)（平台规则，与技术栈无关）。

## 1. 现状盘点（迁移基线）

对现有代码逐项盘点后确认：全部功能 = CSV 解析 + 内存索引 + 随机抽取 + 字符串处理 + SSR meta + 浏览器定时器/剪贴板，均为 Node/React 标准能力，**无 Rust 专属依赖**。

| 模块 | 现状 | 来源 |
|---|---|---|
| 路由 | `/` 抽奖页、`/q/:id` 分享页（id 为 u32），共享 Navbar 布局 | `src/main.rs`、`src/views/` |
| 服务端接口 | `GET /api/filters`、`GET /api/questions?category&level`、`POST /api/draw`、`GET /api/share/:id` | `src/server.rs` |
| 数据 | `resources/question.csv`（90 题：初级 75 / 中级 15），`include_str!` 编译期嵌入，启动解析一次进内存（`OnceLock`） | `src/data.rs` |
| 分享逻辑 | `card_title`（去括号注释、30 字截断）、`share_url`（`updated_at` 非空附 `?v=`）、场景/等级显示名映射 | `src/data.rs` |
| SSR meta | itemprop + OG 双配，**必须首屏 HTML 直出**（QQ 爬虫不认 JS 注入，硬验收项） | `src/views/{home,question}.rs` |
| 抽奖交互 | Idle/Rolling/Done 状态机；老虎机 18 帧减速动画（≈1.8s）；复制分享（clipboard + execCommand 回退）；数据驱动筛选 | `src/views/home.rs` |
| 样式 | Tailwind v4 工具类 + `main.css`（reveal-pop 动画、字体平滑） | `tailwind.css`、`assets/styling/main.css` |
| 静态资源 | `favicon.ico`、`share-cover.png`（1200×630 通用封面） | `assets/` |
| 配置 | `PUBLIC_BASE_URL` 环境变量，默认 `https://partq.cd.actrue.cn` | `src/data.rs` |
| 开发约定 | 端口 28080；dx `--addr` 上游 bug 用 `tools/tcp-forward.rs` 绕过 | `AGENTS.md`、README |

## 2. 目标技术栈

| 项 | 选择 | 理由 |
|---|---|---|
| 框架 | **Next.js 16.5.x**（App Router，当前稳定版 16.5.3，2026-12-17） | SSR/`generateMetadata` 原生满足 QQ 卡片硬要求；16.5.2 起含安全修复，不低于此版本 |
| 语言 | TypeScript 5 + React 19（Next 16 内置） | 类型对齐 serde 结构体；React 19 支持 `<meta>` 提升进 `<head>`（itemprop 标签所需） |
| 样式 | **Tailwind CSS v4**（`@tailwindcss/postcss`） | 与现项目同一大版本，工具类 1:1 平移，视觉零差异 |
| 运行时 | Node 22（本机已装 v22.21.0）+ npm（已装 11.6.1） | 满足 Next 16 要求（≥20.9），零新增环境 |
| CSV 解析 | `csv-parse`（仅构建脚本用） | 对应 Rust `csv` crate；不手拼字符串（沿用一期决策） |
| 动画 | 原生 setTimeout + CSS keyframes | 沿用一期决策：不引动画库 |

不引入：ORM/数据库（数据仍是静态 CSV）、状态管理库、动画库、UI 组件库。依赖面保持最小。

## 3. 架构映射

| Rust/Dioxus | Next.js | 说明 |
|---|---|---|
| `Route` enum + `#[layout(Navbar)]` | `app/layout.tsx` + `app/page.tsx` + `app/q/[id]/page.tsx` | 路由与 URL 完全不变 |
| `Navbar` 组件 | `app/layout.tsx` | 渐变背景、品牌头部、max-w-3xl 容器原样平移 |
| `Home`（页面壳） | `app/page.tsx`（Server Component） | SSR 直出筛选选项 + 初始题池 + meta |
| `Home`（交互部分） | `components/DrawStage.tsx`（`'use client'`） | 状态机、动画、复制、筛选切换 |
| `QuestionPage` | `app/q/[id]/page.tsx`（Server Component） | `generateMetadata` + JSX itemprop meta，SSR 直出 |
| `use_server_future` | Server Component 直接调 `lib` | 首屏数据随 HTML 下发，无客户端往返 |
| 4 个 server function | `app/api/**/route.ts`（Route Handler） | **路径、方法、JSON 结构全部保持不变**（见 §6.4） |
| `include_str!` + `OnceLock` | 构建期生成 JSON + 模块级 import | 语义等价：编译期嵌入、改 CSV 需重新构建（见 §4-D2） |
| `rand::thread_rng().choose` | 服务端 `Math.random` | 纯随机、不做防重复（一期决策不变） |
| `document::eval` 剪贴板 | TS 函数（clipboard API + execCommand 回退） | 逻辑逐行平移，兼容 QQ 内置浏览器 |
| `futures_timer::Delay` | `setTimeout` Promise 封装 | 动画参数逐帧一致（见 §6.2） |
| `Link` / `Outlet` | `next/link` / children | 客户端导航行为一致 |
| `asset!` 管线 | `public/` 静态目录 | 封面保持 `/assets/share-cover.png` 路径（见 §4-D6） |
| `PUBLIC_BASE_URL` | 同名服务端环境变量 | 仅服务端读取（meta/分享链接），不加 `NEXT_PUBLIC_` 前缀 |
| `tools/tcp-forward.rs` | **删除，无需替代** | Next dev/start 默认监听 0.0.0.0，dx 上游 bug 不复存在 |

## 4. 关键设计决策

### D1 渲染模式：两个页面都是 Server Component（硬要求）

QQ 卡片依赖首屏 HTML 里的 meta（`qq-link-rendering.md` §2）。App Router 的 Server Component + `generateMetadata` 天然 SSR 直出，满足要求。

- 页面文件**不加** `'use client'`；交互全部隔离在 `DrawStage` 客户端组件里。
- itemprop 三件套（`itemprop="name"/"description"/"image"`）用 JSX `<meta itemProp=...>` 渲染（React 19 自动提升进 `<head>`，SSR 输出）；title/description/OG 走 `generateMetadata`。`generateMetadata` 的 `other` 字段只能生成 `name=` 形式，不适合 itemprop，故混用。
- **实施后必须 curl 验证首屏 HTML 含全部 meta**，这是迁移的第一验收门槛（同 phase1 §5）。

### D2 数据加载：构建期生成 JSON（对齐已确认的「方案 A」）

一期已确认「编译期嵌入 + 启动解析一次，改 CSV 需重新编译」。等价实现：

- `scripts/gen-questions.mjs`：用 `csv-parse/sync` 解析 `resources/question.csv`，执行与一期相同的标准化校验（90 行、ID 唯一递增、category/level 枚举合法、必填列非空、日期格式合法），输出 `src/data/questions.json`。校验失败即报错终止（对应 Rust 侧 `expect` panic）。
- 挂 `predev` / `prebuild` 钩子自动执行；生成物进 `.gitignore`，**CSV 仍是唯一数据源**，不产生第二份手工维护的数据。
- `lib/questions.ts`（`server-only`）import 该 JSON，模块级常量即内存索引（对应 `OnceLock`）。
- 语义与现状一致：改 CSV → 重启 dev / 重新 build 生效；「运行时热更新」仍列为一期之外的后续扩展。
- 备选（不采用）：运行时 `fs` 读磁盘。会改变已确认的加载语义，且 standalone 部署需额外携带 resources 目录——正是当初选方案 A 要避免的问题。

### D3 接口面：保留全部 4 个端点，契约不变

页面 SSR 数据直接调 `lib`（不自 fetch）；客户端交互走 `/api/questions`（筛选变化）与 `/api/draw`（抽题）。`/api/filters` 与 `/api/share/[id]` 保留，用于 curl 对齐验证与未来可能的独立客户端。成本极低，收益是「功能对齐」可以逐端点 diff 证明。

### D4 渲染动态性：两个页面 `force-dynamic`

`PUBLIC_BASE_URL` 现状是**运行时**环境变量（本地联调可覆盖）。为保留该语义，页面不静态预渲染（数据仅 90 行，动态渲染成本可忽略）。Route Handler 在 Next 15+ 默认不缓存，无需额外处理。

### D5 抽题流程：忠实平移现有时序

现有代码顺序是：置 Rolling → **await 抽题请求** → 播放 18 帧动画 → 揭晓。迁移按相同时序实现（总时长 = 网络耗时 + ≈1.8s）。「请求与动画并行」是可选优化，**本次不做**，对齐优先。

### D6 静态资源路径：封面保持 `/assets/share-cover.png`

放 `public/assets/share-cover.png`，og:image 模板与 phase1 §4 文档完全一致，零文档改动。favicon 用 `app/icon.ico` 约定（或 `public/assets/favicon.ico` + metadata.icons）。域名尚未绑定、QQ 卡片未上线实测，不存在旧缓存兼容问题。

### D7 部署：沿用自托管 Node（推荐）

`npm run build` + `next start -p 28080`（默认监听 0.0.0.0，局域网直连可用），前置现有反向代理绑定 `partq.cd.actrue.cn`。与当前运维模型一致，端口约定 28080 不变。Vercel 为可选替代（免运维），但改变部署模型且域名解析需调整，不作为默认。

### D8 仓库形态：Next.js 直接替换根目录

同一变更内删除全部 Rust 文件（`src/`、`Cargo.toml`、`Cargo.lock`、`Dioxus.toml`、`clippy.toml`、根 `tailwind.css`、`tools/`），保留 `resources/`、`docs/`，重写 README/AGENTS.md/.gitignore。Git 历史自然延续。

## 5. 目标目录结构

```
partQ/
├─ app/
│  ├─ layout.tsx              # Navbar 布局 + favicon + 全局默认 meta
│  ├─ page.tsx                # /：SSR 筛选+初始题池+meta → DrawStage
│  ├─ icon.ico                # favicon
│  ├─ globals.css             # @import "tailwindcss" + reveal-pop + 字体平滑
│  ├─ q/[id]/page.tsx         # 分享页：generateMetadata + itemprop JSX
│  └─ api/
│     ├─ filters/route.ts     # GET  → Filters
│     ├─ questions/route.ts   # GET  → Question[]
│     ├─ draw/route.ts        # POST → DrawResult | null
│     └─ share/[id]/route.ts  # GET  → SharePage
├─ components/
│  └─ DrawStage.tsx           # 'use client'：状态机/老虎机/复制/筛选
├─ lib/
│  ├─ types.ts                # Question/Filters/DrawResult/SharePage（字段名与 serde 一致）
│  └─ questions.ts            # server-only：数据索引 + card_title/share_url/显示名映射
├─ scripts/
│  └─ gen-questions.mjs       # CSV→JSON + 标准化校验（predev/prebuild）
├─ src/data/questions.json    # 生成物（gitignore）
├─ resources/                 # 不变：question.csv + 聚会话题分级清单.md
├─ public/assets/share-cover.png
├─ docs/                      # 保留 + 本文档
├─ package.json / next.config.ts / tsconfig.json / postcss.config.mjs
└─ README.md / AGENTS.md / .gitignore（更新）
```

## 6. 功能对齐规格（实施时逐条对照）

### 6.1 文案与 UI（逐字保留）

- Navbar：`part`（amber）+ `Q`，右侧「抽一题，热全场」；背景 `bg-gradient-to-br from-indigo-950 via-purple-950 to-slate-950`。
- 首页：h1「今天聊点什么？」；副标题「选好难度，抽一道问题，让聚会热起来。」；Idle 态「🎲 准备好了吗？」；按钮「抽问题」/「再抽一次」（Rolling 时禁用）、「复制链接分享」；复制成功提示「链接已复制，去 QQ 群里贴吧！」。
- 分享页：徽章（场景紫/等级黄）+ 题干 h1 + 「这道题来自 partQ 聚会问题包，轮到你了——」+ 「我也要抽一个」回首页。
- 无效 ID：HTTP 200 + 「这个问题不存在或已下线」/「链接可能失效了，去抽一道新的吧。」+「去抽问题」+ 站点默认卡片 meta（**保持现状，不改成真 404**）。非数字 id 同样走此兜底。
- 筛选：默认 party + 初级；等级按钮来自数据（空池不渲染）；**仅当场景 >1 时才显示场景筛选行**；切换筛选重置 phase/reel/copied。
- 结果卡片揭晓动画 `reveal-pop`（0.35s ease-out，scale 0.92→1 + translateY 10px→0）。

### 6.2 老虎机动画（参数逐帧一致）

- 18 帧；第 step 帧延时 `50 + step*6` ms（50→152ms 线性减速，合计 1818ms）。
- 滚动素材索引 `(step*7 + 3) % pool.length`；素材为当前筛选下全部题干。
- Rolling 态样式：`animate-pulse` + `blur-[1px]`；题池为空则跳过动画；抽题返回 null 回到 Idle。

### 6.3 分享 meta（模板与 phase1 §4 完全一致）

- `card_title`：按深度剥离全角/半角括号注释 → trim → 剥空则回退原文 → 超 30 字符截断加 `…`（按码点计数）。
- `share_url`：`{base}/q/{id}`，`updated_at` 非空时附 `?v={updated_at}`。**请求侧 query 不参与逻辑**（与现状一致，`?v=` 只用于生成分享链接绕腾讯缓存）。
- 分享页 description：`{题干}｜{场景名} · {等级名}，点开回答，或抽一道属于你的题。`；title：`{card_title} - partQ`。
- 首页/兜底 title：「partQ · 聚会问题抽奖」；description：「随机抽一道聚会问题，活跃气氛！」。
- itemprop（name/description/image）+ OG（title/description/image/type=website/url）双配；og:image = `{base}/assets/share-cover.png`；og:url 与实际分享地址一致（含 `?v=`）。
- 显示名映射：party→聚会、couple→情侣、bros→兄弟、其他→未知；1→初级、2→中级、3→高级、其他→未知。

### 6.4 API 契约（字段名与 serde 序列化一致）

| 端点 | 入参 | 返回 |
|---|---|---|
| `GET /api/filters` | — | `{categories: string[], levels: number[], base_url}`（去重排序，由数据生成） |
| `GET /api/questions?category=&level=` | query | `Question[]`（精确匹配筛选） |
| `POST /api/draw` | JSON `{category, level}` | `{question, share_url}` 或 `null`（空池） |
| `GET /api/share/:id` | path | `{question?, title, description, url, image}`（无效 id 返回默认卡片、question=null） |

`Question` 字段：`id, category, level, question, topic, added_at, updated_at`。

### 6.5 剪贴板

`navigator.clipboard.writeText` 优先，失败/不可用回退 textarea + `document.execCommand('copy')`（QQ 内置浏览器等非安全上下文）。与现有 `document::eval` 内联脚本逻辑一致。

## 7. 验收清单（对齐 phase1 §5/§8 的验证方式）

1. **SSR meta（硬验收）**：`curl /q/1`、`/q/76` 首屏 HTML 含全部 itemprop + OG + `<title>`，标题即题干（去括号、≤30 字），og:url 指向 `https://partq.cd.actrue.cn/q/{id}`；`/q/999` 友好兜底 + 默认卡片。
2. **API 对齐**：`GET /api/filters` 返回 `{categories:["party"], levels:[1,2], base_url}`；`/api/questions?category=party&level=1` 75 条、`level=2` 15 条；`POST /api/draw` 返回含 share_url 的结果，`level=3` 返回 null。与 Rust 版输出逐字段 diff。
3. **数据校验**：gen 脚本对 90 行 CSV 校验通过；故意构造坏 CSV 时构建失败。
4. **浏览器实测**：默认初级、场景行隐藏、动画 ≈1.8s 减速定格、结果卡片徽章、复制 + 提示、再抽一次、筛选切换重置。
5. **纯函数单测**（node:test，无框架）：card_title 括号剥离/空回退/30 字截断、share_url 的 `?v=` 分支、显示名映射。
6. **资源**：封面 200 `image/png`，绝对 https URL；favicon 正常。
7. **局域网**：`next start -p 28080` 后 localhost 与局域网 IP 均 200（无需转发器）。
8. QQ 群卡片真实效果实测仍待域名绑定（与迁移无关，沿用 phase1 待办）。

## 8. 执行步骤与工作量

| # | 步骤 | 预估 |
|---|---|---|
| 1 | 脚手架：package.json / next.config.ts / tsconfig / postcss / app 骨架 + Tailwind v4 + globals.css | 0.5h |
| 2 | 数据层：gen 脚本 + 校验 + lib/types + 纯函数单测 | 1h |
| 3 | 4 个 Route Handler | 0.5h |
| 4 | layout + 首页 SSR 壳 + DrawStage 客户端组件（状态机/动画/复制） | 1.5h |
| 5 | `/q/[id]` + generateMetadata + itemprop JSX | 0.5h |
| 6 | 删除 Rust 文件；更新 README / AGENTS.md / .gitignore；phase1-plan.md 加迁移备注 | 0.5h |
| 7 | 验证：build + start + curl 套件 + 浏览器走查 | 0.5–1h |

合计约 **5–6 小时**，可一次会话内完成；步骤 2/3 与 4/5 可并行委派。

## 9. 风险与注意事项

| 风险 | 应对 |
|---|---|
| itemprop meta 未进首屏 HTML（QQ 卡片失效） | React 19 meta 提升是文档化行为，但**以 curl 实测为准**；任何缺失先修复再继续（第一验收门槛） |
| Next 安全漏洞 | 锁定 ≥16.5.2（2026-12-15 安全修复），当前取 16.5.3 |
| Tailwind v4 类名变更（如 `bg-gradient-to-br` → `bg-linear-to-br`） | v4 保留旧名兼容，类名原样平移保证视觉一致；重命名列为后续可选清理 |
|  hydration 不一致 | DrawStage 初始状态确定（Idle/空 reel），渲染期不用随机数/时间 |
| 环境变量被构建期固化 | 页面 force-dynamic（D4），保留运行时覆盖 `PUBLIC_BASE_URL` 的联调语义 |
| CSV 改动忘记重新生成 | predev/prebuild 钩子自动执行；校验失败即终止 |
| Next 16 异步 request API（params/searchParams 为 Promise） | 实施细节，await 即可；本项目分享页不读请求 query，影响面小 |

## 10. 决策确认（2026-12-23，FactrueSolin）

1. **部署形态：本地部署**。自托管 Node：`next build` + `next start -p 28080`（默认监听 0.0.0.0，局域网直连可用），前置现有反向代理绑定 `partq.cd.actrue.cn`。不走 Vercel。
2. **接口面：保留全部 4 个 API 端点**（契约不变），页面 SSR 数据直调 `lib`。

其余细节（目录结构、构建期数据生成、封面路径、动画时序）均为对齐现状的确定性选择，按本方案实施。
