// 아카이브(저장소 data/ 폴더) 파일 형식 — 수집 스크립트와 API가 함께 사용합니다.
//
// data/index.json                       { updatedAt, dates: ["2024-01-01", ...], skipped: [...] }
// data/presses.json                     { "001": { n: "연합뉴스", logo: "..." }, ... }
// data/daily/2026/2026-12-03.json       DailyFile
// data/topics/fashion/2026-12.json      TopicRow[]

import type { PressRanking, RankingResponse } from "./naver";

/** [순위, 제목, 기사번호(aid)] — 기사 URL은 https://n.news.naver.com/article/{언론사코드}/{aid} */
export type CompactArticle = [number, string, string];

export type DailyFile = {
  date: string; // YYYY-MM-DD
  label: string | null; // 네이버 집계 기준 표기
  fetchedAt: string;
  p: { c: string; n: string; s: "p" | "m"; a: CompactArticle[] }[];
};

/** [날짜, 언론사코드, 순위, 제목, aid] */
export type TopicRow = [string, string, number, string, string];

/** 기간별 주제 조회 API 응답 항목 */
export type TopicItem = { date: string; pressCode: string; pressName: string; rank: number; title: string; url: string };

export type IndexFile = { updatedAt: string; dates: string[]; skipped: string[]; notFound?: string[] };
export type PressesFile = Record<string, { n: string; logo: string | null }>;

export const articleUrl = (code: string, aid: string) => `https://n.news.naver.com/article/${code}/${aid}`;
export const aidOf = (url: string) => /\/article\/\d{3}\/(\d{10})/.exec(url)?.[1] ?? "";

/** 기자명: { "언론사코드/기사번호": ["홍길동", ...] } — 월별 파일 */
export type BylineFile = Record<string, string[]>;
// v4: 판별 경로 보강(스크립트·본문 첫머리·모바일 주소)으로 다시 수집. v3: 매체명('네이버'·'한국경제')이 기자명으로 잘못 저장된 문제를 고치면서 저장 위치를 새로 시작 (bylines/, bylines2/는 쓰지 않음)
export const bylinePath = (month: string) => `bylines4/${month}.json`; // month = YYYY-MM

export const dailyPath = (date: string) => `daily/${date.slice(0, 4)}/${date}.json`;
export const topicPath = (topic: string, month: string) => `topics/${topic}/${month}.json`; // month = YYYY-MM

export function toDaily(date: string, r: RankingResponse): DailyFile {
  return {
    date,
    label: r.aggregatedLabel,
    fetchedAt: r.fetchedAt,
    p: r.presses.map((p) => ({
      c: p.pressCode,
      n: p.pressName,
      s: p.source === "press" ? "p" : "m",
      a: p.articles.map((a) => [a.rank, a.title, aidOf(a.url)] as CompactArticle).filter((a) => a[2]),
    })),
  };
}

export function fromDaily(d: DailyFile, presses: PressesFile): RankingResponse {
  const list: PressRanking[] = d.p.map((p) => ({
    pressName: p.n,
    pressCode: p.c,
    logo: presses[p.c]?.logo ?? null,
    source: p.s === "p" ? "press" : "main",
    articles: p.a.map(([rank, title, aid]) => ({ rank, title, url: articleUrl(p.c, aid), thumbnail: null })),
  }));
  return {
    date: d.date.replaceAll("-", ""),
    aggregatedLabel: d.label,
    aggregatedAt: d.fetchedAt,
    fetchedAt: d.fetchedAt,
    pressCount: list.length,
    presses: list,
    errors: [],
  };
}
