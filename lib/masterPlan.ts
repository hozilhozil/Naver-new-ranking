// 2027 월별 마스터플랜 — 행 구조, 회사 작성 기준(노션 인수인계 가이드), 추천안 생성
//
// 회사 기준 출처: 노션 '업무 인수인계｜패션 기획기사 작성 및 기사화' / '이랜드월드 패션 보도자료'
//  - 기획 문장 틀: [시장·고객의 변화]에 주목해, [브랜드]가 [고객 발견]을 [실행]으로 연결한 과정을 보여준다. [성과]를 근거로 [경쟁력]을 설명한다.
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
// 패션 시즌 기준: 11월부터 겨울 상품·기사가 본격화
const seasonOf = (m: number) => (m <= 2 || m >= 11 ? "겨울" : m <= 5 ? "봄" : m <= 8 ? "여름" : "가을");
const STYLE_WORDS = new Set(["메리제인", "발레코어", "올드머니", "고프코어", "블록코어", "Y2K", "프레피", "바시티", "트렌치코트", "꾸안꾸"]);
const intro = (b: ElandBrand) => (b.name === CORPORATE.name ? "이랜드월드" : `이랜드월드가 전개하는 ${b.desc} ${b.name}`);

/** 받침에 맞는 조사 (로엠이 / 미쏘가) */
export function josa(word: string, withBatchim: string, without: string) {
  const c = word.trim().charCodeAt(word.trim().length - 1);
  if (c >= 0xac00 && c <= 0xd7a3) return (c - 0xac00) % 28 ? withBatchim : without;
  return `${withBatchim}(${without})`;
}

/* 브랜드별 주 고객 (제목·기획 문장에 쓰는 기본 표현 — 기획 때 실제 타깃에 맞게 고쳐 쓰십시오) */
const TARGET: Record<string, string> = {
  스파오: "온 가족 고객", 스파오키즈: "아이 옷 고르는 부모", 미쏘: "2030 여성", 로엠: "출근룩 고르는 여성",
  클라비스: "여성 고객", 후아유: "1020 고객", 뉴발란스: "2030 고객", 뉴발란스키즈: "아이 신발 고르는 부모",
  에블린: "여성 고객", 로이드: "2030 고객", 오찌: "2030 여성", 이랜드월드: "패션 고객",
};
const targetOf = (b: ElandBrand) => TARGET[b.name] ?? "고객";
const SPA = new Set(["스파오", "스파오키즈", "미쏘"]);

/* 유형별로 본문에서 보여줄 '실행'과 '회사 경쟁력' (노션 기획 문장 틀의 뒷부분) */
const ANGLE: Record<string, { act: string; power: string }> = {
  "소비 트렌드형": { act: "상품 설계로 연결한 과정", power: "이랜드월드의 고객 이해와 상품 기획 역량" },
  "문화·역사 해설형": { act: "지금의 스타일로 다시 설계한 과정", power: "트렌드를 읽고 상품으로 풀어내는 이랜드월드의 기획력" },
  "성장·역량형": { act: "상품 기획과 운영으로 성과까지 이어 간 과정", power: "브랜드를 키우는 이랜드월드의 기획·운영 역량" },
  "브랜드 전략형": { act: "브랜드의 다음 방향으로 구체화한 과정", power: "고객의 생활에 맞춰 움직이는 이랜드월드의 브랜드 전략" },
  "조직·혁신형": { act: "일하는 방식의 변화로 풀어낸 과정", power: "성과로 이어지는 이랜드월드의 일하는 방식" },
  "사업 모델형": { act: "고객 조사·상품·채널을 잇는 구조로 풀어낸 과정", power: "이랜드월드의 고객 중심 사업 모델" },
};

/** 같은 달 여러 행이 같은 제목으로 나오지 않도록 키워드마다 다른 틀을 고름 */
const pickOf = <T,>(key: string, list: T[]) => list[[...key].reduce((n, ch) => n + ch.charCodeAt(0), 0) % list.length];

export type DraftInput = {
  kind: Kind;
  type: string;
  brand: ElandBrand;
  keyword: string;
  month: number;
  source: Source;
};

/**
 * 기획 문장·가제·부제 초안 — 노션 '패션 기획기사 작성 및 기사화' 기준
 *  - 기획 문장: 변화에 주목해 → 브랜드가 [발견]을 [실행]으로 연결한 과정을 보여준다 → [성과]를 근거로 [경쟁력]을 설명한다
 *  - 가제: 독자가 궁금해할 변화·통념을 따옴표 훅으로 앞세우고(…), 부제에 이랜드월드·브랜드와 증명할 근거
 *  - [ ]는 내부 미팅에서 확인해 채울 자리 (확인되지 않은 수치·장면은 미리 쓰지 않음)
 */
export function writeDraft({ kind, type, brand: b, keyword, month, source }: DraftInput): { topic: string; title: string; subtitle: string } {
  const kw = keyword.trim() || "[주제]";
  const season = seasonOf(month);
  const now = `올${season}`;
  const name = b.name === CORPORATE.name ? "이랜드월드" : b.name;
  const who = b.name === CORPORATE.name ? "이랜드월드" : `이랜드월드의 ${b.name}`;
  const ga = josa(name, "이", "가");
  const target = targetOf(b);

  /* ---- 보도자료: 보도자료 제목 형식 유지, 기획 문장은 시기·대상·제안 중심 ---- */
  if (kind === "보도자료") {
    const topic =
      source === "시즌 이벤트"
        ? `${kw}${josa(kw, "을", "를")} 앞두고 [선물·준비 수요]가 몰리는 시기에 맞춰, ${who}${ga} [대표 상품·혜택]을 제안한다. [기간·채널]을 중심으로 ${target}의 ${kw} 수요를 겨냥한다.`
        : `${now} ‘${kw}’${josa(kw, "을", "를")} 찾는 ${target}에 맞춰, ${who}${ga} [대표 상품·소식]을 알린다. [고객 반응·수치]를 근거로 브랜드 경쟁력을 보여준다.`;
    const t: Record<string, { title: string; subtitle: string }> = {
      "프로모션·기획전": { title: `${name}, ${source === "시즌 이벤트" ? kw : now} 앞두고 [행사명] 진행`, subtitle: `[기간] 동안 [대표 상품·혜택] 선보여 — ${intro(b)}` },
      "협업·앰버서더·화보": { title: `${name}, [협업 상대·모델]과 함께한 ${now} 화보 공개`, subtitle: `[협업 의미] — [시즌 대표 상품]` },
      "판매 성과·완판": { title: `${name} [상품명], [판매 성과 수치] 돌파`, subtitle: `[집계 기간·범위] 기준…[고객 반응]` },
    };
    return { topic, ...(t[type] ?? { title: `${name}, ${now} ‘${kw}’ [상품명] 출시`, subtitle: `[고객 효용] — [출시일·채널]` }) };
  }

  /* ---- 기획기사 ---- */
  const angle = ANGLE[type] ?? ANGLE["소비 트렌드형"];
  const change =
    source === "글로벌 갭"
      ? `해외에서는 ‘${kw}’ 관련 이슈가 먼저 화제가 됐지만 국내 보도는 아직 적은 흐름`
      : source === "시즌 키워드"
        ? `해마다 이맘때 ‘${kw}’${josa(kw, "을", "를")} 찾는 ${target}${josa(target, "이", "가")} 다시 늘어나는 흐름`
        : `‘${kw}’${josa(kw, "을", "를")} 둘러싼 ${target}의 소비 변화`;
  const topic = `${change}에 주목해, ${who}${ga} [고객에게서 발견한 점]을 ${angle.act}을 보여준다. [성과 수치·기간]을 근거로 ${angle.power}을 설명한다.`;

  const sub = (tail: string) => `${intro(b)}, ${tail}`;
  if (source === "글로벌 갭" && type !== "사업 모델형") {
    return {
      topic,
      ...pickOf(kw, [
        { title: `해외서 먼저 뜬 ‘${kw}’…국내 ${target}의 선택은`, subtitle: sub(`[국내 고객에 맞춘 대응]과 [대표 상품]으로 답하다`) },
        { title: `“한국엔 언제 오나”…해외서 화제 된 ‘${kw}’, 국내 패션의 해석은`, subtitle: sub(`[대표 상품]·[근거 수치]로 본 국내형 [  ]`) },
      ]),
    };
  }

  switch (type) {
    case "문화·역사 해설형":
      return {
        topic,
        ...pickOf(kw, [
          { title: `“유행은 돌고 돈다”…다시 돌아온 ‘${kw}’, ${now}엔 무엇이 다를까`, subtitle: `[과거 유행 배경]부터 지금의 재해석까지 — ${intro(b)}의 [대표 상품]` },
          { title: `옛날 ‘${kw}’${josa(kw, "이", "가")} ${now} 다시 주목받는 이유`, subtitle: `${target}${josa(target, "이", "가")} 다시 찾는 [현재의 재해석] — ${intro(b)}의 [대표 상품]` },
        ]),
      };
    case "성장·역량형":
      return { topic, title: `“잘 팔린 데는 이유가 있다”…${name} [대표 상품] 뒤에 숨은 기획`, subtitle: `이랜드월드의 역할과 [핵심 수치]·[실행 방식]` };
    case "브랜드 전략형":
      return { topic, title: `${target}의 일상을 따라간다…${name}${ga} 그리는 다음 ${season}`, subtitle: `[전략명] — [상품 구성]과 [성장 근거]` };
    case "조직·혁신형":
      return { topic, title: `“[걸리던 기간]이 [줄어든 기간]으로”…이랜드월드가 일하는 방식을 바꾼 이유`, subtitle: `[실행 범위]·[검증된 변화]·[적용 사례]` };
    case "사업 모델형":
      return { topic, title: `해외선 이미 ‘${kw}’…국내 패션이 내놓은 답은`, subtitle: sub(`[해법] — 고객 조사·상품·채널을 잇는 구조`) };
    default: {
      const opts = [
        { title: `“${kw}도 고르는 기준이 있다”…${now} 지갑 연 ${target}`, subtitle: sub(`[고객 발견]을 담은 [대표 상품]으로 [성과 수치]`) },
        { title: `‘${kw}’ 다시 꺼내 든 ${target}…${now}엔 무엇을 따질까`, subtitle: sub(`[고객 발견]에서 출발한 [대표 상품]…[대표 반응]`) },
      ];
      // SPA 브랜드는 '비싸야 좋다'는 통념에 질문하는 실속 소비 훅 추가 (스테이터스 듀프 기획 톤)
      if (SPA.has(b.name)) opts.push({ title: `“비싸야 좋은 ${kw}? 이젠 아니다”…실속 따지는 ${target}`, subtitle: sub(`[가격·품질 근거]로 [대표 상품] [성과 수치]`) });
      return { topic, ...pickOf(kw + b.name, opts) };
    }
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
        ...writeDraft({ kind: "기획기사", type: "소비 트렌드형", brand: b, keyword: p.topic, month, source: "주차 플래너" }),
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
          ...writeDraft({ kind: "기획기사", type, brand: b, keyword: s.keyword, month, source: "시즌 키워드" }),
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
        ...writeDraft({ kind: "기획기사", type, brand: b, keyword: g.name, month, source: "글로벌 갭" }),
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
            ...writeDraft({ kind: "보도자료", type: "프로모션·기획전", brand: b, keyword: e.name, month, source: "시즌 이벤트" }),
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
