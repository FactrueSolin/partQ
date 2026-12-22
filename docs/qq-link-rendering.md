# QQ 群链接渲染规则

> 调查日期：2026-12-23。腾讯官方从未公开这套规则，本文档由内部规范文档、站长社区实践与实测拼合而成，各条结论的置信度在文末标注。

## 1. 机制概述

在 QQ 群/私聊里以纯文本形式发送 URL 后，QQ 会生成一张“分享卡片”（老版本称 XML 卡片，`serviceID=146` 结构：封面图 + 标题 + 摘要）。

数据来源：**腾讯爬虫抓取页面并提取元信息**，结果缓存在腾讯侧（CDN），各客户端从缓存读取渲染。

## 2. 元数据提取规则（核心）

### 2.1 抓取优先级

QQ 优先读取 **itemprop 系列 meta 标签**，读不到再回退到 `<title>` 和页面第一张图片：

| 字段 | 首选标签 | 回退 |
|---|---|---|
| 标题 | `<meta itemprop="name" content="...">` | `<title>` 标签 |
| 描述 | `<meta name="description" itemprop="description" content="...">`（也有写作 `name="Description"` 大写 D 的） | meta description / 正文截取 |
| 封面图 | `<meta itemprop="image" content="...">` | 页面中第一张图片 |

### 2.2 字段长度门槛

一份 PC 端 QQ 客户端分享规范（内部文档，活动专题类页面适用）给出明确要求：

```html
<meta itemprop="name" content="标题：必填 长度至少为4" />
<meta itemprop="description" content="摘要：必填 长度至少为10" />
<meta itemprop="image" content="图片地址：可为空" />
```

即：**标题 ≥4 字、摘要 ≥10 字、图片可空**（空图/抓不到图会退化成纯文字样式）。

### 2.3 OG 标签兼容性

2024 年后的实践确认 QQ 也读 Open Graph 标签，且**两套一起配最稳**（不同平台优先级不同）：

```html
<meta content="标题" itemprop="name" property="og:title">
<meta content="描述" property="og:description">
<meta content="图片" itemprop="image" property="og:image">
<!-- QQ 专用描述 -->
<meta content="QQ描述" itemprop="description" name="Description">
```

### 2.4 推荐模板（一次配齐，全平台通用）

```html
<head>
  <title>页面标题 - 网站名</title>
  <meta name="description" content="页面摘要">
  <!-- QQ/微信卡片 -->
  <meta itemprop="name" content="卡片标题（≥4字）">
  <meta name="description" itemprop="description" content="卡片摘要（≥10字）">
  <meta itemprop="image" content="https://example.com/cover.jpg">
  <!-- OG（兜底+其他平台） -->
  <meta property="og:title" content="卡片标题">
  <meta property="og:description" content="卡片摘要">
  <meta property="og:image" content="https://example.com/cover.jpg">
  <meta property="og:type" content="website">
  <meta property="og:url" content="https://example.com/page">
</head>
```

注意事项：

- meta 标签必须**服务端直接输出在 HTML 里**，不要依赖前端 JS 注入（爬虫对 JS 渲染的支持无公开证据，服务端输出最保险）；
- 每个页面按当前页内容独立输出（`og:url` 与实际地址一致），避免内页全部继承首页卡片。

## 3. 图片规则

- 必须是**绝对 URL**，公网可直接访问，**不能有防盗链/登录限制**（抓取器 403 = 无图）；
- 格式 jpg/png；社区建议约 200×200 起步，“太大可能读取比较慢”；较新的来源建议横版、宽 ≥600px 以兼容裁切；
- 标题/描述都有长度限制，客户端会再截断一次，写太长无效；
- 换图时建议改文件名或加版本参数——腾讯按 URL 缓存，同名换图可能长时间不更新。

## 4. 缓存规则

- 腾讯侧有 CDN 缓存，**改 meta 后不会立即生效，社区经验约需 1 天以上**；
- 传统上可用官方抓取接口强制刷新并验证：

  ```
  https://sns.qzone.qq.com/cgi-bin/qzshare/cgi_qzshareget_urlinfo?url=<你的URL>
  ```

  返回 JSONP，含 `title` / `summary` / `pics`（多张候选图，`|` 分隔）/ `site` 等字段；

- ⚠️ **实测（2026-12-23）：该接口对匿名请求已全部返回空数据**——测试了 bilibili、miwap.com、buleng.xyz、sxlog.com 等多个站点（含/不含 UA、不同参数编码），一律返回空 `pics`/`title`（仅回显 URL）。接口可能已失效或需要登录态。**“刷接口强制更新”这一老办法目前不可靠**；
- 缓存按完整 URL 键控：给 URL 加随机 query 参数可生成新的缓存记录（社区观察到的绕缓存技巧）。

## 5. 域名与安全限制

1. **腾讯网址安全审查**：被[腾讯网址安全中心](https://urlsec.qq.com)标记的域名，在 QQ 内会显示“该网页存在安全风险，是否继续访问？”或“安全性未知/?图标”，卡片渲染也会受影响。
   - 自查：`urlsec.qq.com/check.html`
   - 申诉：`urlsec.qq.com/complain.html` 或微信公众号“腾讯安全反诈骗实验室”；
2. **域名后缀**：2018–2021 年的社区报告称部分后缀（如 `.sb` 等未备案小后缀）不生成卡片，“已知支持的 .com .cn”——**这是过时轶事，未在当前版本验证**，新域名建议先自查拦截状态；
3. **页面质量**：页面内有长时间加载不出的外部资源（图片/CSS/JS）会导致不生成卡片；
4. **旧版本行为**（可能已过时）：有报告称卡片只在手机 QQ/TIM 生效、发送者本人看不到卡片只有接收者能看到；当前版本建议双开账号实测。

## 6. 验证方法（操作清单）

1. 页面 `<head>` 按 2.4 模板配齐 itemprop + OG 标签（服务端渲染）；
2. 封面图放 CDN，确认无防盗链、https、可公网访问；
3. 去 `urlsec.qq.com/check.html` 确认域名未被标记；
4. 用**另一个 QQ 账号**（或小号）在群里发链接实测卡片效果——自己的账号可能看不到；
5. 改标签后等待 ≥1 天让腾讯缓存刷新；
6. 若卡片长期不出，优先排查：外部资源加载超时 → 图片防盗链 → 域名被拦截。

## 7. 机器人场景的替代方案

如果是**用机器人往群里发链接**，QQ 开放平台有官方卡片 API，不依赖爬虫抓取，渲染完全可控：

- `msg_type=8` 图文卡片：`title`（1~50 字）/ `description`（1~200 字）/ `url` / `pic_url` 均必填，且必须为 https、长度 ≤1024；
- 官方文档：https://bot.q.qq.com/wiki/develop/api-v2/server-inter/message/type/card.html

普通用户手发链接则只能走上面的 meta 规则。

## 8. 参考来源

- 自定义在QQ发网址显示网站卡片内容：https://cloud.tencent.com.cn/developer/article/1858454
- 自定义QQ内发博客显示的卡片内容：https://cloud.tencent.com/developer/article/2234210
- QQ发网址显示卡片效果：https://www.qfya.com/613.html
- typecho实现QQ卡片链接教程：https://www.ruletree.club/archives/1094/
- 让博客链接通过QQ发送时显示为卡片：https://www.wnark.com/archives/17.html
- QQ 强制生成卡片式链接：https://lruihao.cn/posts/qqxml/
- QQ微信等分享链接时系统提取的标题和图片：https://blog.p2hp.com/archives/7137
- 网页让软件识别的小卡片（OG+itemprop 混配，2024）：https://cloud.tencent.com/developer/article/2447350
- PC端QQ客户端分享规范（内部文档）：https://lijiawen.cn/frontend/spec/pc/share.html
- 网站遭腾讯QQ/微信拦截的申诉攻略（2025）：https://blog.jiclub.site/2025/web-intercept
- 网站被QQ拦截怎么申诉：https://www.boce.com/news/3999.html
- qq_xml_ip（缓存键控/UA 观察）：https://github.com/Y5neKO/qq_xml_ip
- QQ 机器人图文卡片文档：https://bot.q.qq.com/wiki/develop/api-v2/server-inter/message/type/card.html

## 9. 置信度说明

| 结论 | 置信度 |
|---|---|
| itemprop 标签规则、图片要求、缓存延迟 | 高（多篇独立站长文章交叉验证） |
| 字段长度门槛（≥4/≥10 字） | 中（单一内部文档） |
| “抓取接口已失效” | 实测结论（2026-12-23，匿名请求） |
| 域名后缀限制、发送者看不到卡片 | 低（过时社区报告，未复现） |
