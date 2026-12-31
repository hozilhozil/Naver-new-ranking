// '기획 자료 준비' — 브랜드·헤드라인으로 근거(트렌드·랭킹·글로벌 이슈)를 모으고, 피칭할 기자를 고르는 계산.
// 여기 있는 계산은 모두 브라우저에서 돌아가고 비용이 들지 않습니다. 문장 작성(AI)은 /api/pitch 에서만 합니다.

import { isRiskWord, riskWordsIn } from "./textClean";
import { tokenize } from "./keywords";
import type { Enriched, Reporter } from "./insights";
import type { TrendPhrase, TrendWeek } from "./trendPhrases";
import type { GlobalDay } from "./globalFormat";
import { gapLevel, GAP_LABEL } from "./globalFormat";
import { ALL_PLAN_BRANDS } from "./elandBrands";
import { isPromo } from "./masterPlan";
import { fitOf } from "./headlineStudio";
import { categoryOf, CATEGORY_LABEL } from "./pressCategories";
import { matchBeat, type BeatIndex } from "./beatList";

/* ---------- 입력 · 근거 · 결과 타입 ---------- */
export type PitchInput = { brand: string; headline: string; subtitle: string; memo: string };

export type EvidenceTrend = { phrase: string; signal?: string; field: string; when: string; articles: number; presses: number; sample: string };
export type EvidenceArticle = { date: string; press: string; rank: number; title: string; url: string; eland: boolean; risk?: string[] /* 논란·사고 단어 — 긍정 근거로 쓰지 말 것 */ };
export type EvidenceGlobal = { date: string; name: string; sources: number; gap: string; head: string };
export type Evidence = {
  keywords: string[];
  bridge: string | null; // 소재 → 브랜드 연결고리 (헤드라인 스튜디오)
  recentTrends: EvidenceTrend[]; // 최근 4주 전체 분야 흐름
  seasonTrends: EvidenceTrend[]; // 과거 같은 달 흐름
  articles: EvidenceArticle[]; // 관련 패션 랭킹 기사
  global: EvidenceGlobal[]; // 관련 해외 이슈
};

export type PitchDoc = {
  planSentence: string; // 기획 문장 (노션 틀)
  headline: string;
  subtitles: string[];
  background: string; // 기획 배경
  direction: string; // 기획 방향 · 핵심 메시지
  materials: string[]; // 넣으면 좋을 소재
  outline: { title: string; body: string }[]; // 기사 구성안
  quote: string; // 관계자 멘트 방향
  checklist: string[]; // 내부 확인 필요 항목
  pitchNote: string; // 기자 피칭 포인트
};
export const DOC_SECTIONS: { key: keyof PitchDoc; label: string }[] = [
  { key: "planSentence", label: "기획 문장" },
  { key: "background", label: "기획 배경" },
  { key: "direction", label: "기획 방향 · 핵심 메시지" },
  { key: "materials", label: "넣으면 좋을 소재" },
  { key: "outline", label: "기사 구성안" },
  { key: "quote", label: "관계자 멘트 방향" },
  { key: "pitchNote", label: "기자 피칭 포인트" },
  { key: "checklist", label: "내부 확인 필요 항목" },
];

/* ---------- 키워드 ---------- */
const GENERIC = new Set(["다시", "요즘", "올해", "이번", "인기", "열풍", "대세", "트렌드", "뜬다", "뜨는", "주목", "증가", "급증", "성장", "브랜드", "패션", "업계", "고객", "소비자", "이유", "비결", "시대", "대신", "아닌", "MZ", "2030", "3040"]);
const BRAND_WORDS = new Set(ALL_PLAN_BRANDS.map((b) => b.name).concat(["이랜드", "이랜드월드"]));

/** 헤드라인·부제에서 주제 키워드 (브랜드명·흔한 말 제외) */
export function topicKeywords(headline: string, subtitle = ""): string[] {
  const out: string[] = [];
  for (const t of [...tokenize(headline), ...tokenize(subtitle)]) {
    if (BRAND_WORDS.has(t) || GENERIC.has(t) || isRiskWord(t) || t.length < 2 || /다$/.test(t) || out.includes(t)) continue;
    out.push(t);
  }
  return out.slice(0, 8);
}
const hits = (text: string, kws: string[]) => kws.filter((k) => text.includes(k));

/* ---------- 근거 모으기 ---------- */
const trendOf = (p: TrendPhrase, when: string): EvidenceTrend => ({
  phrase: p.p,
  signal: p.sig,
  field: p.f,
  when,
  articles: p.n,
  presses: p.pr,
  sample: p.s[0]?.[0] ?? "",
});
type DigestWeek = { week: string; from: string; items: { p: string; sig?: string; f: string; n: number; pr: number; sn: number; t: string }[] };

export function buildEvidence(opts: {
  input: PitchInput;
  rows: Enriched[];
  recentWeeks: TrendWeek[];
  digest: DigestWeek[];
  globalDays: GlobalDay[];
  month: number; // 배포 예정 월 (같은 시기 과거 흐름용)
}): Evidence {
  const { input, rows, recentWeeks, digest, globalDays, month } = opts;
  const kws = topicKeywords(input.headline, input.subtitle);
  const fit = kws.length ? fitOf(kws[0], input.brand) : null;
  const bridge = fit?.ok && fit.bridge ? `${fit.theme?.label ?? kws[0]} → ${fit.bridge.item} · ${fit.bridge.scene}` : null;

  // 최근 4주: 키워드가 들어간 문구 우선, 없으면 생활 분야의 강한 흐름
  const recent: EvidenceTrend[] = [];
  for (const w of recentWeeks.slice(0, 4))
    for (const p of w.phrases) {
      if (isPromo(p.p) || p.f === "사회·정치" || p.f === "경제·증시") continue;
      if (hits(p.p, kws).length && !recent.some((r) => r.phrase === p.p)) recent.push(trendOf(p, `${w.from} 주`));
    }
  if (recent.length < 6)
    for (const w of recentWeeks.slice(0, 2))
      for (const p of w.phrases)
        if ((p.sn ?? 0) >= 2 && p.sig && ["패션", "날씨·시즌"].includes(p.f) && !isPromo(p.p) && !recent.some((r) => r.phrase === p.p))
          recent.push(trendOf(p, `${w.from} 주`));

  // 과거 같은 달: 키워드 일치 또는 이 브랜드와 말이 되게 엮이는 흐름
  const season: EvidenceTrend[] = [];
  for (const w of digest)
    if (+w.from.slice(5, 7) === month)
      for (const it of w.items) {
        // 키워드가 들어간 흐름, 또는 날씨·패션 분야에서 이 브랜드와 엮이는 흐름만 (다이소·콘서트 같은 먼 소재 제외)
        const match = hits(it.p, kws).length > 0;
        const f = match || !["패션", "날씨·시즌"].includes(it.f) ? null : fitOf(it.p, input.brand);
        if (!match && !(f?.ok && f.theme?.id !== "general")) continue;
        if (season.some((s) => s.phrase === it.p)) continue;
        season.push({ phrase: it.p, signal: it.sig, field: it.f, when: `${w.from.slice(0, 4)}년 ${month}월`, articles: it.n, presses: it.pr, sample: it.t });
      }

  // 관련 패션 랭킹 기사: 키워드 일치 수 → 최근 → 순위
  const articles = rows
    .map((r) => ({ r, m: hits(r.title, kws).length }))
    .filter((x) => x.m > 0)
    .sort((a, b) => b.m - a.m || (a.r.date < b.r.date ? 1 : -1) || a.r.rank - b.r.rank)
    .slice(0, 10)
    .map(({ r }) => ({ date: r.date, press: r.pressName, rank: r.rank, title: r.title, url: r.url, eland: r.brands?.some((b) => BRAND_WORDS.has(b)) ?? false, ...(riskWordsIn(r.title).length ? { risk: riskWordsIn(r.title) } : {}) }));

  // 해외 이슈: 이름·기사 제목에 키워드
  const global: EvidenceGlobal[] = [];
  for (const d of globalDays)
    for (const i of d.issues) {
      const text = `${i.name} ${i.en} ${i.heads.map((h) => h[0]).join(" ")}`;
      if (!hits(text, kws).length && !kws.some((k) => i.en.toLowerCase().includes(k.toLowerCase()))) continue;
      if (global.some((g) => g.name === i.name)) continue;
      global.push({ date: d.date, name: i.name, sources: i.sources.length, gap: GAP_LABEL[gapLevel(i)], head: i.heads[0]?.[0] ?? "" });
    }

  return { keywords: kws, bridge, recentTrends: recent.slice(0, 10), seasonTrends: season.slice(0, 8), articles, global: global.slice(0, 6) };
}

/* ---------- 피칭 기자 추천 ---------- */
export type PitchReporter = Reporter & { beat: string; dept: string; category: string; reason: string };

/** 출입기자 + 패션 랭킹 기사 있음 + 이 주제 키워드로는 랭킹 기사가 없는 기자 (A → B → C, 점수순) */
export function recommendReporters(reporters: Reporter[], beatIndex: BeatIndex, keywords: string[], limit = 6): PitchReporter[] {
  if (!beatIndex.size) return [];
  const gradeOrder = { A: 0, B: 1, C: 2 } as const;
  return reporters
    .map((r) => ({ r, b: matchBeat(beatIndex, r.name, r.pressName) }))
    .filter(({ r, b }) => b && r.count > 0 && !r.articles.some((a) => hits(a.title, keywords).length))
    // 대문·면탑 기획기사라 산업·유통형 기자 먼저, 그다음 등급·점수
    .sort((x, y) => Number(y.r.kind === "산업·유통") - Number(x.r.kind === "산업·유통") || gradeOrder[x.r.grade] - gradeOrder[y.r.grade] || y.r.score - x.r.score)
    .slice(0, limit)
    .map(({ r, b }) => ({
      ...r,
      beat: b!.e.beat,
      dept: b!.e.dept,
      category: CATEGORY_LABEL[categoryOf(r.pressCode)],
      reason: `${r.kind}형 · 패션 랭킹 ${r.count}건 · 주력 ${r.keywords.slice(0, 3).map(([k]) => k).join("·") || "—"} · '${keywords.slice(0, 2).join("·")}' 주제는 아직 안 씀`,
    }));
}
