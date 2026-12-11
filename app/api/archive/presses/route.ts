import { NextResponse } from "next/server";
import { readPresses } from "@/lib/archive";

export const dynamic = "force-dynamic";

/** 네이버 언론사별 랭킹에 잡히는 언론사(= 네이버 콘텐츠 제휴, CP) 목록: { "001": "연합뉴스", ... } */
export async function GET() {
  try {
    const presses = await readPresses();
    const out: Record<string, string> = {};
    for (const [code, p] of Object.entries(presses)) out[code] = p.n;
    return NextResponse.json(out, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
  } catch (err) {
    return NextResponse.json({ error: "언론사 목록 조회 실패", message: (err as Error).message }, { status: 502 });
  }
}
