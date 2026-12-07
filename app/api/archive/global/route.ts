import { NextRequest, NextResponse } from "next/server";
import { monthsBetween, readGlobalIndex, readGlobalMonth } from "@/lib/archive";
import type { GlobalDay } from "@/lib/globalFormat";

export const dynamic = "force-dynamic";

/**
 * 글로벌 이슈 갭
 *  /api/archive/global                       → 수집된 날짜 목록 { dates, first, last }
 *  /api/archive/global?from=...&to=...       → 기간의 일별 이슈 { days: GlobalDay[] }
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const from = sp.get("from");
  const to = sp.get("to");
  try {
    if (!from || !to) {
      const idx = await readGlobalIndex();
      const dates = idx?.dates ?? [];
      return NextResponse.json(
        { dates, first: dates[0] ?? null, last: dates.at(-1) ?? null, updatedAt: idx?.updatedAt ?? null },
        { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } }
      );
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
      return NextResponse.json({ error: "잘못된 요청", message: "from, to(YYYY-MM-DD)를 확인해 주세요." }, { status: 400 });
    }
    const months = monthsBetween(from, to).slice(-24);
    const files = await Promise.all(months.map((m) => readGlobalMonth(m)));
    const days: GlobalDay[] = files
      .flatMap((f) => Object.values(f))
      .filter((d) => d.date >= from && d.date <= to)
      .sort((a, b) => (a.date < b.date ? 1 : -1));
    return NextResponse.json({ days }, { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400" } });
  } catch (err) {
    return NextResponse.json({ error: "아카이브 조회 실패", message: (err as Error).message }, { status: 502 });
  }
}
