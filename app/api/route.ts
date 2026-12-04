import { NextRequest, NextResponse } from "next/server";
import { getRanking } from "@/lib/naver";

export const runtime = "nodejs"; // cheerio 사용 → Node 런타임
export const dynamic = "force-dynamic";
export const maxDuration = 60; // Vercel 무료(Hobby)에서도 허용되는 범위
export const preferredRegion = "icn1"; // 서울 리전에서 실행 (네이버와 가까움)

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const force = sp.get("refresh") === "1";
  const dateParam = sp.get("date");
  const date = dateParam && /^\d{8}$/.test(dateParam) ? dateParam : null;

  try {
    const data = await getRanking({ date, force });
    return NextResponse.json(data, {
      headers: force
        ? { "Cache-Control": "no-store" }
        : // Vercel CDN에 5분 캐시 → 방문자가 많아도 네이버 요청은 늘지 않음
          { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" },
    });
  } catch (err) {
    return NextResponse.json(
      { error: "랭킹 수집 실패", message: (err as Error).message },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
