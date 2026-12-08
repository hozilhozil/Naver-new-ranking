// 네이버 기사 본문 페이지(n.news.naver.com/article/언론사/기사번호)에서 기자명을 찾습니다.
// 여러 경로를 차례로 시도합니다:
//   ① 기자 영역(class에 journalist·byline·reporter가 들어간 요소)과 기자 페이지 링크
//   ② 메타태그·구조화 데이터(JSON-LD)의 author
//   ③ 본문 마지막 부분의 '홍길동 기자' 또는 '홍길동 기자 (이메일)' 표기
// 기자 이메일은 공개 저장소에 쌓이지 않도록 저장하지 않습니다.

import * as cheerio from "cheerio";
import { isOutletName } from "./outlet";

const TITLE_WORDS =
  "선임기자|수석기자|전문기자|객원기자|인턴기자|수습기자|사진기자|영상기자|기자|특파원|앵커|논설위원|논설실장|해설위원|에디터|칼럼니스트|대기자|PD";
const NAME = "[가-힣]{2,4}";

// 이름이 아닌데 '○○ 기자' 형태로 잡히는 말
const NOT_NAMES = new Set([
  "뉴스", "사진", "영상", "그래픽", "취재", "본사", "편집", "담당", "현지", "전문", "객원", "수석", "선임", "인턴", "수습",
  "사진부", "디지털", "온라인", "제공", "최고", "책임", "책임연구", "연구", "연구원", "위원", "논설", "해설", "대기",
  "기자", "특파", "산업부", "경제부", "사회부", "유통부", "생활", "문화부", "국제부", "정치부", "기획", "특별", "보도",
  "공동", "종합", "단독", "속보", "통신", "일보", "신문", "방송", "매체", "경제", "산업", "데스크", "팀장", "부장", "차장",
]);

function push(arr: string[], n: string) {
  const name = n.replace(/[^가-힣]/g, "");
  if (name.length < 2 || name.length > 4 || NOT_NAMES.has(name) || isOutletName(name) || arr.includes(name)) return;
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
  const tail = body.slice(-600);
  for (const n of namesNearEmail(tail)) push(names, n);
  if (!names.length) for (const n of namesFrom(tail)) push(names, n);
  // 본문 첫머리: '(서울=연합뉴스) 홍길동 기자 =', '[이데일리 홍길동 기자]'
  if (!names.length) for (const n of namesFrom(body.replace(/\s+/g, " ").trim().slice(0, 160))) push(names, n);
  return names.slice(0, 4);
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
  return {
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
