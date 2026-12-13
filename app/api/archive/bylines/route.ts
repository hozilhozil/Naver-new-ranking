import { NextRequest, NextResponse } from "next/server";
import { dataVersion, monthsBetween, readBylineMonth } from "@/lib/archive";
import type { BylineFile } from "@/lib/archiveFormat";

export const dynamic = "force-dynamic";

/** 기자명: /api/archive/bylines?from=2024-01-01&to=2026-12-31 → { "언론사코드/기사번호": ["홍길동"] } */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const from = sp.get("from") ?? "";
  const to = sp.get("to") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
    return NextResponse.json({ error: "잘못된 요청", message: "from, to(YYYY-MM-DD)를 확인해 주세요." }, { status: 400 });
  }
  try {
    const months = monthsBetween(from, to).slice(-48);
    const v = await dataVersion();
    const files = await Promise.all(months.map((m) => readBylineMonth(m, v)));
    const merged: BylineFile = Object.assign({}, ...files);
    return NextResponse.json(merged, {
      headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" },
    });
  } catch (err) {
    return NextResponse.json({ error: "아카이브 조회 실패", message: (err as Error).message }, { status: 502 });
  }
}
