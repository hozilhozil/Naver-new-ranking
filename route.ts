import { NextRequest, NextResponse } from "next/server";
import { readDay, readPresses } from "@/lib/archive";
import { fromDaily } from "@/lib/archiveFormat";

export const dynamic = "force-dynamic";

/** 특정 날짜 랭킹: /api/archive/day?date=2025-03-01 (응답 형식은 /api/ranking과 같음) */
export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "잘못된 요청", message: "date=YYYY-MM-DD 형식으로 보내 주세요." }, { status: 400 });
  }
  try {
    const [day, presses] = await Promise.all([readDay(date), readPresses()]);
    if (!day) {
      return NextResponse.json(
        { error: "데이터 없음", message: `${date} 랭킹은 아직 저장되지 않았습니다.` },
        { status: 404 }
      );
    }
    return NextResponse.json(fromDaily(day, presses), {
      headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" },
    });
  } catch (err) {
    return NextResponse.json({ error: "아카이브 조회 실패", message: (err as Error).message }, { status: 502 });
  }
}
