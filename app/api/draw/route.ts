import { NextResponse } from "next/server";
import { baseUrl, buildDrawResult, drawQuestion } from "@/lib/questions";

/** 随机抽一题（契约同 Rust POST /api/draw：空池返回 null）。 */
export async function POST(req: Request) {
  let body: { category?: unknown; level?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体须为 JSON" }, { status: 400 });
  }
  const { category, level } = body;
  if (typeof category !== "string" || category === "") {
    return NextResponse.json({ error: "category 必填" }, { status: 400 });
  }
  if (typeof level !== "number" || !Number.isInteger(level) || level < 0 || level > 255) {
    // Rust 版 level 为 u8，超范围反序列化失败。
    return NextResponse.json({ error: "level 须为 0–255 的整数" }, { status: 400 });
  }
  const question = drawQuestion(category, level);
  if (!question) return NextResponse.json(null);
  return NextResponse.json(buildDrawResult(question));
}
