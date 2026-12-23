import type { Metadata } from "next";
import DrawStage from "@/components/DrawStage";
import { baseUrl, getFilters, listQuestions } from "@/lib/questions";

// PUBLIC_BASE_URL 是运行时环境变量（本地联调可覆盖），页面不静态预渲染（方案 §4-D4）。
export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const base = baseUrl();
  return {
    title: "partQ · 聚会问题抽奖",
    openGraph: {
      title: "partQ · 聚会问题抽奖",
      description: "随机抽一道聚会问题，活跃气氛！",
      url: `${base}/`,
      type: "website",
      images: [{ url: `${base}/assets/share-cover.png` }],
    },
  };
}

/** 抽奖页（SSR 壳）：筛选选项 + 初始题池随首屏 HTML 直出，交互隔离在 DrawStage。 */
export default function HomePage() {
  const filters = getFilters();
  const initialPool = listQuestions("party", 1);
  const cover = `${baseUrl()}/assets/share-cover.png`;
  return (
    <section className="flex flex-col items-center gap-8 pt-6 text-center">
      {/* itemprop meta 需首屏 HTML 直出（QQ 爬虫不认 JS 注入）；React 19 将其提升进 <head>。 */}
      <meta itemProp="name" content="partQ · 聚会问题抽奖" />
      <meta
        name="description"
        itemProp="description"
        content="随机抽一道聚会问题，活跃气氛！"
      />
      <meta itemProp="image" content={cover} />
      <h1 className="text-3xl font-bold sm:text-4xl">今天聊点什么？</h1>
      <p className="text-slate-400">选好难度，抽一道问题，让聚会热起来。</p>
      <DrawStage filters={filters} initialPool={initialPool} />
    </section>
  );
}
