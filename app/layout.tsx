import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "partQ · 聚会问题抽奖",
};

/** 共享布局：品牌头部 + 内容出口。深色派对氛围（平移自 Rust views/navbar.rs）。 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <div className="min-h-screen bg-gradient-to-br from-indigo-950 via-purple-950 to-slate-950 text-slate-100">
          <header className="mx-auto flex max-w-3xl items-center justify-between px-6 py-5">
            <Link href="/" className="text-2xl font-bold tracking-wide">
              <span className="text-amber-300">part</span>
              Q
            </Link>
            <span className="text-sm text-slate-400">抽一题，热全场</span>
          </header>
          <main className="mx-auto max-w-3xl px-6 pb-16">{children}</main>
        </div>
      </body>
    </html>
  );
}
