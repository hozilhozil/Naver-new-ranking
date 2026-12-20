// 성과 기록 — 기획 → 피칭 → 게재 → 대문·면탑까지, 'AI로 일하기'를 숫자로 보여주기 위한 기록

export const STAGES = ["기획", "피칭", "수락", "게재", "보류·거절"] as const;
export type Stage = (typeof STAGES)[number];
export const PLACEMENTS = ["미정", "대문(포털 메인)", "면탑(지면 1면·섹션 톱)", "일반 게재", "온라인만"] as const;
export type Placement = (typeof PLACEMENTS)[number];
export const TOOLS = ["트렌드 리포트", "랭킹 분석", "글로벌 이슈 갭", "헤드라인 스튜디오", "기획 자료 AI", "기자 추천", "마스터플랜"] as const;
export type ToolUsed = (typeof TOOLS)[number];

export type Outcome = {
  id: string;
  createdAt: string;
  updatedAt: string;
  owner: string; // 담당자
  brand: string;
  kind: "기획기사" | "보도자료";
  headline: string;
  method: "툴 활용" | "기존 방식"; // 비교용
  tools: ToolUsed[];
  reviewed: boolean; // AI 초안을 사람이 검수했는지
  reporter: string; // 피칭 기자 (이름)
  press: string; // 매체
  pitchDate: string;
  stage: Stage;
  publishDate: string;
  url: string; // 게재 기사 주소
  publishedTitle: string;
  placement: Placement;
  naverRank: number | null; // 네이버 언론사별 많이 본 뉴스 최고 순위 (자동 확인)
  minutes: number | null; // 이번에 걸린 시간(분): 기획~기획자료 완성
  baselineMinutes: number | null; // 같은 일을 기존 방식으로 하면 걸리는 시간(분)
  memo: string;
};

export const newOutcome = (owner = ""): Outcome => ({
  id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  owner,
  brand: "",
  kind: "기획기사",
  headline: "",
  method: "툴 활용",
  tools: [],
  reviewed: false,
  reporter: "",
  press: "",
  pitchDate: "",
  stage: "기획",
  publishDate: "",
  url: "",
  publishedTitle: "",
  placement: "미정",
  naverRank: null,
  minutes: null,
  baselineMinutes: null,
  memo: "",
});

/* ---------- 요약 ---------- */
export type Summary = {
  total: number;
  pitched: number; // 피칭 이후 단계
  published: number;
  topPlacement: number; // 대문 + 면탑
  ranked: number; // 네이버 랭킹 진입
  publishRate: number | null; // 게재 / 피칭
  avgMinutes: number | null;
  avgBaseline: number | null;
  savedPct: number | null; // 시간 단축률
};
const PITCHED: Stage[] = ["피칭", "수락", "게재", "보류·거절"];
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function summarize(list: Outcome[]): Summary {
  const pitched = list.filter((o) => PITCHED.includes(o.stage)).length;
  const published = list.filter((o) => o.stage === "게재").length;
  const timed = list.filter((o) => o.minutes && o.baselineMinutes);
  const am = avg(timed.map((o) => o.minutes!));
  const ab = avg(timed.map((o) => o.baselineMinutes!));
  return {
    total: list.length,
    pitched,
    published,
    topPlacement: list.filter((o) => o.stage === "게재" && /대문|면탑/.test(o.placement)).length,
    ranked: list.filter((o) => o.naverRank != null).length,
    publishRate: pitched ? published / pitched : null,
    avgMinutes: am,
    avgBaseline: ab,
    savedPct: am != null && ab ? 1 - am / ab : null,
  };
}

/* ---------- 엑셀 ---------- */
export async function exportOutcomesXlsx(list: Outcome[]) {
  const XLSX = await import("xlsx");
  const rows = list.map((o) => ({
    등록일: o.createdAt.slice(0, 10),
    담당자: o.owner,
    브랜드: o.brand,
    구분: o.kind,
    헤드라인: o.headline,
    방식: o.method,
    활용기능: o.tools.join(", "),
    AI초안검수: o.reviewed ? "완료" : "",
    기자: o.reporter,
    매체: o.press,
    피칭일: o.pitchDate,
    단계: o.stage,
    게재일: o.publishDate,
    게재위치: o.placement,
    "네이버 랭킹 최고 순위": o.naverRank ?? "",
    게재기사: o.publishedTitle,
    기사주소: o.url,
    "소요시간(분)": o.minutes ?? "",
    "기존 방식 예상(분)": o.baselineMinutes ?? "",
    메모: o.memo,
  }));
  const s = summarize(list);
  const tool = summarize(list.filter((o) => o.method === "툴 활용"));
  const base = summarize(list.filter((o) => o.method === "기존 방식"));
  const pct = (x: number | null) => (x == null ? "" : `${Math.round(x * 100)}%`);
  const sum = [
    ["항목", "전체", "툴 활용", "기존 방식"],
    ["기록 수", s.total, tool.total, base.total],
    ["피칭", s.pitched, tool.pitched, base.pitched],
    ["게재", s.published, tool.published, base.published],
    ["게재율(게재/피칭)", pct(s.publishRate), pct(tool.publishRate), pct(base.publishRate)],
    ["대문·면탑", s.topPlacement, tool.topPlacement, base.topPlacement],
    ["네이버 랭킹 진입", s.ranked, tool.ranked, base.ranked],
    ["평균 소요(분)", s.avgMinutes?.toFixed(0) ?? "", tool.avgMinutes?.toFixed(0) ?? "", base.avgMinutes?.toFixed(0) ?? ""],
    ["시간 단축률", pct(s.savedPct), pct(tool.savedPct), ""],
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sum), "요약");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "성과 기록");
  XLSX.writeFile(wb, `성과기록_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
