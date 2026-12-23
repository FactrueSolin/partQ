# partQ 一期方案：聚会问题抽奖 + QQ 群分享

> 状态：**已实现，服务端验证通过**；2026-12-23 技术栈已迁移至 Next.js（见 [nextjs-migration-plan.md](nextjs-migration-plan.md)），本文档的产品规格与决策记录仍有效。方案讨论与确认日期：2026-12-23（FactrueSolin 逐条确认）；落地记录见 §8。
> 关联文档：[QQ 群链接渲染规则](qq-link-rendering.md)、问题源 `resources/聚会话题分级清单.md`。

## 1. 目标与范围

- 核心页面只有一个：**聚会问题抽奖页**；另有一个**问题分享落地页**（QQ 卡片入口）。
- 第一期只做聚会问题，共 **90 条**（初级 75 + 中级 15，高级预留为空）。
- 数据模型预留多场景（情侣 `couple` / 兄弟 `bros`）与三级难度，但 **UI 数据驱动**：没有数据的类型/等级一律不显示，做好后自动出现。
- 第一期明确不做：防重复抽取、题干文案定制列、CSV 热更新、每题独立封面、用户系统。

## 2. 数据标准化

### 2.1 去重（已确认）

- 初级 #15「你收到过的最糟糕的建议是什么？」与 #59「别人给过你的最糟的建议是什么？」为同一题：**合并为一条，保留 #15 措辞**，归「热身」分组。
- Markdown 源文件同步修改：删除 #59，「派对问答」后续编号 60–76 重排为 59–75，小节标题「初级（76 条）」改为「初级（75 条）」。
- #16「浏览器最尴尬搜索」与 #70「搜过最蠢的东西」角度不同，保留。
- 最终 90 条：初级 75 条（id 1–75）、中级 15 条（id 76–90）。

### 2.2 CSV Schema：`resources/question.csv`

UTF-8、带表头、标准 CSV 引号转义；生成与解析都用 `csv` crate，不手拼字符串。

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | ✅ | 全局递增整数（1–90）。**只增、不改、不复用**；新题（含未来情侣/兄弟题）接最大号继续排。URL 为 `/q/{id}` |
| `category` | ✅ | 场景代码：`party`（聚会）；预留 `couple`（情侣）、`bros`（兄弟）。存代码，中文显示名在代码里映射 |
| `level` | ✅ | `1/2/3` = 初级/中级/高级。空池等级不在 UI 渲染 |
| `question` | ✅ | 题干原文 |
| `topic` | 可空 | 子分组：热身/破冰/闲聊/派对问答；中级留空。第一期不做 UI 筛选，仅保留数据 |
| `added_at` | ✅ | 入库日期（ISO `YYYY-MM-DD`），首批统一 `2026-12-23` |
| `updated_at` | 可空 | 题干修改日期，初始留空。**非空时分享链接自动附加 `?v={updated_at}`**，利用腾讯按完整 URL 键控缓存的规则绕开旧卡片 |

示例行：

```csv
id,category,level,question,topic,added_at,updated_at
1,party,1,你被人叫过最沙雕的外号是什么？,热身,2026-12-23,
76,party,2,"你对我的第一印象是什么？要绝对、残酷的诚实。",,2026-12-23,
```

刻意不加的字段：`share_title`/`share_summary`（卡片文案由服务端按模板自动生成，每题独立，见 §4）、`enabled` 等管理列（静态精选数据，删行即下线）。

**CSV 是运行时唯一数据源**；原 Markdown 保留为参考文档。

### 2.3 加载方式（方案 A，已确认）

- `include_str!("../resources/question.csv")` 编译期嵌入，启动时解析一次进内存（`OnceLock` 索引）。
- 好处：`dx build` 产物无需额外携带 resources 目录，无部署路径问题。代价：改 CSV 需重新编译（第一期数据不热更，可接受）。
- 新增依赖：`csv`（解析）、`rand`（服务端随机抽题）。
- 标准化校验：90 行、ID 唯一且递增、category/level 枚举合法、必填列非空、日期格式合法。

## 3. 路由与页面

### 3.1 `/` 抽奖页（核心页面）

- **筛选数据驱动**：选项直接从 CSV 实际存在的 category/level 生成。第一期界面只有「初级 / 中级」等级单选（默认初级）；只有聚会一类时**类型筛选整个隐藏**，高级空池不渲染。
- **抽奖动画**：老虎机式——题干快速滚动 → 逐渐减速 → 定格揭晓，约 1.5–2s；纯 CSS/Tailwind + 计时器，不引动画库。
- **结果卡片**：题干大字 + 等级/类型徽章 + 两个按钮：
  - 「复制链接分享」：复制该题 `{PUBLIC_BASE_URL}/q/{id}` 绝对 URL（`updated_at` 非空时带 `?v=`）；
  - 「再抽一次」。
- **纯随机**，不做会话防重复（已确认）。
- Server function：`draw_question(category, level) -> Question`。

### 3.2 `/q/:id` 问题分享页（QQ 落地页）

- Server function：`get_question(id) -> Option<Question>`；页面用 `use_server_future` 加载，保证首屏 SSR HTML 即含数据与 meta。
- 正文：题干大字 + 等级/类型徽章 + 「我也要抽一个」按钮引流回 `/`。
- 无效 ID → 友好 404 页，meta 回退站点默认卡片。
- 移除脚手架的 Blog 示例路由。

## 4. QQ 分享卡片规范（对照 qq-link-rendering.md）

**硬性要求：meta 必须服务端直出在首屏 HTML 里**（爬虫不认 JS 注入）。实现后用 `curl` 抓 SSR HTML 验证，作为硬验收项。

每题独立生成，itemprop + OG 双配：

| 卡片字段 | 内容规则 |
|---|---|
| 标题（`itemprop="name"` / `og:title` / `<title>`） | **题干本身**：去掉括号注释，≤30 字截断兜底（≥4 字天然满足）。目标：群友不点开链接也能在卡片上读到题 |
| 摘要（`itemprop="description"` / `og:description` / `meta description`） | 完整题干开头 + 「聚会 · 初级｜点开回答，或抽一道属于你的题」（≥10 字满足） |
| 封面（`itemprop="image"` / `og:image`） | 生成的 **1200×630 通用封面 PNG**（partQ 品牌字 + 聚会氛围文案，方案 B 已确认），放 assets 由 dx 托管；绝对 URL、https、无防盗链。第一期所有题共用，后续可按类型/等级扩展 |
| `og:url` | 与实际地址一致：`{PUBLIC_BASE_URL}/q/{id}`（含 `?v=` 时一并带上） |

模板（参考 docs §2.4）：

```html
<title>{题干} - partQ</title>
<meta name="description" content="{摘要}">
<meta itemprop="name" content="{题干}">
<meta name="description" itemprop="description" content="{摘要}">
<meta itemprop="image" content="{PUBLIC_BASE_URL}/assets/share-cover.png">
<meta property="og:title" content="{题干}">
<meta property="og:description" content="{摘要}">
<meta property="og:image" content="{PUBLIC_BASE_URL}/assets/share-cover.png">
<meta property="og:type" content="website">
<meta property="og:url" content="{PUBLIC_BASE_URL}/q/{id}">
```

**基础 URL 配置**：环境变量 `PUBLIC_BASE_URL`，默认 `https://partq.cd.actrue.cn`（预期域名，开发完成后绑定）。`og:url` 与「复制链接」共用这一配置；本地联调可临时覆盖为 `http://localhost:28080`。

**缓存与上线注意**：

- 腾讯侧缓存约 ≥1 天刷新；老的强制刷接口已失效（docs 实测），改题靠 `?v={updated_at}` 生成新缓存键。
- localhost 抓不到，QQ 卡片实测只能在公网域名绑定后进行。
- 上线验证按 docs §6：`urlsec.qq.com` 自查域名 → 小号在群里发链接实测卡片（发送者本人可能看不到）。

分享闭环：

```mermaid
flowchart TD
    A["抽奖页抽中一题"] --> B["复制 /q/17 链接发 QQ 群"]
    B --> C["腾讯爬虫抓取 SSR meta（题干即标题）"]
    C --> D["群卡片直接显示这道题，不点开也能读"]
    D --> E["群友点开进入问题页"]
    E --> F["回答互动 / 我也要抽一个，回到抽奖页"]
```

## 5. 执行顺序与验收

1. **数据标准化**：md 删重排号 → 脚本解析生成 `resources/question.csv` → 校验（90 行、ID 唯一递增、枚举合法、时间列齐全）。
2. **数据层**：加 `csv`/`rand` 依赖；`include_str!` 嵌入 + 启动解析进内存；server functions `draw_question` / `get_question`。
3. **两个路由**：`/` 抽奖页（数据驱动筛选、老虎机动画、结果卡片 + 复制/再抽）；`/q/:id` 分享页（SSR meta + 404 兜底）；移除 Blog 示例。
4. **封面 PNG 生成 + `PUBLIC_BASE_URL` 配置**。
5. **验证**：`dx serve --port 28080` 跑通抽奖全流程；`curl` 抓 `/q/{id}` SSR HTML 确认 itemprop/OG meta 在首屏 HTML 中（硬验收项）。

QQ 群卡片真实效果实测留到域名绑定后（见 §4）。

## 6. 决策记录（2026-12-23，均由 FactrueSolin 确认）

| 决策点 | 结论 |
|---|---|
| 重复题 | #15/#59 合并保留 #15，CSV 与 md 同步删重，共 90 条 |
| CSV 元数据 | 增加 `added_at` / `updated_at` 两列 |
| ID 方案 | 纯数字全局递增（不用 `p001` 前缀），只增不改不复用 |
| 分享卡片 | 每题独立 meta，标题即题干，群友不点开也能读题 |
| 未做好的功能 | 直接隐藏（数据驱动渲染），不做「敬请期待」禁用态 |
| 抽奖动画 | 老虎机滚动式 |
| 防重复抽取 | 第一期不做，纯随机 |
| 封面图 | 方案 B：生成一张通用 PNG |
| 域名 | 预期 `partq.cd.actrue.cn`，开发完成后绑定；`PUBLIC_BASE_URL` 可配置 |
| CSV 加载 | 方案 A：`include_str!` 编译期嵌入 |

## 7. 后续扩展（第一期不做）

- 情侣/兄弟问题包、高级问题：数据进 CSV 后 UI 自动出现对应筛选项。
- 按类型/等级区分封面图。
- 会话防重复 / 抽取历史。
- CSV 运行时热更新（改为启动读磁盘文件）。
- 个别题的 `share_title` / `share_summary` 覆盖列。

## 8. 落地记录（2026-12-23）

### 已实现

- 数据：`resources/question.csv` 90 行（id 1–90，初级 75 / 中级 15）；md 同步删重排号；校验通过（行数、ID 唯一递增、枚举、时间列）。
- 依赖：`csv`/`rand` 放在非 wasm 目标依赖（rand 的 getrandom 在 wasm 上会 compile_error）；新增 `futures-timer`（动画计时）、`serde`。
- 代码：`src/data.rs`（模型 + 内存仓库）、`src/server.rs`（get_filters / list_questions / draw_question / get_share_page）、`src/views/{home,question,navbar}.rs`；移除 Blog 示例与 `components/`。
- 封面：`assets/share-cover.png`（1200×630，System.Drawing 生成）。
- README 更新为项目文档。

### 已验证（实际运行）

- 双目标 `cargo check`（server / wasm32-unknown-unknown）0 错误 0 警告。
- `dx serve --port 28080` 运行中，curl 验证：
  - `/q/1`、`/q/76` SSR HTML 直出 itemprop + OG meta，标题即题干，`og:url` 指向 `https://partq.cd.actrue.cn/q/{id}`；
  - 封面资源 200 `image/png`；
  - `/` 只渲染初级/中级（高级/情侣/兄弟隐藏，数据驱动生效）；
  - `GET /api/filters`、`POST /api/draw` 返回正确 JSON（含 share_url）；
  - `/q/999` 友好 404 + 站点默认卡片。

### 修复记录

- 2026-12-23 03:54 用户实测：点击「抽问题」panic `time not implemented on this platform`。根因：`futures-timer` 的 wasm 后端 gated 在 `wasm-bindgen` feature（默认不开），wasm 上回退到 native 实现调用 `Instant::now()`。修复：`futures-timer = { version = "3.0", features = ["wasm-bindgen"] }`，wasm 侧改走 `gloo_timers::TimeoutFuture`（浏览器 setTimeout）。双目标 check 通过，新 bundle 的 JS glue 已含 setTimeout 导入。
- dx 0.7.12 watcher 备注：仅改 Cargo.toml 不触发全量重建（touch src 只走 hotreload）；依赖/feature 变更后需重启 `dx serve`。
- 2026-12-23 晚：用户要求 `--addr 0.0.0.0` 公网访问，所有请求挂起。对照实验定位为 **dx 0.7.12 上游 bug**：devserver 把 `--addr` 同时用作上游连接地址，Windows 的 connect() 到 0.0.0.0 无效；app 子进程（dx 重命名为 `server-*.exe`、随机端口）本身健康（直连 200，含 IP=0.0.0.0 与 devserver 环境变量对照）。绕过：`dx serve --port 28081`（localhost）+ `tools/tcp-forward.rs` 转发 `0.0.0.0:28080 → 127.0.0.1:28081`。已验证 localhost 与局域网 IP 的 :28080 均 200，SSR meta 与 draw API 正常。

### 未跑 / 待办

- 浏览器点击实测：用户已实测发现上述 panic 并修复；修复后待用户硬刷新复测（动画、复制按钮、筛选切换）。
- QQ 群卡片实测：待域名 `partq.cd.actrue.cn` 绑定公网后，按 `docs/qq-link-rendering.md` §6 执行（urlsec 自查 + 小号发群）。
- 跨机器访问未从另一台设备实测：取决于 Windows 防火墙入站规则与路由器端口映射（需放行 28080）。
- 转发器是 dx 上游 bug 的绕过：可向上游报 issue 或升级 dx 后移除（届时恢复 `dx serve --port 28080 --addr 0.0.0.0`）。
- 环境备注：开发时 28080 被一个跑在其它检出的旧 `dx serve`（PID 51900）占用，已停掉并由本工作树接管；dx 0.7.12 对 dioxus 0.7.10 有非致命版本警告，构建与运行均正常。
