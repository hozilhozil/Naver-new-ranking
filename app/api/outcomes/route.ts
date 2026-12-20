import { NextRequest, NextResponse } from "next/server";
import { hdel, hgetAll, hset, storeReady } from "@/lib/sharedStore";
import type { Outcome } from "@/lib/outcomes";

export const dynamic = "force-dynamic";
const KEY = "outcomes";
const notReady = () =>
  NextResponse.json(
    { error: "저장소 미연결", message: "Vercel → Storage에서 Upstash Redis(무료)를 만들어 이 프로젝트에 연결한 뒤 다시 배포해 주세요." },
    { status: 503 }
  );

/** 팀 성과 기록: GET 전체 / POST 저장(추가·수정) / DELETE ?id= */
export async function GET() {
  if (!storeReady()) return notReady();
  try {
    const list = await hgetAll<Outcome>(KEY);
    list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return NextResponse.json({ list }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: "조회 실패", message: (e as Error).message }, { status: 502 });
  }
}

export async function POST(req: NextRequest) {
  if (!storeReady()) return notReady();
  try {
    const o = (await req.json()) as Outcome;
    if (!o?.id || typeof o.id !== "string" || o.id.length > 40) return NextResponse.json({ error: "잘못된 요청" }, { status: 400 });
    const rec = { ...o, updatedAt: new Date().toISOString() };
    if (JSON.stringify(rec).length > 20000) return NextResponse.json({ error: "기록이 너무 깁니다" }, { status: 413 });
    await hset(KEY, o.id, rec);
    return NextResponse.json({ ok: true, item: rec });
  } catch (e) {
    return NextResponse.json({ error: "저장 실패", message: (e as Error).message }, { status: 502 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!storeReady()) return notReady();
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "잘못된 요청" }, { status: 400 });
  try {
    await hdel(KEY, id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: "삭제 실패", message: (e as Error).message }, { status: 502 });
  }
}
