// 2027 월별 마스터플랜 — 행 구조, 회사 작성 기준(노션 인수인계 가이드), 추천안 생성
//
// 회사 기준 출처: 노션 '업무 인수인계｜패션 기획기사 작성 및 기사화' / '이랜드월드 패션 보도자료'
//  - 기획 문장 틀: [시장·고객의 변화] 속에서, 이랜드월드의 [브랜드·조직]가 [고객 발견에 따른 실행]을 통해 [확인된 성과]를 만들었다.
//  - 기획기사 헤드라인 6유형 / 보도자료 11유형 / 보도자료 브랜드 부킹 D-7 사전 세팅
//  - [ ] 표시는 담당 부서에서 확인해 채울 자리 (확인되지 않은 수치·사례를 미리 쓰지 않음)

import type { GlobalDay } from "./globalFormat";
import { gapLevel } from "./globalFormat";
import { ENTITY_BY_ID } from "./globalEntities";
import { eventsInWeek, reportersForKeywords, weekMonday, weekMonth, weeksInYear, type Reporter, type SeasonKeyword } from "./insights";
import { ALL_PLAN_BRANDS, brandByName, brandsForGlobal, brandsForKeyword, CORPORATE, type ElandBrand } from "./elandBrands";
import { BRAND_GROUP_OF } from "./brands";

export const PLAN_YEAR = 2027;

export const FEATURE_TYPES = ["소비 트렌드형", "문화·역사 해설형", "성장·역량형", "브랜드 전략형", "조직·혁신형", "사업 모델형"] as const;
export const PR_TYPES = [
  "상품 출시", "협업·앰버서더·화보", "프로모션·기획전", "매장 오픈·리뉴얼", "브랜드 행사", "판매 성과·완판",
  "서비스·구매 경험 개선", "모집·채용", "패션 브랜드 사회공헌", "인증·수상·상생", "패션 사업전략·계약",
] as const;
export const STATUSES = ["아이디어", "내부 미팅", "초안", "기자 협의", "품의", "배포·전달", "게재·성과 정리"] as const;

export type Kind = "기획기사" | "보도자료";
export type Source = "시즌 키워드" | "글로벌 갭" | "주차 플래너" | "시즌 이벤트" | "직접 입력";

export type PlanRow = {
  id: string;
  month: number;
  week: number;
  brand: string;
  kind: Kind;
  type: string;
  source: Source;
  keyword: string; // 연결된 키워드·이슈
  evidence: string; // 근거 설명
  topic: string; // 기획 문장
  title: string; // 가제
  subtitle: string; // 부제
  reporter: string; // '홍길동|언론사코드' (랭킹 기반) 또는 직접 입력 이름
  reporterName: string;
  press: string;
  status: (typeof STATUSES)[number];
  memo: string;
  auto: boolean; // 자동 추천 후 아직 손대지 않은 행
};

/* ---------- 내부 주소록 (브라우저에만 저장) ---------- */
export type AddressEntry = { name: string; press: string; grade: string; role: string; title: string; memo: string };
export const ADDRESS_KEY = "naver-ranking:address-book";

/** 노션 '매체별 주소록' CSV 내보내기 → 항목 */
export function parseAddressCsv(rows: string[][]): AddressEntry[] {
  const head = rows[0]?.map((h) => h.trim()) ?? [];
  const col = (...names: string[]) => head.findIndex((h) => names.some((n) => h.startsWith(n)));
  const iName = col("성명", "이름");
  const iPress = col("매체·소속", "매체", "소속");
  const iGrade = col("중요도");
  const iRole = col("연락 업무");
  const iTitle = col("부서·직함", "부서", "직함");
  const iMemo = col("비고");
  if (iName < 0 || iPress < 0) throw new Error("CSV 첫 줄에 '성명', '매체·소속' 열이 있어야 합니다.");
  return rows
    .slice(1)
    .map((r) => ({
      name: (r[iName] ?? "").trim(),
      press: (r[iPress] ?? "").trim(),
      grade: (r[iGrade] ?? "").trim(),
      role: (r[iRole] ?? "").trim(),
      title: (r[iTitle] ?? "").trim(),
      memo: (r[iMemo] ?? "").trim(),
    }))
    .filter((e) => e.name);
}

const normPress = (s: string) => s.replace(/\s|\(.*?\)/g, "").toLowerCase();
export function findAddress(book: AddressEntry[], name: string, press: string): AddressEntry | undefined {
  const same = book.filter((e) => e.name === name);
  if (!same.length) return undefined;
  const p = normPress(press);
  // 이름만 같은 다른 매체 기자를 잘못 연결하지 않도록 매체명이 정확히 같아야 함 (예: 주간경향 ≠ 경향신문)
  return same.find((e) => normPress(e.press) === p);
}

/* ---------- 문장 초안 (회사 기준 틀 + 확인 필요한 자리는 [ ]) ---------- */
const seasonOf = (m: number) => (m <= 2 || m === 12 ? "겨울" : m <= 5 ? "봄" : m <= 8 ? "여름" : "가을");
const STYLE_WORDS = new Set(["메리제인", "발레코어", "올드머니", "고프코어", "블록코어", "Y2K", "프레피", "바시티", "트렌치코트", "꾸안꾸"]);
const intro = (b: ElandBrand) => (b.name === CORPORATE.name ? "이랜드월드" : `이랜드월드가 전개하는 ${b.desc} ${b.name}`);

/** 받침에 맞는 조사 (로엠이 / 미쏘가) */
export function josa(word: string, withBatchim: string, without: string) {
  const c = word.trim().charCodeAt(word.trim().length - 1);
  if (c >= 0xac00 && c <= 0xd7a3) return (c - 0xac00) % 28 ? withBatchim : without;
  return `${withBatchim}(${without})`;
}

export function topicSentence(change: string, b: ElandBrand) {
  const name = b.name === CORPORATE.name ? "이랜드월드" : b.name;
  const who = b.name === CORPORATE.name ? "이랜드월드" : `이랜드월드의 ${b.name}`;
  return `[${change}] 속에서, ${who}${josa(name, "이", "가")} [고객 발견에 따른 실행]을 통해 [확인된 성과]를 만들었다. 이 사례로 [회사가 전달하려는 경쟁력]을 보여준다.`;
}

export function draftHeadline(kind: Kind, type: string, b: ElandBrand, kw: string, month: number, event?: string, fromGlobal = false) {
  const season = seasonOf(month);
  if (fromGlobal && kind === "기획기사" && type !== "사업 모델형") {
    return { title: `해외서 먼저 뜬 ‘${kw}’ 이슈…국내 고객의 선택은 [  ]`, subtitle: `${intro(b)}의 [대응·대표 상품]과 [근거 수치]` };
  }
  if (kind === "보도자료") {
    if (type === "프로모션·기획전") return { title: `${b.name}, ${event ?? season} 맞아 [행사명] 진행`, subtitle: `[기간]·[혜택] — ${intro(b)}` };
    if (type === "협업·앰버서더·화보") return { title: `${b.name}, [협업 상대·모델]과 ${season} 화보 공개`, subtitle: `[협업 의미]·[시즌 상품]` };
    if (type === "판매 성과·완판") return { title: `${b.name} [상품명], [판매 성과 수치] 돌파`, subtitle: `[집계 기간·범위] 기준 — [고객 반응]` };
    return { title: `${b.name}, ${kw ? `‘${kw}’ ` : ""}[상품명] 출시`, subtitle: `[고객 효용] — [출시일·채널]` };
  }
  switch (type) {
    case "문화·역사 해설형":
      return { title: `돌아온 ‘${kw}’, 지금 다시 찾는 이유는 [  ]`, subtitle: `[과거 유행 배경]과 [현재의 재해석] — ${intro(b)}의 [대표 상품]` };
    case "성장·역량형":
      return { title: `[눈에 보이는 성과: 수치]…그 뒤에 ${b.name}의 [  ] 있었다`, subtitle: `이랜드월드의 역할, 핵심 수치 [  ], 실행 방식 [  ]` };
    case "브랜드 전략형":
      return { title: `[고객의 생활 변화] 속 ${b.name}의 새 방향, [전략명]`, subtitle: `[상품 구성]·[성장 근거]` };
    case "조직·혁신형":
      return { title: `[현장의 문제], 이랜드월드는 [달라진 업무 방식]으로 풀었다`, subtitle: `[실행 범위]·[검증된 변화]·[적용 사례]` };
    case "사업 모델형":
      return { title: `해외서 먼저 화제 된 ‘${kw}’…국내 패션의 답은 [  ]`, subtitle: `${intro(b)}${josa(b.name, "이", "가")} 제시하는 [해법] — 고객 조사·상품·채널의 연결 구조` };
    default:
      return { title: `올 ${season} ‘${kw}’ 고르는 기준은 [  ]`, subtitle: `${intro(b)}, [고객 발견]을 반영한 [대표 상품]으로 [성과 수치]` };
  }
}

/* ---------- 기자 추천 ---------- */
export type RecReporter = Reporter & { matched: string[]; internal?: AddressEntry };

export function recommendReporters(row: Pick<PlanRow, "keyword" | "brand">, reporters: Reporter[], book: AddressEntry[], n = 6): RecReporter[] {
  const b = brandByName(row.brand);
  const rivalKo = (b?.rivals ?? []).filter((r) => r in BRAND_GROUP_OF);
  const keys = [row.keyword, row.brand, ...rivalKo].filter(Boolean);
  let list: RecReporter[] = reportersForKeywords(reporters, keys).map((r) => ({ ...r, internal: findAddress(book, r.name, r.pressName) }));
  // 키워드가 겹치는 기자가 없으면 패션 랭킹 A급 기자 중에서 추천
  if (!list.length) list = reporters.filter((r) => r.grade === "A").map((r) => ({ ...r, matched: [], internal: findAddress(book, r.name, r.pressName) }));
  const gradeRank = (g?: string) => (g === "A" ? 0 : g === "B" ? 1 : g === "C" ? 2 : 3);
  // 랭킹 등급(A→C) → 겹치는 소재 수 → 내부 중요도 → 점수 순
  return list
    .sort(
      (a, c) =>
        gradeRank(a.grade) - gradeRank(c.grade) ||
        c.matched.length - a.matched.length ||
        gradeRank(a.internal?.grade) - gradeRank(c.internal?.grade) ||
        c.score - a.score
    )
    .slice(0, n);
}

/* ---------- 추천안 생성 ---------- */
let seq = 0;
const newId = () => `r${Date.now().toString(36)}${(seq++).toString(36)}`;

export const weeksOfMonth = (m: number) =>
  Array.from({ length: weeksInYear(PLAN_YEAR) }, (_, i) => i + 1).filter((w) => weekMonth(PLAN_YEAR, w) === m);

export type PlannerPlan = Record<number, { topic: string; brand: string; owner: string; memo: string }>;

const EVENT_BRANDS: Record<string, string[]> = {
  수능: ["스파오", "뉴발란스"],
  블랙프라이데이: ["스파오", "뉴발란스"],
  설날: ["로이드"],
  추석: ["로이드"],
  어린이날: ["스파오키즈", "뉴발란스키즈"],
  개학: ["스파오키즈", "뉴발란스키즈"],
  크리스마스: ["스파오"],
  어버이날: ["로이드"],
};

export function generateMonth(
  month: number,
  ctx: { seasons: SeasonKeyword[]; globalDays: GlobalDay[]; planner: PlannerPlan; reporters: Reporter[]; book: AddressEntry[] }
): PlanRow[] {
  const weeks = weeksOfMonth(month);
  const rows: PlanRow[] = [];
  const assigned = new Map<string, number>(); // 한 기자에게 몰리지 않도록 상위 3명 중 배정이 적은 기자 선택
  const pick = (r: Omit<PlanRow, "id" | "reporter" | "reporterName" | "press" | "status" | "memo" | "auto">): PlanRow => {
    const top = recommendReporters(r, ctx.reporters, ctx.book, 3);
    const rec = [...top].sort((a, c) => (assigned.get(a.id) ?? 0) - (assigned.get(c.id) ?? 0))[0];
    if (rec) assigned.set(rec.id, (assigned.get(rec.id) ?? 0) + 1);
    return {
      ...r,
      id: newId(),
      reporter: rec?.id ?? "",
      reporterName: rec?.name ?? "",
      press: rec?.pressName ?? "",
      status: "아이디어",
      memo: "",
      auto: true,
    };
  };

  // ① 주차 플래너에 직접 적어 둔 계획 (가장 우선)
  for (const w of weeks) {
    const p = ctx.planner[w];
    if (!p?.topic) continue;
    const b = brandByName(p.brand) ?? CORPORATE;
    rows.push(
      pick({
        month, week: w, brand: b.name, kind: "기획기사", type: "소비 트렌드형", source: "주차 플래너", keyword: p.topic,
        evidence: `2027 주차 플래너 ${w}주차 계획${p.owner ? ` · 담당 ${p.owner}` : ""}${p.memo ? ` · ${p.memo}` : ""}`,
        topic: topicSentence(`${p.topic} 관련 시장·고객의 변화`, b),
        ...draftHeadline("기획기사", "소비 트렌드형", b, p.topic, month),
      })
    );
  }

  // ② 시즌 키워드 (배포 권장 주차가 이 달인 것)
  const seen = new Set<string>();
  for (const s of ctx.seasons.filter((s) => weeks.includes(s.pitchWeek)).slice(0, 20)) {
    if (s.isBrand) continue; // 경쟁 브랜드명 자체는 소재가 아님
    const brands = brandsForKeyword(s.keyword).slice(0, 2);
    for (const b of brands) {
      const key = `${b.name}-${s.keyword}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const type = STYLE_WORDS.has(s.keyword) ? "문화·역사 해설형" : "소비 트렌드형";
      rows.push(
        pick({
          month, week: s.pitchWeek, brand: b.name, kind: "기획기사", type, source: "시즌 키워드", keyword: s.keyword,
          evidence: `${s.years.join("·")}년 반복 · ${s.startWeek}주차 랭킹 진입 → ${s.peakWeek}주차 피크 · 랭킹 기사 ${s.total}건`,
          topic: topicSentence(`${s.keyword} 수요가 커지는 ${seasonOf(month)} 시장·고객의 변화`, b),
          ...draftHeadline("기획기사", type, b, s.keyword, month),
        })
      );
    }
  }

  // ③ 글로벌 갭: 과거 같은 달에 해외에선 화제였지만 국내 보도가 적었던 이슈
  const agg = new Map<string, { id: string; name: string; cat: string; sources: number; kr: number; dates: string[] }>();
  for (const d of ctx.globalDays) {
    if (+d.date.slice(5, 7) !== month) continue;
    for (const i of d.issues) {
      if (i.kr < 0 || gapLevel(i) === "covered") continue;
      const a = agg.get(i.id) ?? { id: i.id, name: i.name, cat: i.cat, sources: 0, kr: 0, dates: [] };
      a.sources += i.sources.length;
      a.kr += i.kr;
      a.dates.push(d.date);
      agg.set(i.id, a);
    }
  }
  const midWeek = weeks[Math.floor(weeks.length / 2)] ?? weeks[0];
  for (const g of [...agg.values()].sort((a, c) => c.sources - a.sources).slice(0, 3)) {
    const b = brandsForGlobal(g.id, g.cat)[0];
    if (!b) continue;
    const ent = ENTITY_BY_ID.get(g.id);
    const type = ["플랫폼·커머스", "그룹·M&A", "정책·이슈", "SPA·리테일"].includes(g.cat) ? "사업 모델형" : "소비 트렌드형";
    rows.push(
      pick({
        month, week: midWeek, brand: b.name, kind: "기획기사", type, source: "글로벌 갭", keyword: g.name,
        evidence: `해외 ${g.sources}개 매체 보도 · 국내 ${g.kr}건 (${g.dates.slice(0, 3).join(", ")}${g.dates.length > 3 ? " 외" : ""}) · ${ent?.en[0] ?? ""}`,
        topic: topicSentence(`해외에서 ‘${g.name}’${josa(g.name, "이", "가")} 화제가 된 시장 변화`, b),
        ...draftHeadline("기획기사", type, b, g.name, month, undefined, true),
      })
    );
  }

  // ④ 시즌 이벤트 (설·추석·수능·블프·어린이날 등) — 배포는 이벤트 1주 전, 배포 주가 이 달인 것
  for (const pw of weeks) {
    const w = pw + 1;
    for (const e of eventsInWeek(PLAN_YEAR, w)) {
      for (const name of EVENT_BRANDS[e.name] ?? []) {
        const b = brandByName(name)!;
        rows.push(
          pick({
            month, week: pw, brand: b.name, kind: "보도자료", type: "프로모션·기획전", source: "시즌 이벤트", keyword: e.name,
            evidence: `${e.name} ${e.date} (${w}주차) — 1주 전 배포 기준`,
            topic: topicSentence(`${e.name} 시즌 수요`, b),
            ...draftHeadline("보도자료", "프로모션·기획전", b, e.name, month, e.name),
          })
        );
      }
    }
  }

  return rows.sort((a, c) => a.week - c.week || a.brand.localeCompare(c.brand, "ko"));
}

/** 보도자료 브랜드 부킹(D-7) 날짜: 배포 주 월요일 7일 전 */
export function bookingDate(row: Pick<PlanRow, "kind" | "week">) {
  const mon = weekMonday(PLAN_YEAR, row.week);
  const d = new Date(`${mon}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 7);
  return row.kind === "보도자료" ? d.toISOString().slice(0, 10) : "";
}

export const blankRow = (month: number): PlanRow => ({
  id: newId(), month, week: weeksOfMonth(month)[0] ?? 1, brand: "", kind: "기획기사", type: "소비 트렌드형", source: "직접 입력",
  keyword: "", evidence: "", topic: "", title: "", subtitle: "", reporter: "", reporterName: "", press: "", status: "아이디어", memo: "", auto: false,
});

export const PLAN_BRANDS = ALL_PLAN_BRANDS.map((b) => b.name);
