import { NextResponse } from "next/server";
import { getFilters } from "@/lib/questions";

/** 筛选选项 + 公网基础 URL（契约同 Rust GET /api/filters）。 */
export async function GET() {
  return NextResponse.json(getFilters());
}
