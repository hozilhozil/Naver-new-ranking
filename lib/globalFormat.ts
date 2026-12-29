// 글로벌 이슈 갭 데이터 형식 (수집 스크립트·API·화면 공용)
//
// data/global/index.json          { updatedAt, dates: [...], failed: [...] }
// data/global/2025-03.json        { "2025-03-01": GlobalDay, ... }

/** [제목, 매체, 링크] */
export type Headline = [string, string, string];

export type GlobalIssue = {
  id: string; // 사전 항목 id
  name: string; // 화면 표시 이름(한국어)
  en: string; // 대표 영어 이름
  cat: string; // 분류
  n: number; // 해외 기사 수(그날)
  sources: string[]; // 해외 매체 목록
  heads: Headline[]; // 해외 대표 기사 (최대 6)
  kr: number; // 국내 기사 수 (그날 전후 -1일 ~ +3일, 최대 100)
  krHeads: Headline[]; // 국내 대표 기사 (최대 3)
  rank: boolean; // 같은 기간 네이버 '많이 본 뉴스'에 오른 적 있는지
};

export type GlobalDay = {
  date: string;
  fetchedAt: string;
  krCheckedAt: string;
  total: number; // 그날 수집한 해외 패션 기사 수
  issues: GlobalIssue[];
  tv?: number; // 트렌드·소비 사전 반영 버전 (없으면 트렌드 수집 전 데이터)
};

export type GlobalMonth = Record<string, GlobalDay>;
export type GlobalIndex = { updatedAt: string; dates: string[]; failed: string[] };

export const GLOBAL_START = "2025-01-01";
export const globalMonthPath = (month: string) => `global/${month}.json`;

/** 갭 상태: 해외에선 화제인데 국내 기사가 없거나 적은 정도 */
export type GapLevel = "none" | "low" | "covered";
export function gapLevel(i: Pick<GlobalIssue, "kr" | "sources">): GapLevel {
  if (i.kr === 0) return "none";
  if (i.kr <= 3 || i.kr * 2 < i.sources.length) return "low";
  return "covered";
}
export const GAP_LABEL: Record<GapLevel, string> = { none: "국내 미보도", low: "국내 보도 적음", covered: "국내 보도됨" };

/** 갭 점수: 해외 매체 수가 많고 국내 기사가 적을수록 큼 */
export const gapScore = (i: Pick<GlobalIssue, "kr" | "sources">) => Math.round((i.sources.length * 10) / (1 + i.kr));
