import { NextResponse } from "next/server";
import { readIndex } from "@/lib/archive";

export const dynamic = "force-dynamic";

/** 저장된 날짜 목록 */
export async function GET() {
  try {
    const idx = await readIndex();
    const dates = idx?.dates ?? [];
    return NextResponse.json(
      { dates, first: dates[0] ?? null, last: dates.at(-1) ?? null, updatedAt: idx?.updatedAt ?? null },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } }
    );
  } catch (err) {
    return NextResponse.json({ error: "아카이브 조회 실패", message: (err as Error).message }, { status: 502 });
  }
}
