"use client";

import { useEffect, useRef, useState } from "react";
import { categoryName, levelName } from "@/lib/cards";
import type { DrawResult, Filters, Question } from "@/lib/types";

/** 抽奖舞台状态机（对应 Rust views/home.rs 的 Phase）。 */
type Phase =
  | { kind: "idle" }
  | { kind: "rolling" }
  | { kind: "done"; result: DrawResult };

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * 抽奖舞台：数据驱动筛选 + 老虎机动画 + 结果卡片（复制分享 / 再抽一次）。
 * 交互逻辑逐行平移自 Rust views/home.rs（动画参数、复制回退、时序均对齐，方案 §5-D5/§6.2）。
 */
export default function DrawStage({
  filters,
  initialPool,
}: {
  filters: Filters;
  initialPool: Question[];
}) {
  const [category, setCategory] = useState("party");
  const [level, setLevel] = useState(1);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [reel, setReel] = useState("");
  const [copied, setCopied] = useState(false);
  // 题池：初始值来自 SSR（party+初级），筛选变化时改走 /api/questions 重新拉取。
  const [pool, setPool] = useState<Question[]>(initialPool);
  const firstFilterRun = useRef(true);
  const rollingRef = useRef(false);

  useEffect(() => {
    if (firstFilterRun.current) {
      firstFilterRun.current = false;
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/questions?category=${encodeURIComponent(category)}&level=${level}`,
        );
        if (!res.ok) return;
        const qs: Question[] = await res.json();
        if (!cancelled) setPool(qs);
      } catch {
        // 拉取失败保留旧题池（与 Rust 版「空池跳过动画」的容错方向一致）。
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [category, level]);

  const resetStage = () => {
    setPhase({ kind: "idle" });
    setReel("");
    setCopied(false);
  };

  const onDraw = async () => {
    if (rollingRef.current) return;
    rollingRef.current = true;
    // 闭包捕获当前筛选与题池：滚动中切筛选不影响本次结果（与 Rust spawn 捕获一致）。
    const cat = category;
    const lvl = level;
    const texts = pool.map((q) => q.question);
    setPhase({ kind: "rolling" });
    setCopied(false);
    let drawn: DrawResult | null = null;
    try {
      const res = await fetch("/api/draw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category: cat, level: lvl }),
      });
      if (res.ok) drawn = (await res.json()) as DrawResult | null;
    } catch {
      drawn = null;
    }
    // 老虎机：18 帧，间隔 50ms→152ms 线性减速，总时长约 1.8s（帧级对齐 Rust 版）。
    if (texts.length > 0) {
      for (let step = 0; step < 18; step += 1) {
        setReel(texts[(step * 7 + 3) % texts.length]);
        await delay(50 + step * 6);
      }
    }
    if (drawn && drawn.question) {
      setReel(drawn.question.question);
      setPhase({ kind: "done", result: drawn });
    } else {
      setPhase({ kind: "idle" });
    }
    rollingRef.current = false;
  };

  // clipboard API 需要安全上下文；QQ 内置浏览器等场景回退 execCommand（与 Rust 版内联脚本同逻辑）。
  const onCopy = () => {
    if (phase.kind !== "done") return;
    const url = phase.result.share_url;
    const fallback = () => {
      const t = document.createElement("textarea");
      t.value = url;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    };
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).catch(fallback);
    } else {
      fallback();
    }
    setCopied(true);
  };

  return (
    <>
      {/* 筛选数据驱动：只渲染 CSV 里实际存在的等级/类型。 */}
      <div className="flex flex-wrap justify-center gap-3">
        {filters.levels.map((l) => (
          <button
            key={l}
            type="button"
            className={
              level === l
                ? "rounded-full bg-amber-400 px-5 py-2 font-semibold text-slate-900"
                : "rounded-full border border-slate-600 px-5 py-2 text-slate-300 transition hover:border-amber-300"
            }
            onClick={() => {
              setLevel(l);
              resetStage();
            }}
          >
            {levelName(l)}
          </button>
        ))}
      </div>
      {/* 只有出现第二个场景时才显示类型筛选（第一期只有聚会，整个隐藏）。 */}
      {filters.categories.length > 1 && (
        <div className="flex flex-wrap justify-center gap-3">
          {filters.categories.map((c) => (
            <button
              key={c}
              type="button"
              className={
                category === c
                  ? "rounded-full bg-purple-400 px-5 py-2 font-semibold text-slate-900"
                  : "rounded-full border border-slate-600 px-5 py-2 text-slate-300 transition hover:border-purple-300"
              }
              onClick={() => {
                setCategory(c);
                resetStage();
              }}
            >
              {categoryName(c)}
            </button>
          ))}
        </div>
      )}

      {/* 抽奖舞台 */}
      <div className="flex min-h-48 w-full items-center justify-center rounded-3xl border border-slate-700/60 bg-slate-900/60 p-8 shadow-2xl">
        {phase.kind === "rolling" && (
          <p className="animate-pulse text-xl text-slate-300 blur-[1px] sm:text-2xl">{reel}</p>
        )}
        {phase.kind === "done" && (
          <div className="reveal-pop flex flex-col items-center gap-4">
            <div className="flex gap-2 text-xs">
              <span className="rounded-full bg-purple-500/20 px-3 py-1 text-purple-300">
                {categoryName(phase.result.question.category)}
              </span>
              <span className="rounded-full bg-amber-400/20 px-3 py-1 text-amber-300">
                {levelName(phase.result.question.level)}
              </span>
            </div>
            <p className="text-2xl font-semibold leading-relaxed">{phase.result.question.question}</p>
          </div>
        )}
        {phase.kind === "idle" && <p className="text-slate-500">🎲 准备好了吗？</p>}
      </div>

      <div className="flex flex-wrap justify-center gap-4">
        <button
          type="button"
          disabled={phase.kind === "rolling"}
          onClick={onDraw}
          className="rounded-full bg-amber-400 px-8 py-3 text-lg font-bold text-slate-900 shadow-lg transition hover:bg-amber-300 disabled:opacity-50"
        >
          {phase.kind === "done" ? "再抽一次" : "抽问题"}
        </button>
        {phase.kind === "done" && (
          <button
            type="button"
            onClick={onCopy}
            className="rounded-full border border-slate-500 px-8 py-3 text-lg text-slate-200 transition hover:border-amber-300"
          >
            复制链接分享
          </button>
        )}
      </div>
      {copied && <p className="text-sm text-emerald-400">链接已复制，去 QQ 群里贴吧！</p>}
    </>
  );
}
