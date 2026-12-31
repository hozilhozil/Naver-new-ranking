import * as cheerio from "cheerio";

/** 네이버 뉴스 기사 주소 → 언론사코드/기사번호 (형식이 다르면 null) */
export function articleKey(url: string): string | null {
  const m = /^https:\/\/(?:n\.news|news|m\.news)\.naver\.com\/(?:mnews\/)?article\/(\d{3})\/(\d{10})/.exec(url);
  return m ? `${m[1]}/${m[2]}` : null;
}

/** 기사 페이지 HTML에서 본문 글자만 뽑음 (사진 설명·스크립트 제외) */
export function extractArticleText(html: string): string {
  const $ = cheerio.load(html);
  const root = $("#dic_area, #newsct_article, #articeBody").first();
  if (!root.length) return "";
  root.find("script, style, .img_desc, .end_photo_org em, .byline, .media_end_head_journalist").remove();
  root.find("br").replaceWith(" ");
  return root.text().replace(/\s+/g, " ").trim().slice(0, 8000);
}

/** 본문에서 검색어 주변 문장 일부 (앞뒤 약 40자) */
export function snippetOf(text: string, q: string): string | null {
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return null;
  const s = Math.max(0, i - 40);
  const e = Math.min(text.length, i + q.length + 40);
  return `${s > 0 ? "…" : ""}${text.slice(s, e)}${e < text.length ? "…" : ""}`;
}
