// 2027 주차 플래너·기자 찾기·트렌드 리포트에 쓰는 분석 함수 모음 (브라우저에서 계산)
// 입력: 저장된 패션 주제 랭킹 기사(TopicItem) + 기자명(BylineFile)

import { isRiskWord } from "./textClean";
import type { BylineFile, TopicItem } from "./archiveFormat";
import { tokenize } from "./keywords";
import { brandsIn, BRAND_GROUP_OF } from "./brands";
import { toneOf, type Tone } from "./sentiment";
import { extractCorners } from "./corner";
import { subscriberInfo } from "./subscribers";
import { isPlausibleName } from "./outlet";
import { eventsOfYear, type SeasonEvent } from "./events";

/* ================= 날짜·주차 (ISO 주차: 월요일 시작, 1월 4일이 든 주가 1주차) ================= */
const DAY = 86400_000;
const toDate = (s: string) => new Date(`${s}T00:00:00Z`);
const fmt = (d: Date) => d.toISOString().slice(0, 10);

export function isoWeek(date: string): { year: number; week: number } {
  const d = toDate(date);
  const dayNum = (d.getUTCDay() + 6) % 7; // 월=0
  d.setUTCDate(d.getUTCDate() - dayNum + 3); // 그 주 목요일
  const year = d.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const week = 1 + Math.round(((d.getTime() - jan4.getTime()) / DAY - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return { year, week };
}

/** 그 해 n주차의 월요일 */
export function weekMonday(year: number, week: number): string {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const monday = new Date(jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * DAY + (week - 1) * 7 * DAY);
  return fmt(monday);
}

export const weeksInYear = (year: number) => isoWeek(`${year}-12-28`).week;

export function weekRangeLabel(year: number, week: number) {
  const mon = weekMonday(year, week);
  const sun = fmt(new Date(toDate(mon).getTime() + 6 * DAY));
  return `${mon.slice(5).replace("-", ".")}~${sun.slice(5).replace("-", ".")}`;
}

/**
 * 명절(설·추석)은 해마다 주차가 달라 같은 주차끼리 비교하면 어긋남.
 * 기준 연도 주차가 명절 ±3주 안이면, 비교 연도에서는 그 해 명절 기준 같은 거리(D-N주)의 주차를 돌려줌.
 */
const HOLIDAYS = ["설날", "추석"];
export function holidayAlignedWeek(baseYear: number, week: number, otherYear: number): { week: number; label: string } | null {
  const baseHol = eventsOfYear(baseYear).filter((e) => HOLIDAYS.includes(e.name));
  for (const h of baseHol) {
    const hw = isoWeek(h.date).week;
    const d = week - hw;
    if (Math.abs(d) > 3) continue;
    const other = eventsOfYear(otherYear).find((e) => e.name === h.name);
    if (!other) return null;
    const ow = isoWeek(other.date).week + d;
    const name = h.name === "설날" ? "설" : h.name;
    return { week: ow, label: d === 0 ? `${name} 주` : `${name} D${d < 0 ? "-" : "+"}${Math.abs(d)}주` };
  }
  return null;
}

/** holidayAlignedWeek의 반대: 과거 연도 주차 → 계획 연도(2027) 기준 주차 (명절 ±3주만 옮기고 나머지는 그대로) */
export const SEASON_BASE_YEAR = 2027;
export function alignWeek(year: number, week: number, baseYear = SEASON_BASE_YEAR): number {
  if (year === baseYear) return week;
  for (const h of eventsOfYear(year).filter((e) => HOLIDAYS.includes(e.name))) {
    const d = week - isoWeek(h.date).week;
    if (Math.abs(d) > 3) continue;
    const base = eventsOfYear(baseYear).find((e) => e.name === h.name);
    return base ? isoWeek(base.date).week + d : week;
  }
  return week;
}

/** 주차가 속한 달(목요일 기준) */
export const weekMonth = (year: number, week: number) =>
  +fmt(new Date(toDate(weekMonday(year, week)).getTime() + 3 * DAY)).slice(5, 7);

export function eventsInWeek(year: number, week: number): SeasonEvent[] {
  return eventsOfYear(year).filter((e) => {
    const w = isoWeek(e.date);
    return w.year === year && w.week === week;
  });
}

/* ================= 기사 분석 결과 캐시 ================= */
export type Enriched = TopicItem & {
  year: number;
  week: number;
  keywords: string[]; // 제목 키워드 + 언급 브랜드
  brands: string[];
  tone: Tone;
  corners: string[];
  reporters: string[]; // '홍길동|언론사코드' 형식
  days: number; // 랭킹에 오른 날 수 (같은 기사가 여러 날 랭킹에 오르면 1건으로 합치고 날 수만 셈)
};

/**
 * 같은 기사(언론사코드+기사번호)가 여러 날 랭킹에 오르면 1건으로 합칩니다.
 * 날짜는 처음 오른 날, 순위는 가장 높았던 순위, days는 랭킹에 머문 날 수.
 */
export function dedupeArticles(items: TopicItem[]): (TopicItem & { days: number })[] {
  const map = new Map<string, TopicItem & { days: number; dates: Set<string> }>();
  for (const it of items) {
    const aid = /\/article\/\d{3}\/(\d{10})/.exec(it.url)?.[1];
    const key = aid ? `${it.pressCode}/${aid}` : it.url || `${it.pressCode}|${it.title}`;
    const cur = map.get(key);
    if (!cur) {
      map.set(key, { ...it, days: 1, dates: new Set([it.date]) });
      continue;
    }
    cur.dates.add(it.date);
    cur.days = cur.dates.size;
    if (it.rank < cur.rank) cur.rank = it.rank;
    if (it.date < cur.date) cur.date = it.date;
  }
  return [...map.values()].map(({ dates: _d, ...rest }) => rest);
}

export function enrich(items: TopicItem[], bylines: BylineFile): Enriched[] {
  return dedupeArticles(items).map((it) => {
    const { year, week } = isoWeek(it.date);
    const brands = brandsIn(it.title);
    const aid = /\/article\/\d{3}\/(\d{10})/.exec(it.url)?.[1] ?? "";
    const names = bylines[`${it.pressCode}/${aid}`] ?? [];
    return {
      ...it,
      year,
      week,
      brands,
      keywords: [...new Set([...tokenize(it.title), ...brands])],
      tone: toneOf(it.title),
      corners: extractCorners(it.title),
      reporters: names.filter(isPlausibleName).map((n) => `${n}|${it.pressCode}`),
    };
  });
}

/* ================= 1. 주차 캘린더 ================= */
export type WeekCell = { count: number; top: [string, number][] };

/** year → week → 그 주 상위 키워드 */
export function weeklyMatrix(rows: Enriched[], topN = 5): Map<number, Map<number, WeekCell>> {
  const acc = new Map<number, Map<number, Map<string, number>>>();
  const counts = new Map<string, number>();
  for (const r of rows) {
    const y = acc.get(r.year) ?? new Map();
    const w = y.get(r.week) ?? new Map<string, number>();
    for (const k of r.keywords) if (!isRiskWord(k)) w.set(k, (w.get(k) ?? 0) + 1);
    y.set(r.week, w);
    acc.set(r.year, y);
    counts.set(`${r.year}-${r.week}`, (counts.get(`${r.year}-${r.week}`) ?? 0) + 1);
  }
  const out = new Map<number, Map<number, WeekCell>>();
  for (const [year, weeks] of acc) {
    const m = new Map<number, WeekCell>();
    for (const [week, kw] of weeks) {
      const top = [...kw.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, topN);
      m.set(week, { count: counts.get(`${year}-${week}`) ?? 0, top });
    }
    out.set(year, m);
  }
  return out;
}

/* ================= 2. 반복(시즌 고정) 키워드 + 3. 리드타임 ================= */
export type SeasonKeyword = {
  keyword: string;
  years: number[]; // 이 시기에 등장한 연도
  total: number; // 해당 시기 기사 수 합계
  peakWeek: number; // 기사가 가장 많았던 주차
  startWeek: number; // 시즌에 처음 랭킹에 오른 주차(연도별 중앙값)
  pitchWeek: number; // 배포 권장 주차 = 시작 1주 전
  isBrand: boolean;
};

/**
 * 연도와 상관없이 같은 주차(±1주)에 2개 연도 이상 등장한 키워드를 시즌 키워드로 봅니다.
 * 데이터가 1개 연도뿐이면 그 해 기준(2회 이상 등장)으로 대신 보여 줍니다.
 */
// 시즌 추천은 패션 품목·스타일 단어와 브랜드를 우선합니다.
// 그 밖의 단어는 2개 연도 이상 같은 시기에 반복될 때만 시즌 키워드로 인정합니다.
export const FASHION_VOCAB = new Set([
  "패딩", "롱패딩", "숏패딩", "경량패딩", "다운", "구스다운", "플리스", "후리스", "코트", "트렌치코트", "롱코트", "재킷", "자켓",
  "가죽재킷", "레더", "바람막이", "점퍼", "아우터", "니트", "카디건", "스웨터", "후드", "맨투맨", "셔츠", "블라우스", "원피스",
  "스커트", "청바지", "데님", "반바지", "쇼츠", "레깅스", "요가복", "애슬레저", "스키복", "등산복", "골프웨어", "수영복",
  "래쉬가드", "발열내의", "히트텍", "내복", "속옷", "잠옷", "파자마", "교복", "운동화", "러닝화", "스니커즈", "부츠", "어그",
  "샌들", "슬리퍼", "로퍼", "구두", "가방", "백", "명품백", "에코백", "모자", "비니", "머플러", "목도리", "장갑", "선글라스",
  "안경", "시계", "주얼리", "반지", "웨딩", "하객룩", "출근룩", "공항패션", "데일리룩", "고프코어", "올드머니", "블록코어",
  "발레코어", "Y2K", "꾸안꾸", "영포티", "리셀", "오픈런", "아울렛", "SPA", "편집숍", "팝업", "콜라보", "협업", "한정판",
  "블랙프라이데이", "역시즌", "신학기", "새학기", "수능", "졸업", "입학", "어린이날", "크리스마스", "핼러윈", "한파", "장마", "폭염",
]);

// 시즌 키워드로 보기엔 너무 일반적인 말
const GENERIC = new Set(["패션", "명품", "의류", "브랜드", "옷", "가격", "할인", "매출", "인기", "출시", "신상", "제품", "매장", "MZ", "MZ들", "소비자"]);

export function seasonKeywords(rows: Enriched[], years: number[]): SeasonKeyword[] {
  // keyword → year → week → count
  const map = new Map<string, Map<number, Map<number, number>>>();
  for (const r of rows) {
    for (const k of r.keywords) {
      const ky = map.get(k) ?? new Map();
      const kw = ky.get(r.year) ?? new Map<number, number>();
      const aw = alignWeek(r.year, r.week); // 설·추석 앞뒤는 계획 연도 명절 기준 주차로 옮겨서 셈
      kw.set(aw, (kw.get(aw) ?? 0) + 1);
      ky.set(r.year, kw);
      map.set(k, ky);
    }
  }
  // 연도별로 데이터가 있는 주차 (수집 기간이 연도마다 달라, 그 주차에 데이터가 있는 연도끼리만 비교)
  const covered = new Map<number, Set<number>>();
  for (const r of rows) {
    if (!years.includes(r.year)) continue;
    const set = covered.get(r.year) ?? new Set<number>();
    set.add(alignWeek(r.year, r.week));
    covered.set(r.year, set);
  }
  const out: SeasonKeyword[] = [];

  for (const [keyword, byYear] of map) {
    if (GENERIC.has(keyword) || isRiskWord(keyword) || /할인|세일|특가|블프|블랙프라이데이|쿠폰|적립|증정|기획전|프로모션|최저가|반값|혜택|빼빼로/.test(keyword)) continue; // 할인·혜택은 기사 소재로 쓰지 않음
    const fashionWord = FASHION_VOCAB.has(keyword) || keyword in BRAND_GROUP_OF;
    // 연도를 합친 주차별 건수로 피크 주차 찾기
    const merged = new Map<number, number>();
    for (const wk of byYear.values()) for (const [w, n] of wk) merged.set(w, (merged.get(w) ?? 0) + n);
    const total = [...merged.values()].reduce((a, b) => a + b, 0);
    if (total < 3) continue;

    // 피크 후보를 건수 순으로 보며, 서로 6주 이상 떨어진 시즌은 따로 잡음 (예: 봄·가을 트렌치코트)
    const peaks: number[] = [];
    for (const [w] of [...merged.entries()].sort((a, b) => b[1] - a[1])) {
      if (peaks.every((p) => Math.abs(p - w) >= 6)) peaks.push(w);
      if (peaks.length >= 2) break;
    }

    for (const peak of peaks) {
      const inWindow = (w: number) => w >= peak - 6 && w <= peak + 2;
      const near = (w: number) => Math.abs(w - peak) <= 1;
      const yrs = [...byYear.entries()].filter(([, wk]) => [...wk.keys()].some(near)).map(([y]) => y);
      // 이 주차 앞뒤에 데이터가 있는 연도 수 → 2개 이상이면 2개 연도 반복을, 1개뿐이면 그 해 기준으로 판단
      const yearsWithData = [...covered.values()].filter((set) => [...set].some((w) => Math.abs(w - peak) <= 2)).length;
      const minYears = yearsWithData >= 2 ? 2 : 1;
      if (yrs.length < minYears) continue;
      // 패션 단어·브랜드가 아니면 3개 연도 모두 반복될 때만 인정 ('같은', '대통령' 같은 일반 단어가 섞이지 않도록)
      if (!fashionWord && yrs.length < 3) continue;
      const seasonTotal = [...byYear.values()].reduce(
        (s, wk) => s + [...wk.entries()].filter(([w]) => inWindow(w)).reduce((a, [, n]) => a + n, 0),
        0
      );
      if (minYears === 1 && seasonTotal < 3) continue;
      const starts = [...byYear.values()]
        .map((wk) => Math.min(...[...wk.keys()].filter(inWindow)))
        .filter((w) => Number.isFinite(w))
        .sort((a, b) => a - b);
      const startWeek = starts[Math.floor((starts.length - 1) / 2)] ?? peak;
      out.push({
        keyword,
        years: yrs.sort(),
        total: seasonTotal,
        peakWeek: peak,
        startWeek,
        pitchWeek: Math.max(1, startWeek - 1),
        isBrand: keyword in BRAND_GROUP_OF,
      });
    }
  }
  return out.sort((a, b) => b.years.length - a.years.length || b.total - a.total);
}

/* ================= 4. 급상승 키워드 ================= */
/** 급상승으로 보려면 이번 주 최소 이 건수 이상 (3건 미만은 우연일 가능성이 커서 제외) */
export const MIN_RISING = 3;
export type Rising = { keyword: string; now: number; before: number; ratio: number; isNew: boolean };

/** 마지막 주(데이터 기준) vs 직전 4주 평균 */
export function risingKeywords(rows: Enriched[], lastDate: string): Rising[] {
  const last = isoWeek(lastDate);
  const lastMon = toDate(weekMonday(last.year, last.week)).getTime();
  const nowC = new Map<string, number>();
  const prevC = new Map<string, number>();
  const everBefore = new Set<string>();
  for (const r of rows) {
    const t = toDate(r.date).getTime();
    const target = t >= lastMon ? nowC : t >= lastMon - 28 * DAY ? prevC : null;
    for (const k of r.keywords) {
      if (isRiskWord(k)) continue; // 논란·사고 단어는 급상승 키워드로 추천하지 않음
      if (target) target.set(k, (target.get(k) ?? 0) + 1);
      if (t < lastMon) everBefore.add(k);
    }
  }
  return [...nowC.entries()]
    .map(([keyword, now]) => {
      const before = (prevC.get(keyword) ?? 0) / 4;
      return { keyword, now, before, ratio: before ? now / before : now, isNew: !everBefore.has(keyword) };
    })
    .filter((r) => r.now >= MIN_RISING && (r.before === 0 || r.ratio >= 2))
    .sort((a, b) => b.now - a.now || b.ratio - a.ratio)
    .slice(0, 20);
}

/* ================= 5. 이랜드 점유율(Share of Voice) ================= */
export type SovWeek = { year: number; week: number; eland: number; others: number; total: number };

export function shareOfVoice(rows: Enriched[]): SovWeek[] {
  const map = new Map<string, SovWeek>();
  for (const r of rows) {
    if (!r.brands.length) continue;
    const key = `${r.year}-${String(r.week).padStart(2, "0")}`;
    const s = map.get(key) ?? { year: r.year, week: r.week, eland: 0, others: 0, total: 0 };
    s.total++;
    if (r.brands.some((b) => BRAND_GROUP_OF[b] === "이랜드")) s.eland++;
    if (r.brands.some((b) => BRAND_GROUP_OF[b] !== "이랜드")) s.others++;
    map.set(key, s);
  }
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, v]) => v);
}

/* ================= 6. 기사 앵글 분류 ================= */
export const ANGLES: { id: string; label: string; desc: string; test: (r: Enriched) => boolean }[] = [
  { id: "price", label: "가격형", desc: "가격·할인·가성비를 앞세운 제목", test: (r) => /\d[\d,]*\s?(만\s?)?원|가성비|할인|반값|최저가|\d+%\s?(할인|세일)/.test(r.title) },
  { id: "celeb", label: "셀럽형", desc: "연예인 착용·공항패션·화보", test: (r) => /착용|입은|공항\s?(패션|룩)|화보|앰배서더|스타일링|룩북|픽한|사복/.test(r.title) },
  { id: "data", label: "데이터형", desc: "매출·판매량·증가율 등 수치", test: (r) => /\d+(\.\d+)?\s?%|\d+\s?배|매출|판매량|거래액|1위|역대|만\s?(장|개|켤레)/.test(r.title) },
  { id: "issue", label: "논란형", desc: "부정 논조 기사", test: (r) => r.tone === "neg" },
  { id: "field", label: "현장형", desc: "르포·오픈런·매장 현장", test: (r) => /르포|현장|오픈런|줄\s?서|북새통|가보니|직접|매장\s?가/.test(r.title) },
  { id: "question", label: "궁금증형", desc: "'뭐길래·왜·무슨 일' 같은 질문형", test: (r) => /\?|뭐길래|왜\s|무슨\s?일|이유는|정체/.test(r.title) },
  { id: "trend", label: "트렌드형", desc: "유행·열풍·신조어", test: (r) => /유행|열풍|대세|인기|트렌드|코어|룩\b|MZ|잘파|영포티/.test(r.title) },
];

export type AngleStat = { id: string; label: string; desc: string; count: number; share: number; top3: number; avgRank: number; examples: Enriched[] };

export function angleStats(rows: Enriched[]): AngleStat[] {
  return ANGLES.map((a) => {
    const hit = rows.filter(a.test);
    const avg = hit.length ? hit.reduce((s, r) => s + r.rank, 0) / hit.length : 0;
    return {
      id: a.id,
      label: a.label,
      desc: a.desc,
      count: hit.length,
      share: rows.length ? hit.length / rows.length : 0,
      top3: hit.length ? hit.filter((r) => r.rank <= 3).length / hit.length : 0,
      avgRank: avg,
      examples: [...hit].sort((x, y) => x.rank - y.rank || (x.date < y.date ? 1 : -1)).slice(0, 3),
    };
  }).sort((a, b) => b.count - a.count);
}

/* ================= 7. 기자 점수 ================= */
/* 기자 기사 유형 — 대문·면탑용 기획기사는 '산업·유통'형 기자에게 맞음 */
export const REPORTER_KINDS = ["산업·유통", "명품", "화보·연예·라이프", "영상"] as const;
export type ReporterKind = (typeof REPORTER_KINDS)[number];
const KIND_ENT = /화보|셀럽|배우|아이돌|걸그룹|보이그룹|가수|공항패션|공항|착용|스타일링|룩북|앰배서더|레드카펫|시상식|드라마|예능|컴백|열애|결혼식|여사|영부인|화제의 패션|헤어|메이크업|다이어트|몸매|헬스/;
const KIND_ENT_CORNER = /화보|포토|스타|연예|셀럽|헬스|뷰티|헤어|패션 ?피플|룩|코디|★/;
const KIND_LUX = /명품|럭셔리|하이엔드|오픈런|리셀|가방값|백 가격/;
export function articleKind(a: Pick<Enriched, "title" | "corners" | "brands">): ReporterKind {
  if (a.corners.some((c) => /영상|숏폼|비디오/.test(c)) || /\[영상\]|\(영상\)/.test(a.title)) return "영상";
  if (a.corners.some((c) => KIND_ENT_CORNER.test(c)) || KIND_ENT.test(a.title)) return "화보·연예·라이프";
  if (KIND_LUX.test(a.title) || a.brands.some((b) => BRAND_GROUP_OF[b] === "명품")) return "명품";
  return "산업·유통";
}

export type Reporter = {
  id: string; // '홍길동|언론사코드'
  name: string;
  pressCode: string;
  pressName: string;
  score: number;
  grade: "A" | "B" | "C";
  count: number;
  top3: number;
  avgRank: number;
  lastDate: string;
  recent90: number;
  weeks: number; // 랭킹 기사를 낸 서로 다른 주 수 (꾸준함)
  corners: [string, number][];
  keywords: [string, number][];
  brands: [string, number][];
  tone: Record<Tone, number>;
  elandTone: Record<Tone, number>; // 이랜드 브랜드 기사 논조
  weekday: number[]; // 일~토
  kinds: Record<ReporterKind, number>; // 기사 유형별 건수
  kind: ReporterKind; // 가장 많이 쓴 유형
  articles: Enriched[];
};

/** 매체 가중치: 구독자 500만 이상 2.0 ~ 100만대 1.2, 그 외 1.0 */
const mediaWeight = (pressName: string) => {
  const s = subscriberInfo(pressName);
  return s ? 1 + s.tier / 500 : 1;
};

const topN = (m: Map<string, number>, n: number) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);

export function reporterRanking(rows: Enriched[], lastDate: string): Reporter[] {
  const recentFrom = fmt(new Date(toDate(lastDate).getTime() - 90 * DAY));
  const groups = new Map<string, Enriched[]>();
  for (const r of rows) for (const id of r.reporters) groups.set(id, [...(groups.get(id) ?? []), r]);

  const list: Reporter[] = [];
  for (const [id, arts] of groups) {
    const [name, pressCode] = id.split("|");
    const kw = new Map<string, number>();
    const br = new Map<string, number>();
    const co = new Map<string, number>();
    const tone: Record<Tone, number> = { pos: 0, neg: 0, neu: 0 };
    const elandTone: Record<Tone, number> = { pos: 0, neg: 0, neu: 0 };
    const weekday = [0, 0, 0, 0, 0, 0, 0];
    const kinds = Object.fromEntries(REPORTER_KINDS.map((k) => [k, 0])) as Record<ReporterKind, number>;
    let score = 0;
    for (const a of arts) {
      a.keywords.forEach((k) => !(k in BRAND_GROUP_OF) && !isRiskWord(k) && kw.set(k, (kw.get(k) ?? 0) + 1));
      a.brands.forEach((b) => br.set(b, (br.get(b) ?? 0) + 1));
      a.corners.forEach((c) => co.set(c, (co.get(c) ?? 0) + 1));
      tone[a.tone]++;
      if (a.brands.some((b) => BRAND_GROUP_OF[b] === "이랜드")) elandTone[a.tone]++;
      weekday[toDate(a.date).getUTCDay()]++;
      kinds[articleKind(a)]++;
      // 순위가 높을수록, 구독자 많은 매체일수록, 최근일수록 높은 점수
      score += (11 - a.rank) * mediaWeight(a.pressName) * (a.date >= recentFrom ? 1.5 : 1);
    }
    // 기획 코너를 운영하는 기자는 소재 수요가 꾸준하므로 가산 ([단독]·[속보] 같은 말머리는 제외)
    const ownCorner = [...co.keys()].some((c) => !/^(단독|속보|종합|포토|영상|\d보)/.test(c));
    if (ownCorner) score *= 1.1;
    const weeks = new Set(arts.map((a) => `${a.year}-${a.week}`)).size;
    score *= 1 + Math.min(weeks, 10) * 0.03; // 꾸준함 가산

    const sorted = [...arts].sort((a, b) => (a.date < b.date ? 1 : -1));
    list.push({
      id,
      name,
      pressCode,
      pressName: arts[0].pressName,
      score: Math.round(score),
      grade: "C",
      count: arts.length,
      top3: arts.filter((a) => a.rank <= 3).length,
      avgRank: arts.reduce((s, a) => s + a.rank, 0) / arts.length,
      lastDate: sorted[0].date,
      recent90: arts.filter((a) => a.date >= recentFrom).length,
      weeks,
      corners: topN(co, 5),
      keywords: topN(kw, 8),
      brands: topN(br, 6),
      tone,
      elandTone,
      weekday,
      kinds,
      kind: REPORTER_KINDS.reduce((best, k) => (kinds[k] > kinds[best] ? k : best), "산업·유통" as ReporterKind),
      articles: sorted,
    });
  }
  list.sort((a, b) => b.score - a.score);
  // 상위 10% = A급, 다음 25% = B급 (최소 인원 보장)
  const aCut = Math.max(3, Math.ceil(list.length * 0.1));
  const bCut = Math.max(aCut + 5, Math.ceil(list.length * 0.35));
  list.forEach((r, i) => (r.grade = i < aCut ? "A" : i < bCut ? "B" : "C"));
  return list;
}

/** 키워드 목록과 관련된 기사를 쓴 기자 (점수순) */
export function reportersForKeywords(reporters: Reporter[], keywords: string[]): (Reporter & { matched: string[] })[] {
  const set = new Set(keywords);
  return reporters
    .map((r) => ({ ...r, matched: [...new Set(r.articles.flatMap((a) => a.keywords.filter((k) => set.has(k))))] }))
    .filter((r) => r.matched.length > 0)
    .sort(
      (a, b) =>
        b.matched.length - a.matched.length ||
        Number(b.kind === "산업·유통") - Number(a.kind === "산업·유통") || // 기획기사는 산업·유통형 기자 먼저
        b.score - a.score
    );
}
