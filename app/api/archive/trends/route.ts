import { NextRequest, NextResponse } from "next/server";
import { readTrendIndex, readTrendWeek } from "@/lib/archive";
import type { TrendWeek } from "@/lib/trendPhrases";
import { isPromo } from "@/lib/masterPlan";

export const dynamic = "force-dynamic";

/**
 * 전체 분야 주차별 이슈 문구
 *  /api/archive/trends?weeks=8   → 최근 8주 { weeks: TrendWeek[] (최신순), all: 주차 목록 }
 *  /api/archive/trends?digest=1  → 모든 주차의 '흐름 문구' 요약 (마스터플랜 사회 현상 소재용, 할인·사건·증시 제외)
 */
export async function GET(req: NextRequest) {
  if (req.nextUrl.searchParams.get("digest")) {
    try {
      const idx = await readTrendIndex();
      const all = idx?.weeks ?? [];
      const files = (await Promise.all(all.map((w) => readTrendWeek(w)))).filter((w): w is TrendWeek => !!w);
      const weeks = files.map((w) => ({
        week: w.week,
        from: w.from,
        items: w.phrases
          .filter((p) => (p.sn ?? 0) >= 2 && p.f !== "사회·정치" && p.f !== "경제·증시" && !isPromo(p.p))
          .sort((a, b) => (b.sn ?? 0) * b.pr - (a.sn ?? 0) * a.pr)
          .slice(0, 15)
          .map((p) => ({ p: p.p, sig: p.sig, f: p.f, n: p.n, pr: p.pr, sn: p.sn ?? 0, t: p.s[0]?.[0] ?? "" })),
      }));
      return NextResponse.json({ weeks }, { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });
    } catch (err) {
      return NextResponse.json({ error: "아카이브 조회 실패", message: (err as Error).message }, { status: 502 });
    }
  }
  const n = Math.min(26, Math.max(1, Number(req.nextUrl.searchParams.get("weeks") ?? 8)));
  try {
    const idx = await readTrendIndex();
    const all = idx?.weeks ?? [];
    const pick = all.slice(-n).reverse();
    const weeks = (await Promise.all(pick.map((w) => readTrendWeek(w)))).filter((w): w is TrendWeek => !!w);
    return NextResponse.json({ weeks, all }, { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" } });
  } catch (err) {
    return NextResponse.json({ error: "아카이브 조회 실패", message: (err as Error).message }, { status: 502 });
  }
}
