import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";

/* ------------------------------------------------------------------ */
/* 타입                                                                */
/* ------------------------------------------------------------------ */
export type Article = {
  rank: number;
  title: string;
  url: string;
  thumbnail: string | null;
};

export type PressRanking = {
  pressName: string;
  pressCode: string; // 네이버 oid (예: 001 = 연합뉴스)
  logo: string | null;
  articles: Article[]; // 1~10위
  /** press: 언론사별 랭킹 페이지에서 10위까지 수집 / main: 통합 랭킹 페이지 값으로 대체 */
  source: "press" | "main";
};

export type RankingResponse = {
  date: string | null; // 요청한 날짜(YYYYMMDD), 없으면 오늘
  aggregatedLabel: string | null; // 네이버 표기 집계 기준 (예: "오후 3시 기준")
  aggregatedAt: string; // 집계 기준 시간(ISO). 네이버 표기를 못 찾으면 수집 시각
  fetchedAt: string; // 서버가 수집한 시각(ISO)
  pressCount: number;
  presses: PressRanking[];
  errors: { pressCode: string; pressName: string; message: string }[];
};

/* ------------------------------------------------------------------ */
/* 요청 공통                                                           */
/* ------------------------------------------------------------------ */
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const HEADERS: Record<string, string> = {
  "User-Agent": USER_AGENT,
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
  Referer: "https://news.naver.com/",
};

const MAIN_URL = "https://news.naver.com/main/ranking/popularDay.naver";
const pressUrl = (oid: string, date?: string | null) =>
  `https://media.naver.com/press/${oid}/ranking?type=popular${date ? `&date=${date}` : ""}`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class HttpError extends Error {
  constructor(public status: number, url: string) {
    super(`HTTP ${status} — ${url}`);
  }
}

/** 타임아웃 + 재시도(지수 백오프) + 문자셋 자동 판별(UTF-8 / EUC-KR) */
export async function fetchHtml(url: string, { timeoutMs = 5000, retries = 1 } = {}): Promise<string> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { headers: HEADERS, signal: ctrl.signal, cache: "no-store" });
      if (!res.ok) throw new HttpError(res.status, url);
      const buf = await res.arrayBuffer();
      const ct = res.headers.get("content-type") ?? "";
      let charset = /charset=([\w-]+)/i.exec(ct)?.[1]?.toLowerCase() ?? "utf-8";
      let text = new TextDecoder(charset).decode(buf);
      if (!/charset=/i.test(ct)) {
        const meta = /<meta[^>]+charset=["']?([\w-]+)/i.exec(text.slice(0, 4096))?.[1]?.toLowerCase();
        if (meta && meta !== charset) {
          charset = meta;
          text = new TextDecoder(charset).decode(buf);
        }
      }
      return text;
    } catch (err) {
      lastErr = err;
      // 4xx(429 제외)는 재시도해도 소용없음
      if (err instanceof HttpError && err.status < 500 && err.status !== 429) break;
      if (attempt < retries) await sleep(500 * 2 ** attempt + Math.random() * 300);
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

/** 동시 요청 수 제한 (네이버 차단 방지 핵심) */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

/* ------------------------------------------------------------------ */
/* 파싱 유틸                                                           */
/* ------------------------------------------------------------------ */
const ARTICLE_RE = /\/article\/(?:\w+\/)?(\d{3})\/(\d{10})/; // n.news.naver.com/article/001/0000000000
const OLD_ARTICLE_RE = /oid=(\d{3}).*?aid=(\d{10})/; // 구형 read.naver?oid=&aid=

function normalizeArticleUrl(href?: string): { url: string; oid: string } | null {
  if (!href) return null;
  const m = ARTICLE_RE.exec(href) ?? OLD_ARTICLE_RE.exec(href);
  if (!m) return null;
  return { url: `https://n.news.naver.com/article/${m[1]}/${m[2]}`, oid: m[1] };
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

function absolutize(src?: string | null): string | null {
  if (!src || src.startsWith("data:")) return null;
  if (src.startsWith("//")) return `https:${src}`;
  return src;
}

function imgSrc($el: cheerio.Cheerio<AnyNode>): string | null {
  return absolutize($el.attr("data-src") ?? $el.attr("data-lazy-src") ?? $el.attr("src"));
}

/**
 * li 목록에서 기사 추출. 클래스명이 바뀌어도 동작하도록
 * 1순위: .list_title 등 알려진 클래스, 2순위: 기사 링크 중 텍스트가 가장 긴 것
 */
function parseArticleItems($: cheerio.CheerioAPI, items: cheerio.Cheerio<AnyNode>, expectOid?: string): Article[] {
  const seen = new Set<string>();
  const out: Article[] = [];

  items.each((_, li) => {
    const $li = $(li);
    const links = $li.find("a[href]").toArray().map((a) => $(a));
    const articleLinks = links.filter((a) => normalizeArticleUrl(a.attr("href")));
    if (articleLinks.length === 0) return;

    const norm = normalizeArticleUrl(articleLinks[0].attr("href"))!;
    if (expectOid && norm.oid !== expectOid) return;
    if (seen.has(norm.url)) return;

    let title = clean($li.find(".list_title, .rankingnews_title, strong.title").first().text());
    if (!title) {
      title = articleLinks
        .map((a) => clean(a.text()))
        .sort((a, b) => b.length - a.length)[0];
    }
    if (!title) title = clean($li.find("img").first().attr("alt") ?? "");
    if (!title) return;

    const rankText = clean($li.find(".list_ranking_num, .rankingnews_num, .num, em").first().text());
    const rank = Number.parseInt(rankText, 10);

    seen.add(norm.url);
    out.push({
      rank: Number.isFinite(rank) && rank > 0 ? rank : out.length + 1,
      title,
      url: norm.url,
      thumbnail: imgSrc($li.find("img").first()),
    });
  });

  return out.sort((a, b) => a.rank - b.rank).slice(0, 10);
}

/** 페이지 텍스트에서 "2026.12.04. 오후 3시 기준" 같은 표기를 찾아 ISO로 변환 */
function parseAggregation(text: string, fallbackDate: string | null): { label: string | null; iso: string | null } {
  const m =
    /((\d{4})[.\-]\s?(\d{1,2})[.\-]\s?(\d{1,2})\.?\s*)?(오전|오후)\s?(\d{1,2})(?::(\d{2})|시)?\s*(?:\d{1,2}분\s*)?기준/.exec(text);
  if (!m) return { label: null, iso: null };

  const label = clean(m[0]);
  const now = new Date(Date.now() + 9 * 3600_000); // KST 기준 날짜
  const y = m[2] ? +m[2] : fallbackDate ? +fallbackDate.slice(0, 4) : now.getUTCFullYear();
  const mo = m[3] ? +m[3] : fallbackDate ? +fallbackDate.slice(4, 6) : now.getUTCMonth() + 1;
  const d = m[4] ? +m[4] : fallbackDate ? +fallbackDate.slice(6, 8) : now.getUTCDate();
  let h = +m[6] % 12;
  if (m[5] === "오후") h += 12;
  const min = m[7] ? +m[7] : 0;
  const iso = new Date(Date.UTC(y, mo - 1, d, h - 9, min)).toISOString();
  return { label, iso };
}

/* ------------------------------------------------------------------ */
/* 1) 통합 랭킹 페이지: 언론사 목록 + (보통) 언론사별 1~5위               */
/* ------------------------------------------------------------------ */
type MainPress = { pressName: string; pressCode: string; logo: string | null; articles: Article[] };

export function parseMainPage(html: string, date: string | null) {
  const $ = cheerio.load(html);
  const presses: MainPress[] = [];
  const seen = new Set<string>();

  let boxes: cheerio.Cheerio<AnyNode> = $(".rankingnews_box");
  // 클래스명이 바뀐 경우 대비: 언론사 링크(/press/숫자)를 가진 상위 블록을 찾음
  if (boxes.length === 0) {
    boxes = $("a[href*='/press/']").closest("div:has(ul)");
  }

  boxes.each((_, box) => {
    const $box = $(box);
    const head = $box.find(".rankingnews_box_head, a[href*='/press/']").first();
    const headHref = head.attr("href") ?? $box.find("a[href*='/press/']").first().attr("href") ?? "";
    const items = $box.find(".rankingnews_list li, ul li");
    const articles = parseArticleItems($, items);

    const pressCode = /press\/(\d{3})/.exec(headHref)?.[1] ?? normalizeArticleUrl(articles[0]?.url)?.oid ?? "";
    const pressName = clean(
      $box.find(".rankingnews_name").first().text() || head.find("img").first().attr("alt") || head.text()
    );
    if (!pressCode || !pressName || seen.has(pressCode)) return;
    seen.add(pressCode);

    presses.push({
      pressName,
      pressCode,
      logo: imgSrc($box.find(".rankingnews_thumb img, .rankingnews_box_head img").first()),
      articles,
    });
  });

  const agg = parseAggregation(clean($("body").text()), date);
  return { presses, aggregation: agg };
}

/* ------------------------------------------------------------------ */
/* 2) 언론사별 랭킹 페이지: 1~10위 (media.naver.com/press/{oid}/ranking)  */
/* ------------------------------------------------------------------ */
export function parsePressPage(html: string, oid: string): Article[] {
  const $ = cheerio.load(html);
  let items: cheerio.Cheerio<AnyNode> = $(".press_ranking_list li, .press_ranking_box li");
  if (items.length === 0) items = $("li"); // 폴백: 해당 언론사 기사 링크를 가진 모든 li
  return parseArticleItems($, items, oid);
}

/* ------------------------------------------------------------------ */
/* 메인 수집 함수 + 메모리 캐시                                         */
/* ------------------------------------------------------------------ */
const CACHE_TTL_MS = 5 * 60_000; // 5분
const MIN_FORCE_INTERVAL_MS = 60_000; // 강제 새로고침도 1분에 1번까지만 실제 수집
const cache = new Map<string, { at: number; data: RankingResponse }>();
const inflight = new Map<string, Promise<RankingResponse>>();

export async function getRanking({ date = null, force = false }: { date?: string | null; force?: boolean } = {}) {
  const key = date ?? "today";
  const hit = cache.get(key);
  const age = hit ? Date.now() - hit.at : Infinity;
  if (hit && (age < (force ? MIN_FORCE_INTERVAL_MS : CACHE_TTL_MS))) return hit.data;

  // 같은 시점에 여러 요청이 와도 네이버에는 한 번만 요청
  const running = inflight.get(key);
  if (running) return running;

  const job = collect(date)
    .then((data) => {
      cache.set(key, { at: Date.now(), data });
      return data;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, job);
  return job;
}

/**
 * 랭킹 수집. budgetMs: 언론사별 페이지 수집에 쓸 전체 시간(웹 요청은 Vercel 60초 제한 때문에 40초),
 * concurrency: 동시 요청 수. 아카이브 수집 스크립트는 더 긴 시간·낮은 동시성으로 호출합니다.
 */
export async function collect(
  date: string | null,
  { budgetMs = 40_000, concurrency = 8, delayMs = 0 }: { budgetMs?: number; concurrency?: number; delayMs?: number } = {}
): Promise<RankingResponse> {
  const fetchedAt = new Date().toISOString();
  const deadline = Date.now() + budgetMs;

  const mainHtml = await fetchHtml(date ? `${MAIN_URL}?date=${date}` : MAIN_URL, { timeoutMs: 8000, retries: 1 });
  const { presses: mainPresses, aggregation } = parseMainPage(mainHtml, date);
  if (!mainPresses.length) {
    throw new Error("통합 랭킹 페이지에서 언론사를 찾지 못했습니다. 네이버 HTML 구조가 바뀌었을 수 있습니다.");
  }

  const errors: RankingResponse["errors"] = [];

  // 언론사별 10위까지: 동시 요청 수 제한, 남은 시간이 없으면 통합 페이지 값으로 대체
  const presses = await mapLimit(mainPresses, concurrency, async (p): Promise<PressRanking> => {
    if (delayMs) await sleep(delayMs + Math.random() * delayMs);
    const remaining = deadline - Date.now();
    if (remaining < 1500) {
      errors.push({ pressCode: p.pressCode, pressName: p.pressName, message: "시간 제한으로 건너뜀" });
      return { ...p, source: "main" };
    }
    try {
      const html = await fetchHtml(pressUrl(p.pressCode, date), {
        timeoutMs: Math.min(5000, remaining - 500),
        retries: remaining > 12_000 ? 1 : 0,
      });
      const articles = parsePressPage(html, p.pressCode);
      if (articles.length >= Math.min(10, p.articles.length || 1)) {
        return { ...p, articles, source: "press" };
      }
      throw new Error(`언론사 페이지에서 기사 ${articles.length}건만 파싱됨`);
    } catch (err) {
      errors.push({ pressCode: p.pressCode, pressName: p.pressName, message: (err as Error).message });
      return { ...p, source: "main" }; // 실패 시 통합 페이지 값(보통 1~5위)으로 대체
    }
  });

  return {
    date,
    aggregatedLabel: aggregation.label,
    aggregatedAt: aggregation.iso ?? fetchedAt,
    fetchedAt,
    pressCount: presses.length,
    presses,
    errors,
  };
}
