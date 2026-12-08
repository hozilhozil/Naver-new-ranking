// 네이버 기사 본문 페이지(n.news.naver.com/article/언론사/기사번호)에서 기자명을 찾습니다.
// 여러 경로를 차례로 시도합니다:
//   ① 기자 영역(class에 journalist·byline·reporter가 들어간 요소)과 기자 페이지 링크
//   ② 메타태그·구조화 데이터(JSON-LD)의 author
//   ③ 본문 마지막 부분의 '홍길동 기자' 또는 '홍길동 기자 (이메일)' 표기
// 기자 이메일은 공개 저장소에 쌓이지 않도록 저장하지 않습니다.

import * as cheerio from "cheerio";
import { isPlausibleName } from "./outlet";

const TITLE_WORDS =
  "선임기자|수석기자|전문기자|객원기자|인턴기자|수습기자|사진기자|영상기자|기자|특파원|앵커|논설위원|논설실장|해설위원|에디터|칼럼니스트|대기자|PD";
const NAME = "[가-힣]{2,4}";

// 이름이 아닌데 '○○ 기자' 형태로 잡히는 말
const NOT_NAMES = new Set([
  "뉴스", "사진", "영상", "그래픽", "취재", "본사", "편집", "담당", "현지", "전문", "객원", "수석", "선임", "인턴", "수습",
  "사진부", "디지털", "온라인", "제공", "최고", "책임", "책임연구", "연구", "연구원", "위원", "논설", "해설", "대기",
  "기자", "특파", "산업부", "경제부", "사회부", "유통부", "생활", "문화부", "국제부", "정치부", "기획", "특별", "보도",
  "공동", "종합", "이메일", "메일", "문의", "제보", "저작권", "구독", "무단", "배포", "단독", "속보", "통신", "일보", "신문", "방송", "매체", "경제", "산업", "데스크", "팀장", "부장", "차장",
]);

function push(arr: string[], n: string) {
  const name = n.replace(/[^가-힣]/g, "");
  if (name.length < 2 || name.length > 4 || NOT_NAMES.has(name) || !isPlausibleName(name) || arr.includes(name)) return;
  // 직함·부서로 끝나는 말 제외 (예: '책임연구원', '유통부장')
  if (/(부|팀|실|국|원|장|사|소)$/.test(name) && name.length >= 3 && /부장|팀장|실장|국장|연구원|원장|사장|소장/.test(name)) return;
  arr.push(name);
}

/** '홍길동 기자', '홍길동·김철수 기자' 같은 문자열에서 이름만 추출 */
export function namesFrom(text: string): string[] {
  const out: string[] = [];
  const clean = text.replace(/\s+/g, " ");
  const group = new RegExp(`((?:${NAME}\\s?[·,ㆍ/]\\s?)+${NAME})\\s?(?:${TITLE_WORDS})`, "g");
  for (const m of clean.matchAll(group)) for (const n of m[1].split(/[·,ㆍ/]/)) push(out, n.trim());
  const single = new RegExp(`(?<![가-힣])(${NAME})\\s?(?:${TITLE_WORDS})(?![가-힣])`, "g");
  for (const m of clean.matchAll(single)) push(out, m[1]);
  return out;
}

/** 이메일 바로 앞의 이름: '홍길동 기자 hong@...' / '홍길동 (hong@...)' */
function namesNearEmail(text: string): string[] {
  const out: string[] = [];
  const re = new RegExp(`(?<![가-힣])(${NAME})\\s?(?:${TITLE_WORDS})?\\s*[(\\[]?\\s*[\\w.+-]+@[\\w-]+\\.[\\w.]+`, "g");
  for (const m of text.replace(/\s+/g, " ").matchAll(re)) push(out, m[1]);
  return out;
}

/** 이름만 들어 있는 짧은 텍스트 ('홍길동', '홍길동 기자') */
function bareName(t: string): string | null {
  const s = t.replace(/\s+/g, " ").trim();
  const m = new RegExp(`^(${NAME})(?:\\s?(?:${TITLE_WORDS}))?$`).exec(s);
  return m ? m[1] : null;
}

const JOURNALIST_SEL =
  '[class*="journalist_name"], [class*="journalist-name"], .media_end_head_journalist_name, .byline_s, .byline_p, [class*="byline"], [class*="reporter"], [class*="journalist"]';

/** 기사 HTML에서 기자명 목록 (없으면 빈 배열) */
export function parseBylines(html: string): string[] {
  const $ = cheerio.load(html);
  const names: string[] = [];

  // ① 기자 영역 + 기자 페이지 링크
  $(JOURNALIST_SEL).each((_, el) => {
    const t = $(el).text();
    if (t.length > 200) return; // 큰 영역(본문 전체 등)은 건너뜀
    const one = bareName(t);
    if (one) push(names, one);
    else namesFrom(t).forEach((n) => push(names, n));
  });
  $('a[href*="/journalist/"]').each((_, el) => {
    const one = bareName($(el).text());
    if (one) push(names, one);
  });
  if (names.length) return names.slice(0, 4);

  // ①-2 페이지 스크립트에 들어 있는 기자 정보 (기자 영역이 화면에서 나중에 그려지는 경우)
  const keyRe = /["'](?:journalistName|journalist_name|reporterName|reporter_name|writerName|writer_name|bylineName|byline)["']\s*:\s*["']([가-힣]{2,4})(?:\s?기자)?["']/g;
  for (const m of html.matchAll(keyRe)) push(names, m[1]);
  if (names.length) return names.slice(0, 4);

  // ② 메타태그 · JSON-LD
  const metas = [
    'meta[property="dable:author"]',
    'meta[name="author"]',
    'meta[property="article:author"]',
    'meta[property="og:article:author"]',
    'meta[name="twitter:creator"]',
  ]
    .map((s) => $(s).attr("content") ?? "")
    .join("|");
  // 네이버 기사 메타태그의 author는 '한국경제 | 네이버'처럼 매체명이라, '○○○ 기자' 형태만 인정
  for (const n of namesFrom(metas)) push(names, n);
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const j = JSON.parse($(el).text());
      const authors = ([] as unknown[]).concat((j as { author?: unknown }).author ?? []);
      for (const a of authors) {
        const n = typeof a === "string" ? a : (a as { name?: string })?.name;
        const one = n ? bareName(n) : null;
        if (one) push(names, one);
      }
    } catch {
      /* 무시 */
    }
  });
  if (names.length) return names.slice(0, 4);

  // ③ 본문 끝 표기
  const body = $("#dic_area, #newsct_article, #articeBody, article").first().text() || $("body").text();
  // 방송사 기사 끝의 제보 안내('▷ 전화 … ▷ 이메일 …')는 이름이 아니므로 잘라냄
  const cleanBody = body.replace(/(?:▷|☞|■)?\s*(?:전화|이메일|카카오톡|카톡|메일|제보)\s*[:：]?\s*[\w.+-]*@?[\w.-]*\s*/g, " ");
  const tail = cleanBody.slice(-600);
  // 방송 리포트 끝맺음: 'MBC뉴스 홍길동입니다'
  const signOff = new RegExp(`(?:MBC|KBS|SBS|JTBC|YTN|MBN|TV조선|채널A|연합뉴스TV|OBS|뉴스)\\s?뉴스\\s?(${NAME})입니다`, "g");
  for (const m of cleanBody.matchAll(signOff)) push(names, m[1]);
  for (const n of namesNearEmail(tail)) push(names, n);
  if (!names.length) for (const n of namesFrom(tail)) push(names, n);
  // 본문 첫머리: '(서울=연합뉴스) 홍길동 기자 =', '[이데일리 홍길동 기자]' — 사진 설명이 앞에 붙는 경우가 많아 400자까지
  const head = body.replace(/\s+/g, " ").trim().slice(0, 400);
  if (!names.length) {
    // '(부에노스아이레스=연합뉴스) 김선정 특파원' / '(서울=뉴스1) 홍길동 기자'
    for (const m of head.matchAll(new RegExp(`=\\s?[가-힣A-Za-z0-9]+\\)\\s?(${NAME})(?![가-힣])`, "g"))) push(names, m[1]);
  }
  if (!names.length) for (const n of namesFrom(head)) push(names, n);
  return names.slice(0, 4);
}

/** 기사 페이지에 들어 있는 네이버 기자 ID ('언론사코드/기자ID') — 이름이 화면에서 나중에 채워지는 경우 기자 페이지로 이름을 확인 */
export function journalistIds(html: string, oid: string): string[] {
  const ids = new Set<string>();
  for (const m of html.matchAll(/data-journalist-?id=["'](\d+)["']/gi)) ids.add(`${oid}/${m[1]}`);
  for (const m of html.matchAll(/journalist\/(\d{3})\/(\d+)/g)) if (m[1] === oid) ids.add(`${m[1]}/${m[2]}`);
  for (const m of html.matchAll(/["']journalistId["']\s*:\s*["']?(\d+)/g)) ids.add(`${oid}/${m[1]}`);
  return [...ids].slice(0, 3);
}

/** 네이버 기자 페이지(media.naver.com/journalist/언론사/ID)에서 이름 */
export function parseJournalistPage(html: string): string | null {
  const $ = cheerio.load(html);
  const cands = [
    $('[class*="journalist_name"], [class*="journalistcard_summary_name"], [class*="profile_name"]').first().text(),
    $('meta[property="og:title"]').attr("content") ?? "",
    $("title").text(),
  ];
  for (const c of cands) {
    const m = new RegExp(`(${NAME})\\s?(?:${TITLE_WORDS})?(?:\\s|$|[-|·])`).exec(c.trim());
    if (m) {
      const arr: string[] = [];
      push(arr, m[1]);
      if (arr.length) return arr[0];
    }
  }
  return null;
}

/** 네이버 기사 화면의 '기사원문' 링크 (언론사 원문 페이지) */
export function originUrl(html: string): string | null {
  const $ = cheerio.load(html);
  const href = $('a.media_end_head_origin_link, a[class*="origin_link"]').first().attr("href");
  return href && /^https?:\/\//.test(href) ? href : null;
}

/**
 * 언론사 원문 페이지에서 기자명 — 네이버 화면에서 이름을 못 읽을 때 쓰는 마지막 경로.
 * 언론사 페이지는 메타태그(author)나 바이라인 영역에 기자명을 그대로 두는 경우가 많음.
 * 매체명·일반 단어는 이름 판별(isPlausibleName)에서 걸러짐.
 */
export function parsePublisherPage(html: string): string[] {
  const $ = cheerio.load(html);
  const names: string[] = [];
  const take = (t: string) => {
    for (const part of t.split(/[|,·/]/)) {
      const one = bareName(part);
      if (one) push(names, one);
      else namesFrom(part).forEach((n) => push(names, n));
    }
  };
  // ① 메타태그
  for (const sel of ['meta[property="dable:author"]', 'meta[name="author"]', 'meta[property="article:author"]', 'meta[name="byl"]', 'meta[name="dc.creator"]', 'meta[property="og:article:author"]']) {
    const c = $(sel).attr("content");
    if (c && !/^https?:/.test(c)) take(c);
  }
  // ② JSON-LD
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const j = JSON.parse($(el).text());
      for (const item of ([] as unknown[]).concat(j)) {
        for (const a of ([] as unknown[]).concat((item as { author?: unknown })?.author ?? [])) {
          const n = typeof a === "string" ? a : (a as { name?: string })?.name;
          if (n) take(n);
        }
      }
    } catch {
      /* 무시 */
    }
  });
  if (names.length) return names.slice(0, 3);
  // ③ 바이라인 영역
  $('[class*="byline"], [id*="byline"], [class*="writer"], [class*="reporter"], [class*="journalist"], [class*="author"]').each((_, el) => {
    const t = $(el).text().replace(/\s+/g, " ").trim();
    if (!t || t.length > 120) return;
    const one = bareName(t);
    if (one) push(names, one);
    else {
      namesNearEmail(t).forEach((n) => push(names, n));
      namesFrom(t).forEach((n) => push(names, n));
    }
  });
  if (names.length) return names.slice(0, 3);
  // ④ 기사 본문 첫머리·끝 (본문 영역을 찾았을 때만 — 사이드바의 다른 기자 이름을 잡지 않도록)
  const body = $('[itemprop="articleBody"], #article-view-content-div, #articleBody, #articeBody, .article_body, .article-body, #news_body_area, .news_body, #textBody, .view_con, article').first().text().replace(/\s+/g, " ").trim();
  if (body.length > 200) {
    namesNearEmail(body.slice(-800)).forEach((n) => push(names, n));
    if (!names.length) namesFrom(body.slice(-500)).forEach((n) => push(names, n));
    if (!names.length) namesFrom(body.slice(0, 300)).forEach((n) => push(names, n));
  }
  return names.slice(0, 3);
}

/** 기자명을 못 찾았을 때 원인 파악용 요약 (이메일은 지워서 저장) */
export function bylineDebug(html: string) {
  const $ = cheerio.load(html);
  const strip = (s: string) => s.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]").replace(/\s+/g, " ").trim();
  const classes = new Set<string>();
  $("[class]").each((_, el) => {
    for (const c of ($(el).attr("class") ?? "").split(/\s+/)) if (/journalist|byline|reporter|writer|author|media_end_head/i.test(c)) classes.add(c);
  });
  const samples: string[] = [];
  $(JOURNALIST_SEL).each((_, el) => {
    if (samples.length < 6) samples.push(`${($(el).attr("class") ?? "").slice(0, 60)} → ${strip($(el).text()).slice(0, 80)}`);
  });
  const metas = $("meta")
    .map((_, el) => [$(el).attr("property") ?? $(el).attr("name") ?? "", $(el).attr("content") ?? ""])
    .get()
    .reduce<string[]>((acc, v, i, arr) => (i % 2 === 0 && /author|creator|writer|reporter/i.test(String(v)) ? [...acc, `${v}=${strip(String(arr[i + 1]))}`] : acc), []);
  const body = $("#dic_area, #newsct_article, article").first().text() || $("body").text();
  // 원본 HTML에서 '기자'·journalist 주변 (본문 밖에 숨어 있는 기자 정보 확인용)
  const rawHits: string[] = [];
  for (const m of html.matchAll(/journalist|reporter|기자/g)) {
    if (rawHits.length >= 8) break;
    const i = m.index ?? 0;
    const snip = strip(html.slice(Math.max(0, i - 80), i + 60)).replace(/<[^>]{0,200}>/g, " ");
    if (/[가-힣]{2,4}\s?기자|journalist[^_]|reporter/.test(snip) && !rawHits.includes(snip)) rawHits.push(snip.slice(0, 160));
  }
  // 기자 영역 원본 구조 (이름이 어디에 있는지 확인용)
  const around = (needle: string) => {
    const i = html.indexOf(needle);
    return i < 0 ? "" : strip(html.slice(i, i + 500));
  };
  return {
    rawHits,
    headJournalistHtml: around('class="media_end_head_journalist'),
    cardHtml: around("_JOURNALIST_CARD"),
    origin: originUrl(html),
    ids: [...html.matchAll(/data-journalist-?id=["'](\d+)["']/gi)].map((m) => m[1]).slice(0, 3),
    title: strip($("title").text()).slice(0, 80),
    length: html.length,
    hasDicArea: $("#dic_area").length > 0,
    classes: [...classes].slice(0, 25),
    samples,
    metas,
    head: strip(body).slice(0, 160),
    tail: strip(body.slice(-300)),
  };
}
