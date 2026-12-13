import { NextRequest, NextResponse } from "next/server";
import { dataVersion, monthsBetween, readPresses, readTopicMonth } from "@/lib/archive";
import { articleUrl, type TopicItem } from "@/lib/archiveFormat";
import { TOPICS } from "@/lib/topics";

export const dynamic = "force-dynamic";


/** 기간별 주제 기사: /api/archive/topic?topic=fashion&from=2024-01-01&to=2024-12-31 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const topic = sp.get("topic") ?? "fashion";
  const from = sp.get("from") ?? "";
  const to = sp.get("to") ?? "";
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;

  if (!TOPICS.some((t) => t.id === topic) || !dateRe.test(from) || !dateRe.test(to) || from > to) {
    return NextResponse.json(
      { error: "잘못된 요청", message: "topic, from, to(YYYY-MM-DD)를 확인해 주세요." },
      { status: 400 }
    );
  }

  try {
    const months = monthsBetween(from, to);
    if (months.length > 48) {
      return NextResponse.json({ error: "잘못된 요청", message: "기간은 최대 4년까지 조회할 수 있습니다." }, { status: 400 });
    }
    const v = await dataVersion();
    const [presses, ...monthRows] = await Promise.all([readPresses(), ...months.map((m) => readTopicMonth(topic, m, v))]);

    const items: TopicItem[] = monthRows
      .flat()
      .filter(([date]) => date >= from && date <= to)
      .map(([date, code, rank, title, aid]) => ({
        date,
        pressCode: code,
        pressName: presses[code]?.n ?? code,
        rank,
        title,
        url: articleUrl(code, aid),
      }))
      .sort((a, b) => (a.date === b.date ? a.rank - b.rank : a.date < b.date ? 1 : -1));

    return NextResponse.json(
      { topic, from, to, count: items.length, items },
      { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" } }
    );
  } catch (err) {
    return NextResponse.json({ error: "아카이브 조회 실패", message: (err as Error).message }, { status: 502 });
  }
}
