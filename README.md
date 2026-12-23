# partQ

「抽问题活跃气氛」的网页应用：聚会时大家打开网页，随机抽取聚会问题。第一期专注聚会问题，数据模型预留情侣/兄弟等多场景扩展。

## 开发

仅本机访问（标准命令）：

```sh
dx serve --port 28080
```

**公网/局域网访问（Windows）**：dx 0.7.12 的 devserver 在 `--addr 0.0.0.0` 时会把该地址同时用作上游连接地址，Windows 上 connect 到 0.0.0.0 无效，导致所有请求挂起（上游 bug，详见 `docs/phase1-plan.md` §8）。绕过方式：dx 跑 28081，TCP 转发器占用 0.0.0.0:28080：

```sh
dx serve --port 28081 --open false
rustc -O tools/tcp-forward.rs -o target/tcp-forward.exe   # 首次
./target/tcp-forward.exe 0.0.0.0:28080 127.0.0.1:28081
```

两种模式下对外访问地址都是 http://localhost:28080 （公网模式另含 http://<局域网IP>:28080）。跨机器访问还需 Windows 防火墙入站规则/路由器端口映射放行 28080。

## 页面

- `/` 抽奖页：数据驱动的等级筛选 + 老虎机抽奖动画 + 结果卡片（复制分享链接 / 再抽一次）。
- `/q/:id` 问题分享页：QQ 群卡片落地页，SSR 直出 itemprop + OG meta，卡片标题即题干，群友不点开也能读题。

## 数据

- 运行时唯一数据源：`resources/question.csv`（90 题：初级 75 / 中级 15），`include_str!` 编译期嵌入，服务端启动时解析一次。
- 字段与 ID 规则见 `docs/phase1-plan.md`；题目参考源 `resources/聚会话题分级清单.md`。
- 加题：CSV 追加行，id 接最大号继续排（只增、不改、不复用），填 `added_at`。
- 改题：填 `updated_at`，分享链接自动带 `?v=` 绕开腾讯按 URL 键控的旧卡片缓存。

## 配置

- `PUBLIC_BASE_URL`：公网基础 URL（默认 `https://partq.cd.actrue.cn`），用于 `og:url` 与分享链接；本地联调可用环境变量覆盖。

## 文档

- `docs/phase1-plan.md`：一期方案与决策记录。
- `docs/qq-link-rendering.md`：QQ 群链接卡片渲染规则调查。
