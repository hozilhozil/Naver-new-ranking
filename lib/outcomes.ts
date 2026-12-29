// 성과 기록 — 기획 → 피칭 → 게재 → 대문·면탑까지, 'AI로 일하기'를 숫자로 보여주기 위한 기록

export const STAGES = ["기획", "피칭", "수락", "게재", "보류·거절"] as const;
export type Stage = (typeof STAGES)[number];
export const PLACEMENTS = ["미정", "대문(포털 메인)", "면탑(지면 1면·섹션 톱)", "일반 게재", "온라인만"] as const; // 예전 기록 호환용 — 새 기록은 daemun·myeontap 체크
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
  daemun: boolean; // 대문(포털 메인) 노출
  myeontap: boolean; // 면탑(지면 1면·섹션 톱)
  stats: StatSnap[]; // 게재 기사 반응 추적 (댓글·공감·랭킹) — 시간순
  minutes: number | null; // 이번에 걸린 시간(분): 기획~기획자료 완성
  baselineMinutes: number | null; // 같은 일을 기존 방식으로 하면 걸리는 시간(분)
  memo: string;
};

export type StatSnap = { at: string; comments: number | null; reactions: number | null; like: number | null; rank: number | null };

/** 예전 기록(placement 문자열)을 대문·면탑 체크로 맞춤 */
export const normalizeOutcome = (o: Outcome): Outcome => ({
  ...o,
  daemun: o.daemun ?? /대문/.test(o.placement ?? ""),
  myeontap: o.myeontap ?? /면탑/.test(o.placement ?? ""),
  stats: o.stats ?? [],
});
export const lastStat = (o: Outcome) => o.stats?.[o.stats.length - 1] ?? null;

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
  daemun: false,
  myeontap: false,
  stats: [],
  minutes: null,
  baselineMinutes: null,
  memo: "",
});

/* ---------- 요약 ---------- */
export type Summary = {
  total: number;
  pitched: number; // 피칭 이후 단계
  published: number;
  topPlacement: number; // 대문 또는 면탑 (기사 수)
  daemun: number;
  myeontap: number;
  comments: number; // 게재 기사 최신 댓글 합
  reactions: number; // 게재 기사 최신 공감 합
  ranked: number; // 네이버 언론사별 많이 본 뉴스 TOP5 진입 (게재 기사)
  rankRate: number | null; // 랭킹 진입률 = TOP5 진입 / 피칭
  publishRate: number | null; // 게재 / 피칭
  avgMinutes: number | null;
  avgBaseline: number | null;
  savedPct: number | null; // 시간 단축률
};
/** '랭킹 진입'으로 치는 순위 (언론사별 많이 본 뉴스 TOP5) */
export const RANK_TOP = 5;
const PITCHED: Stage[] = ["피칭", "수락", "게재", "보류·거절"];
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function summarize(list0: Outcome[]): Summary {
  const list = list0.map(normalizeOutcome);
  const pitched = list.filter((o) => PITCHED.includes(o.stage)).length;
  const published = list.filter((o) => o.stage === "게재").length;
  const timed = list.filter((o) => o.minutes && o.baselineMinutes);
  const am = avg(timed.map((o) => o.minutes!));
  const ab = avg(timed.map((o) => o.baselineMinutes!));
  return {
    total: list.length,
    pitched,
    published,
    topPlacement: list.filter((o) => o.stage === "게재" && (o.daemun || o.myeontap)).length,
    daemun: list.filter((o) => o.stage === "게재" && o.daemun).length,
    myeontap: list.filter((o) => o.stage === "게재" && o.myeontap).length,
    comments: list.reduce((s, o) => s + (lastStat(o)?.comments ?? 0), 0),
    reactions: list.reduce((s, o) => s + (lastStat(o)?.reactions ?? 0), 0),
    ranked: list.filter((o) => o.stage === "게재" && o.naverRank != null && o.naverRank <= RANK_TOP).length,
    rankRate: pitched ? list.filter((o) => o.stage === "게재" && o.naverRank != null && o.naverRank <= RANK_TOP).length / pitched : null,
    publishRate: pitched ? published / pitched : null,
    avgMinutes: am,
    avgBaseline: ab,
    savedPct: am != null && ab ? 1 - am / ab : null,
  };
}

/* ---------- 엑셀 ---------- */
export async function exportOutcomesXlsx(list: Outcome[]) {
  const XLSX = await import("xlsx");
  const rows = list.map(normalizeOutcome).map((o) => ({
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
    대문: o.daemun ? "O" : "",
    면탑: o.myeontap ? "O" : "",
    댓글: lastStat(o)?.comments ?? "",
    공감: lastStat(o)?.reactions ?? "",
    "네이버 랭킹 최고 순위": o.naverRank ?? "",
    게재기사: o.publishedTitle,
    기사주소: o.url,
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
    ["대문", s.daemun, tool.daemun, base.daemun],
    ["면탑", s.myeontap, tool.myeontap, base.myeontap],
    ["네이버 랭킹 TOP5 진입", s.ranked, tool.ranked, base.ranked],
    ["랭킹 진입률(TOP5/피칭)", pct(s.rankRate), pct(tool.rankRate), pct(base.rankRate)],
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sum), "요약");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "성과 기록");
  XLSX.writeFile(wb, `성과기록_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/* ---------- 목표 ---------- */
export const GOAL_KEYS = [
  { key: "daemun", label: "대문" },
  { key: "myeontap", label: "면탑" },
  { key: "published", label: "게재" },
  { key: "pitched", label: "피칭" },
] as const;
export type GoalKey = (typeof GOAL_KEYS)[number]["key"];
/** year: 연간 목표 (0이면 월 목표 합계로 계산) · months: 1~12월 각각의 목표 */
export type Goals = { year: Record<GoalKey, number>; months: Record<GoalKey, number[]>; month?: Record<GoalKey, number> };
const zeros = () => Array.from({ length: 12 }, () => 0);
export const emptyGoals = (): Goals => ({
  year: { daemun: 0, myeontap: 0, published: 0, pitched: 0 },
  months: { daemun: zeros(), myeontap: zeros(), published: zeros(), pitched: zeros() },
});
/** 저장된 목표를 현재 형식으로 (예전 '매달 같은 월 목표'는 12개월에 똑같이 채움) */
export function normalizeGoals(g: Partial<Goals> | null | undefined): Goals {
  const e = emptyGoals();
  if (!g) return e;
  const out: Goals = { year: { ...e.year, ...(g.year ?? {}) }, months: { ...e.months } };
  for (const { key } of GOAL_KEYS) {
    const arr = g.months?.[key];
    out.months[key] = Array.isArray(arr) && arr.length === 12 ? arr.map((v) => Number(v) || 0) : zeros().map(() => g.month?.[key] ?? 0);
  }
  return out;
}
/** 연간 목표: 직접 정한 값, 없으면 월 목표 합계 */
export const yearGoal = (g: Goals, k: GoalKey) => g.year[k] || g.months[k].reduce((a, b) => a + b, 0);

/** 월별 실적 (기준일: 게재는 게재일, 피칭은 피칭일, 없으면 등록일) */
export function monthly(list0: Outcome[], year: number) {
  const list = list0.map(normalizeOutcome);
  const months = Array.from({ length: 12 }, (_, i) => ({ m: i + 1, pitched: 0, published: 0, daemun: 0, myeontap: 0, ranked: 0, comments: 0, reactions: 0 }));
  for (const o of list) {
    const pd = o.pitchDate || o.createdAt.slice(0, 10);
    if (["피칭", "수락", "게재", "보류·거절"].includes(o.stage) && +pd.slice(0, 4) === year) months[+pd.slice(5, 7) - 1].pitched++;
    if (o.stage === "게재") {
      const d = o.publishDate || pd;
      if (+d.slice(0, 4) !== year) continue;
      const m = months[+d.slice(5, 7) - 1];
      m.published++;
      if (o.daemun) m.daemun++;
      if (o.myeontap) m.myeontap++;
      if (o.naverRank != null && o.naverRank <= RANK_TOP) m.ranked++;
      m.comments += lastStat(o)?.comments ?? 0;
      m.reactions += lastStat(o)?.reactions ?? 0;
    }
  }
  return months;
}
