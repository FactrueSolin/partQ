import type { Metadata } from "next";
import Link from "next/link";
import { categoryName, levelName } from "@/lib/cards";
import { getSharePage } from "@/lib/questions";

// PUBLIC_BASE_URL 是运行时环境变量，页面不静态预渲染（方案 §4-D4）。
export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ id: string }> };

/**
 * 问题分享页（QQ 卡片落地页）。
 *
 * meta 必须 SSR 直出（爬虫不认 JS 注入）：Server Component 首屏渲染即含数据与 meta；
 * itemprop 三件套用 JSX <meta>（React 19 提升进 <head>），title/OG 走 generateMetadata。
 * 无效/非数字 id → 友好兜底页 + 站点默认卡片（保持 Rust 版行为，方案 §6.1）。
 */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const p = getSharePage(id);
  return {
    title: `${p.title} - partQ`,
    openGraph: {
      title: p.title,
      description: p.description,
      url: p.url,
      type: "website",
      images: [{ url: p.image }],
    },
  };
}

export default async function QuestionPage({ params }: PageProps) {
  const { id } = await params;
  const p = getSharePage(id);
  const q = p.question;

  return (
    <section className="flex flex-col items-center gap-8 pt-10 text-center">
      <meta itemProp="name" content={p.title} />
      <meta name="description" itemProp="description" content={p.description} />
      <meta itemProp="image" content={p.image} />
      {q ? (
        <>
          <div className="flex gap-2 text-xs">
            <span className="rounded-full bg-purple-500/20 px-3 py-1 text-purple-300">
              {categoryName(q.category)}
            </span>
            <span className="rounded-full bg-amber-400/20 px-3 py-1 text-amber-300">
              {levelName(q.level)}
            </span>
          </div>
          <h1 className="max-w-2xl text-3xl font-bold leading-relaxed sm:text-4xl">{q.question}</h1>
          <p className="text-slate-400">这道题来自 partQ 聚会问题包，轮到你了——</p>
          <Link
            href="/"
            className="rounded-full bg-amber-400 px-8 py-3 text-lg font-bold text-slate-900 shadow-lg transition hover:bg-amber-300"
          >
            我也要抽一个
          </Link>
        </>
      ) : (
        <>
          <h1 className="text-3xl font-bold">这个问题不存在或已下线</h1>
          <p className="text-slate-400">链接可能失效了，去抽一道新的吧。</p>
          <Link
            href="/"
            className="rounded-full bg-amber-400 px-8 py-3 text-lg font-bold text-slate-900 shadow-lg transition hover:bg-amber-300"
          >
            去抽问题
          </Link>
        </>
      )}
    </section>
  );
}
