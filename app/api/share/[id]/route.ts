import { NextResponse } from "next/server";
import { getSharePage } from "@/lib/questions";

/** 分享页数据（契约同 Rust GET /api/share/:id：无效 id 返回默认卡片、question=null）。 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return NextResponse.json(getSharePage(id));
}
