import { NextResponse } from "next/server";
import { listQuestions } from "@/lib/questions";

/** 当前筛选下的题目列表（契约同 Rust GET /api/questions?category=&level=）。 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category");
  const levelRaw = searchParams.get("level");
  if (!category || levelRaw === null || !/^\d+$/.test(levelRaw)) {
    return NextResponse.json({ error: "category 与 level 必填，level 须为非负整数" }, { status: 400 });
  }
  const level = Number(levelRaw);
  if (level > 255) {
    // Rust 版 level 为 u8，超范围反序列化失败。
    return NextResponse.json({ error: "level 超出范围" }, { status: 400 });
  }
  return NextResponse.json(listQuestions(category, level));
}
