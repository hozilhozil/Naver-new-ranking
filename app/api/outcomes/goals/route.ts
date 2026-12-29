import { NextRequest, NextResponse } from "next/server";
import { hget, hset, storeReady } from "@/lib/sharedStore";
import { normalizeGoals, type Goals } from "@/lib/outcomes";

export const dynamic = "force-dynamic";

/** 팀 목표: GET ?year=2027 / POST { year, goals } */
export async function GET(req: NextRequest) {
  if (!storeReady()) return NextResponse.json({ error: "저장소 미연결" }, { status: 503 });
  const year = req.nextUrl.searchParams.get("year") ?? String(new Date().getFullYear());
  try {
    const g = await hget<Goals>("settings", `goals:${year}`);
    return NextResponse.json({ year, goals: normalizeGoals(g) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: "조회 실패", message: (e as Error).message }, { status: 502 });
  }
}

export async function POST(req: NextRequest) {
  if (!storeReady()) return NextResponse.json({ error: "저장소 미연결" }, { status: 503 });
  try {
    const { year, goals } = (await req.json()) as { year: string; goals: Goals };
    if (!/^\d{4}$/.test(String(year))) return NextResponse.json({ error: "잘못된 연도" }, { status: 400 });
    await hset("settings", `goals:${year}`, normalizeGoals(goals));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: "저장 실패", message: (e as Error).message }, { status: 502 });
  }
}
