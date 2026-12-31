import { NextRequest, NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { fetchHtml } from "@/lib/naver";
import { articleKey, extractArticleText, snippetOf } from "@/lib/articleText";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_URLS = 120; // 한 번 요청에 확인할 기사 수 (화면에서 나눠서 보냄)
const CONCURRENCY = 10;

// 기사 본문은 한 번 읽으면 7일 동안 서버에 보관 → 같은 기사로 다시 검색하면 바로 응답
const bodyOf = unstable_cache(
  async (key: string) => {
    const html = await fetchHtml(`https://n.news.naver.com/article/${key}`, { timeoutMs: 8000, retries: 1 });
    return extractArticleText(html);
  },
  ["article-text-v1"],
  { revalidate: 60 * 60 * 24 * 7 }
);

/**
 * POST /api/article-text  { q: "검색어", urls: ["https://n.news.naver.com/article/001/..."] }
 *  → { hits: { [url]: "…본문 일부…" }, checked, failed }
 * 랭킹 탭 검색에서 제목에 없는 단어를 기사 본문까지 찾을 때 씁니다.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { q?: string; urls?: string[] } | null;
  const q = body?.q?.trim() ?? "";
  const urls = Array.isArray(body?.urls) ? body!.urls.slice(0, MAX_URLS) : [];
  if (q.length < 2 || q.length > 40) return NextResponse.json({ error: "검색어는 2~40자로 입력해 주세요." }, { status: 400 });

  const hits: Record<string, string> = {};
  let checked = 0;
  let failed = 0;
  let next = 0;
  const work = async () => {
    while (next < urls.length) {
      const url = urls[next++];
      const key = typeof url === "string" ? articleKey(url) : null;
      if (!key) continue;
      try {
        const text = await bodyOf(key);
        checked++;
        const s = snippetOf(text, q);
        if (s) hits[url] = s;
      } catch {
        failed++;
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, work));
  return NextResponse.json({ hits, checked, failed });
}
