// Google News 검색 RSS 읽기 (수집 스크립트 전용)
// - after:/before: 로 날짜(하루 단위)를 지정할 수 있고, 한 번에 최대 약 100건을 돌려줍니다.
// - 해외: 영어판(en-US) / 국내: 한국판(ko-KR) 을 같은 방식으로 조회해 보도량을 비교합니다.

import * as cheerio from "cheerio";

export type NewsItem = { title: string; source: string; link: string; pubDate: string };

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const EDITION = {
  global: "hl=en-US&gl=US&ceid=US:en",
  korea: "hl=ko&gl=KR&ceid=KR:ko",
} as const;

export function rssUrl(query: string, edition: keyof typeof EDITION) {
  return `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&${EDITION[edition]}`;
}

/** 제목 끝의 ' - 매체명' 제거 */
const stripSource = (title: string, source: string) =>
  source && title.endsWith(` - ${source}`) ? title.slice(0, -(source.length + 3)) : title.replace(/\s-\s[^-]{2,40}$/, "");

export function parseRss(xml: string): NewsItem[] {
  const $ = cheerio.load(xml, { xmlMode: true });
  return $("item")
    .map((_, el) => {
      const $el = $(el);
      const source = $el.find("source").first().text().trim();
      return {
        title: stripSource($el.find("title").first().text().trim(), source),
        source,
        link: $el.find("link").first().text().trim(),
        pubDate: $el.find("pubDate").first().text().trim(),
      };
    })
    .get()
    .filter((i) => i.title);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 요청 간격·재시도 포함 */
export async function searchNews(query: string, edition: keyof typeof EDITION, retries = 2): Promise<NewsItem[]> {
  const url = rssUrl(query, edition);
  let last: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 15000);
      const res = await fetch(url, {
        headers: { "User-Agent": UA, Accept: "application/rss+xml,application/xml;q=0.9,*/*;q=0.8" },
        signal: ctrl.signal,
      }).finally(() => clearTimeout(t));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseRss(await res.text());
    } catch (err) {
      last = err;
      await sleep(4000 * (i + 1));
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

export const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** 하루(date) 기사: after:date before:date+1 */
export const dayQuery = (q: string, date: string) => `${q} after:${date} before:${addDays(date, 1)}`;
/** 기간 기사: after:from before:to+1 */
export const rangeQuery = (q: string, from: string, to: string) => `${q} after:${from} before:${addDays(to, 1)}`;
