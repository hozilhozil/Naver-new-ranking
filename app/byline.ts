// 네이버 기사 본문 페이지(n.news.naver.com/article/언론사/기사번호)에서 기자명을 찾습니다.
// 여러 방법을 차례로 시도합니다: 바이라인 영역 → 메타태그 → 본문 끝 '홍길동 기자' 표기.
// 기자 이메일은 공개 저장소에 쌓이지 않도록 저장하지 않습니다(기자 프로필에서 원문 기사 링크로 확인).

import * as cheerio from "cheerio";

const TITLE_WORDS = "선임기자|수석기자|전문기자|객원기자|인턴기자|사진기자|영상기자|기자|특파원|앵커|논설위원|논설실장|위원|에디터|칼럼니스트|대기자|PD";
const NAME = "[가-힣]{2,4}";

/** '홍길동 기자', '홍길동·김철수 기자' 같은 문자열에서 이름만 추출 */
export function namesFrom(text: string): string[] {
  const out: string[] = [];
  const clean = text.replace(/\s+/g, " ");
  // '홍길동·김철수 기자' / '홍길동, 김철수 기자'
  const group = new RegExp(`((?:${NAME}\\s?[·,ㆍ/]\\s?)+${NAME})\\s?(?:${TITLE_WORDS})`, "g");
  for (const m of clean.matchAll(group)) {
    for (const n of m[1].split(/[·,ㆍ/]/)) push(out, n.trim());
  }
  const single = new RegExp(`(${NAME})\\s?(?:${TITLE_WORDS})(?![가-힣])`, "g");
  for (const m of clean.matchAll(single)) push(out, m[1]);
  return out;
}

const NOT_NAMES = new Set(["뉴스", "사진", "영상", "그래픽", "취재", "본사", "편집", "담당", "현지", "전문", "객원", "수석", "선임", "인턴", "사진부", "디지털", "온라인", "제공"]);
function push(arr: string[], n: string) {
  const name = n.replace(/[^가-힣]/g, "");
  if (name.length < 2 || name.length > 4 || NOT_NAMES.has(name) || arr.includes(name)) return;
  arr.push(name);
}

/** 기사 HTML에서 기자명 목록 (없으면 빈 배열) */
export function parseBylines(html: string): string[] {
  const $ = cheerio.load(html);

  // 1) 기사 상단 기자 영역 (네이버 뉴스 공통 마크업)
  const head = $(".media_end_head_journalist_name, .byline_s, .byline_p, .media_end_head_journalist, .journalistcard_summary_name")
    .map((_, el) => $(el).text())
    .get()
    .join(" ");
  let names = namesFrom(head);
  if (!names.length) {
    // 기자 영역에 '기자' 표기 없이 이름만 있는 경우
    $(".media_end_head_journalist_name, .journalistcard_summary_name").each((_, el) => {
      const t = $(el).text().trim();
      if (/^[가-힣]{2,4}$/.test(t)) push(names, t);
    });
  }
  if (names.length) return names;

  // 2) 메타태그
  const meta = [
    $('meta[property="dable:author"]').attr("content"),
    $('meta[name="author"]').attr("content"),
    $('meta[property="article:author"]').attr("content"),
  ]
    .filter(Boolean)
    .join(" ");
  names = namesFrom(meta);
  if (!names.length) {
    for (const part of meta.split(/[|,]/)) {
      const t = part.trim();
      if (/^[가-힣]{2,4}$/.test(t)) push(names, t);
    }
  }
  if (names.length) return names;

  // 3) 본문 마지막 부분의 '홍길동 기자 (이메일)' 표기
  const body = $("#dic_area, #newsct_article, article").first().text();
  return namesFrom(body.slice(-400));
}
