import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * 네이버 기사 반응 수집: 댓글 수, 공감(좋아요·훈훈해요·슬퍼요·화나요·후속기사 원해요)
 *  GET /api/article-stats?url=https://n.news.naver.com/article/024/0000110265
 * 네이버가 공개 화면에서 쓰는 댓글·공감 API를 서버에서 호출합니다. 네이버가 형식을 바꾸면 값이 비어 올 수 있습니다.
 */
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

function parseArticle(url: string): { oid: string; aid: string } | null {
  const m = /\/(?:article|mnews\/article)\/(\d{3})\/(\d{10})/.exec(url) ?? /[?&]oid=(\d{3}).*?[&]aid=(\d{10})/.exec(url);
  return m ? { oid: m[1], aid: m[2] } : null;
}

async function getJson(url: string, referer: string) {
  const res = await fetch(url, { headers: { "User-Agent": UA, Referer: referer, Accept: "application/json, text/javascript, */*" }, cache: "no-store" });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = text.trim().replace(/^[\w$.]+\(/, "").replace(/\);?\s*$/, ""); // JSONP 껍데기 제거
  return JSON.parse(body);
}

const REACTION_LABEL: Record<string, string> = { like: "좋아요", warm: "훈훈해요", sad: "슬퍼요", angry: "화나요", want: "후속기사 원해요" };

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url") ?? "";
  const a = parseArticle(url);
  if (!a) return NextResponse.json({ error: "네이버 기사 주소(n.news.naver.com/article/…)를 넣어 주세요." }, { status: 400 });
  const referer = `https://n.news.naver.com/article/${a.oid}/${a.aid}`;
  const out: { comments: number | null; reactions: Record<string, number> | null; reactionTotal: number | null; errors: string[] } = {
    comments: null,
    reactions: null,
    reactionTotal: null,
    errors: [],
  };

  await Promise.all([
    (async () => {
      try {
        const j = await getJson(
          `https://apis.naver.com/commentBox/cbox/web_naver_list_jsonp.json?ticket=news&templateId=default_society&pool=cbox5&lang=ko&country=KR&objectId=news${a.oid}%2C${a.aid}&pageSize=1&indexSize=10&page=1&sort=FAVORITE`,
          referer
        );
        const c = j?.result?.count;
        out.comments = typeof c?.comment === "number" ? c.comment : typeof c?.total === "number" ? c.total : null;
        if (out.comments == null) out.errors.push("댓글 수를 찾지 못했습니다");
      } catch (e) {
        out.errors.push(`댓글: ${(e as Error).message}`);
      }
    })(),
    (async () => {
      try {
        const j = await getJson(
          `https://news.like.naver.com/v1/search/contents?suppress_response_codes=true&q=NEWS%5Bne_${a.oid}_${a.aid}%5D&isDuplication=false`,
          referer
        );
        const list: { reactionType: string; count: number }[] = j?.contents?.[0]?.reactions ?? [];
        const r: Record<string, number> = {};
        for (const x of list) r[REACTION_LABEL[x.reactionType] ?? x.reactionType] = x.count;
        out.reactions = r;
        out.reactionTotal = list.reduce((s, x) => s + (x.count || 0), 0);
      } catch (e) {
        out.errors.push(`공감: ${(e as Error).message}`);
      }
    })(),
  ]);

  return NextResponse.json({ ...a, ...out, at: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
