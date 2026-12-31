// 2027 월별 마스터플랜 — 행 구조, 회사 작성 기준(노션 인수인계 가이드), 추천안 생성
//
// 회사 기준 출처: 노션 '업무 인수인계｜패션 기획기사 작성 및 기사화' / '이랜드월드 패션 보도자료'
//  - 기획 문장 틀: [시장·고객의 변화]에 주목해, [브랜드]가 [고객 발견]을 [실행]으로 연결한 과정을 보여준다. [성과]를 근거로 [경쟁력]을 설명한다.
//  - 기획기사 헤드라인 6유형 / 보도자료 11유형 / 보도자료 브랜드 부킹 D-7 사전 세팅
//  - [ ] 표시는 담당 부서에서 확인해 채울 자리 (확인되지 않은 수치·사례를 미리 쓰지 않음)

import type { GlobalDay } from "./globalFormat";
import { gapLevel } from "./globalFormat";
import { ENTITY_BY_ID } from "./globalEntities";
import { eventsInWeek, reportersForKeywords, weekMonday, weekMonth, weekRangeLabel, weeksInYear, type Reporter, type SeasonKeyword } from "./insights";
import { ALL_PLAN_BRANDS, brandByName, brandsForGlobal, brandsForKeyword, CORPORATE, type ElandBrand } from "./elandBrands";
import { BRAND_GROUP_OF } from "./brands";
import { fieldOf } from "./trendPhrases";
import { fitOf, headlineCandidates, topicFromFit } from "./headlineStudio";

export const PLAN_YEAR = 2027;

export const FEATURE_TYPES = ["소비 트렌드형", "문화·역사 해설형", "성장·역량형", "브랜드 전략형", "조직·혁신형", "사업 모델형"] as const;
// 할인·혜택 홍보(프로모션·기획전)는 기사화 소재로 쓰지 않아 유형에서 뺌
export const PR_TYPES = [
  "상품 출시", "협업·앰버서더·화보", "매장 오픈·리뉴얼", "브랜드 행사", "판매 성과·완판",
  "서비스·구매 경험 개선", "모집·채용", "패션 브랜드 사회공헌", "인증·수상·상생", "패션 사업전략·계약",
] as const;
export const STATUSES = ["아이디어", "내부 미팅", "초안", "기자 협의", "품의", "배포·전달", "게재·성과 정리"] as const;

export type Kind = "기획기사" | "보도자료";
export type Source = "시즌 키워드" | "사회 현상" | "글로벌 갭" | "주차 플래너" | "시즌 이벤트" | "직접 입력";

/** 할인·혜택성 소재 (블랙프라이데이, 수험생 할인, 세일, 쿠폰 등) — 기사 소재로 쓸 수 없어 추천에서 제외 */
export const PROMO = /할인|세일|특가|블프|블랙\s?프라이데이|쿠폰|적립|증정|사은품|기획전|프로모션|최저가|반값|페이백|무료배송|포인트|혜택|경품|이벤트|빼빼로/i;
export const isPromo = (text: string) => PROMO.test(text);

/** 초안 생성 방식 버전 — 올리면 손대지 않은 예전 추천 행을 새 방식으로 다시 만듦 */
export const DRAFT_VERSION = 5;

/** 노션 '바로 복제해 쓰는 기획안' 항목 */
export type PlanDetail = {
  why: string; // 독자가 지금 관심을 가질 이유
  message: string; // 회사 핵심 메시지
  ebg: string; // 대표 EBG 스토리 / 업무 변화 (발견 → 실행 → 결과)
  proof: string; // 공개 가능한 근거 (수치 2~3개, 기간·범위·출처)
  outline: string; // 본문 구성 (변화 / 발견 / 실행 / 성과 / 확장)
  ask: string; // 기자에게 확인할 것
  todo: string; // 내부 보완 과제 (항목 / 담당자 / 확인 기한)
  photos: string; // 준비할 사진
  approval: string; // 공개 범위·품의
};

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
  title: string; // 헤드라인
  subtitle: string; // 부제
  reporter: string; // '홍길동|언론사코드' (랭킹 기반) 또는 직접 입력 이름
  reporterName: string;
  press: string;
  status: (typeof STATUSES)[number];
  memo: string;
  auto: boolean; // 자동 추천 후 아직 손대지 않은 행
  v?: number; // 초안 생성 방식 버전 (DRAFT_VERSION)
  signal?: string; // 소재와 함께 나온 흐름 단어 (인기·열풍·품절 등)
  gen?: string; // 마지막으로 자동 생성한 헤드라인 (사용자가 고치지 않았는지 확인용)
  plan?: Partial<PlanDetail>; // 기획안 상세 (노션 양식)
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
  /** 시즌 이벤트: 행사명과 그 시기의 사회 흐름 / 사회 현상: 함께 나온 흐름 단어 */
  context?: { event?: string; social?: string; signal?: string; field?: string };
};

/**
 * 기획 문장·가제·부제 초안 — 노션 '패션 기획기사 작성 및 기사화' 기준
 *  - 기획 문장: 변화에 주목해 → 브랜드가 [발견]을 [실행]으로 연결한 과정을 보여준다 → [성과]를 근거로 [경쟁력]을 설명한다
 *  - 가제: 독자가 궁금해할 변화·통념을 따옴표 훅으로 앞세우고(…), 부제에 이랜드월드·브랜드와 증명할 근거
 *  - [ ]는 내부 미팅에서 확인해 채울 자리 (확인되지 않은 수치·장면은 미리 쓰지 않음)
 */
export function writeDraft({ kind, type, brand: b, keyword, month, source, context }: DraftInput): { topic: string; title: string; subtitle: string } {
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
        ? `${context?.event ?? kw}${josa(context?.event ?? kw, "을", "를")} 앞두고, ${who}${ga} ${target}에게 [대표 상품·소식]을 알린다. [고객 반응·수치]를 근거로 브랜드 경쟁력을 보여준다.`
        : `${now} ‘${kw}’${josa(kw, "을", "를")} 찾는 ${target}에 맞춰, ${who}${ga} [대표 상품·소식]을 알린다. [고객 반응·수치]를 근거로 브랜드 경쟁력을 보여준다.`;
    const t: Record<string, { title: string; subtitle: string }> = {
      "협업·앰버서더·화보": { title: `${name}, [협업 상대·모델]과 함께한 ${now} 화보 공개`, subtitle: `[협업 의미] — [시즌 대표 상품]` },
      "판매 성과·완판": { title: `${name} [상품명], [판매 성과 수치] 돌파`, subtitle: `[집계 기간·범위] 기준…[고객 반응]` },
    };
    return { topic, ...(t[type] ?? { title: `${name}, ${now} ‘${kw}’ [상품명] 출시`, subtitle: `[고객 효용] — [출시일·채널]` }) };
  }

  /* ---- 기획기사 ---- */
  const angle = ANGLE[type] ?? ANGLE["소비 트렌드형"];
  // 소재·트렌드형 기사는 헤드라인 스튜디오로: 소재 테마 × 브랜드 카테고리의 연결고리(아이템·장면)로 작성
  if (["소비 트렌드형", "문화·역사 해설형", "브랜드 전략형"].includes(type) && b.name !== CORPORATE.name) {
    const hc = headlineCandidates({ keyword, brand: b.name, month, signal: context?.signal });
    const tp = topicFromFit({ keyword, brand: b.name, signal: context?.signal, act: angle.act, power: angle.power });
    if (hc.list.length && tp && hc.fit.theme?.id !== "general") {
      const lead = source === "시즌 이벤트" && context?.event ? `${context.event}${josa(context.event, "을", "를")} 앞두고, ` : "";
      return { topic: lead + tp, title: hc.list[0].title, subtitle: hc.list[0].subtitle };
    }
  }
  const sigWord = context?.signal ? ` ${context.signal}` : "";
  const change =
    source === "시즌 이벤트" && context?.event
      ? `${context.event}${josa(context.event, "을", "를")} 앞두고 ${context.social ?? `‘${kw}’ 관심이 커지는 시기`}`
      : source === "사회 현상"
      ? `랭킹 기사로 확인되는 ‘${kw}${sigWord}’ 흐름이 ${target}의 옷차림과 소비로 이어지는 지점`
      : source === "글로벌 갭"
      ? `해외에서는 ‘${kw}’ 관련 이슈가 먼저 화제가 됐지만 국내 보도는 아직 적은 흐름`
      : source === "시즌 키워드"
        ? `해마다 이맘때 ‘${kw}’${josa(kw, "을", "를")} 찾는 ${target}${josa(target, "이", "가")} 다시 늘어나는 흐름`
        : `‘${kw}’${josa(kw, "을", "를")} 둘러싼 ${target}의 소비 변화`;
  const topic = `${change}에 주목해, ${who}${ga} [고객에게서 발견한 점]을 ${angle.act}을 보여준다. [성과 수치·기간]을 근거로 ${angle.power}을 설명한다.`;

  const sub = (tail: string) => `${intro(b)}, ${tail}`;
  // 사회 현상과 엮은 기획: 패션 밖의 흐름을 앞세우고 옷차림·소비로 연결
  if (source === "사회 현상") {
    return {
      topic,
      ...pickOf(kw + b.name, [
        { title: `‘${kw}${sigWord}’ 뒤엔 옷차림이 있다…${target}${josa(target, "이", "가")} 꺼내 든 [아이템]`, subtitle: sub(`[그 흐름에서 발견한 고객 행동]을 [대표 상품]으로 연결…[성과 수치]`) },
        { title: `${kw}${sigWord}에 ${now} 옷장도 움직였다…[아이템] 찾는 ${target}`, subtitle: sub(`[고객 발견]에서 출발한 [대표 상품]…[대표 반응]`) },
        // 날씨·운동·여가처럼 '어디에 무엇을 입고 가는가'가 성립하는 흐름에만
        ...(["날씨·시즌", "운동·여가", "연예·문화"].includes(context?.field ?? "")
          ? [{ title: `“${kw}, 무엇을 입을까”…${target}의 새 고민에 답한 [아이템]`, subtitle: sub(`[사용 장면]에 맞춘 [대표 상품] 설계와 [성과 수치]`) }]
          : []),
      ]),
    };
  }
  // 시즌 이벤트와 엮은 기획: 행사 자체(할인)가 아니라 그 시기의 생활 장면을 앞세움
  if (source === "시즌 이벤트" && context?.event) {
    return {
      topic,
      ...pickOf(kw + b.name, [
        { title: `${context.event} 앞두고 ${target}${josa(target, "이", "가")} 먼저 챙기는 ‘${kw}’`, subtitle: sub(`[고객 발견]에서 출발한 [대표 상품]…[대표 반응]`) },
        { title: `“${kw}, 무엇이 기준일까”…${context.event} 시즌 ${target}의 선택`, subtitle: sub(`[선택 기준]을 반영한 [대표 상품]과 [성과 수치]`) },
      ]),
    };
  }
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

/** 시즌 이벤트 → 할인 행사가 아니라 그 시기의 생활 장면·사회 흐름과 엮은 기획 소재 */
const EVENT_ANGLE: Record<string, { brands: string[]; kw: string; social: string; type: (typeof FEATURE_TYPES)[number] }[]> = {
  설날: [{ brands: ["로이드"], kw: "명절 가족 선물", social: "가족이 모이는 명절에 세대를 넘어 주고받는 선물·옷차림 문화", type: "소비 트렌드형" }],
  추석: [{ brands: ["로이드"], kw: "명절 가족 선물", social: "가족이 모이는 명절에 세대를 넘어 주고받는 선물·옷차림 문화", type: "소비 트렌드형" }],
  개학: [{ brands: ["스파오키즈", "뉴발란스키즈"], kw: "새 학기 등교룩", social: "새 학기마다 되풀이되는 아이 등교 준비와 그 기준", type: "소비 트렌드형" }],
  어린이날: [{ brands: ["스파오키즈", "뉴발란스키즈"], kw: "어린이날 선물", social: "아이 한 명에게 가족의 관심과 지출이 모이는 '텐포켓' 소비 흐름", type: "소비 트렌드형" }],
  어버이날: [{ brands: ["로이드"], kw: "부모님 선물", social: "부모 세대 선물을 실용과 취향으로 고르는 흐름", type: "소비 트렌드형" }],
  수능: [{ brands: ["스파오", "뉴발란스"], kw: "수능 이후 첫 꾸밈", social: "수능을 마친 수험생이 처음 스스로 옷을 고르기 시작하는 시기", type: "소비 트렌드형" }],
  크리스마스: [{ brands: ["스파오"], kw: "연말 패밀리 파자마", social: "연말 홈파티·가족 모임 문화와 함께 커지는 시즌 홈웨어", type: "소비 트렌드형" }],
};

/** 전체 분야 트렌드 요약 (주차별 흐름 문구) — /api/archive/trends?digest=1 */
export type SocialDigestWeek = { week: string; from: string; items: { p: string; sig?: string; f: string; n: number; pr: number; sn: number; t: string }[] };
const FIELD_BRANDS: Record<string, string[]> = {
  "날씨·시즌": ["스파오", "뉴발란스"],
  "운동·여가": ["뉴발란스"],
  "연예·문화": ["미쏘", "후아유"],
  "소비·유통": ["스파오"],
  패션: ["스파오"],
};

/* ---------- 기획안 상세 기본값 (노션 '바로 복제해 쓰는 기획안'·'대표 사례 8건'의 내부 질문) ---------- */
const OUTLINE_BY_TYPE: Record<string, string> = {
  "소비 트렌드형": "① 변화: 왜 지금 이 이야기인가(소비자 선택의 변화·외부 근거)\n② 발견: 어디서 어떤 고객 행동을 봤나\n③ 실행: 그 발견으로 바꾼 사양·상품 구성(사양 나열 대신 '왜 이 사양인가')\n④ 성과: 기간·범위가 명확한 수치, 대표 반응\n⑤ 확장: 확정된 다음 계획",
  "문화·역사 해설형": "① 변화: 과거의 아이템과 지금의 재해석\n② 발견: 왜 지금 다시 선택되는가\n③ 실행: 기존과 달리 설계한 점\n④ 성과: 고객 반응·판매 수치\n⑤ 확장: 시즌을 넘는 전개 근거",
  "성장·역량형": "① 변화: 눈에 보이는 성과\n② 발견: 성과 뒤의 원인\n③ 실행: 누가 어떤 상품을 기획했고 역할이 어떻게 커졌나\n④ 성과: 핵심 수치(분모·범위 명시)\n⑤ 확장: 회사 역량과의 연결",
  "브랜드 전략형": "① 변화: 고객의 생활 변화\n② 발견: 누구와 무엇을 함께 구매하는가\n③ 실행: 전략명과 상품군 구성\n④ 성과: 상품군 성장률·비중 변화\n⑤ 확장: 라이프스타일로의 확장",
  "조직·혁신형": "① 변화: 현장의 문제(기존 업무 병목)\n② 발견: 무엇이 속도를 막았나\n③ 실행: 달라진 업무 방식·사람이 판단하는 지점\n④ 성과: 동일 업무의 전후 비교\n⑤ 확장: 적용 범위와 확대 계획",
  "사업 모델형": "① 변화: 업계의 질문\n② 발견: 고객 조사로 확인한 요구\n③ 실행: 상품·생산·매장·채널을 잇는 구조\n④ 성과: 유입·가입·판매 지표(집계 단위 명시)\n⑤ 확장: 재생산·학습과 다음 실행",
};
/** 노션 '리드: 시장 상황이나 실제 장면으로 독자를 들여보낸다' — 유형별 리드 출발점 */
const LEAD_BY_TYPE: Record<string, string> = {
  "소비 트렌드형": "소비자 선택의 변화(예: 겨울 신발을 고르는 기준의 변화)",
  "문화·역사 해설형": "과거의 아이템이 다시 선택되는 현상",
  "성장·역량형": "눈에 보이는 성과와 그 뒤의 질문",
  "브랜드 전략형": "고객의 생활 변화(예: 가족이 함께하는 쇼핑 경험)",
  "조직·혁신형": "현장의 문제(예: 기획부터 판매까지 걸리는 시간)",
  "사업 모델형": "업계의 질문이나 확인된 현장 장면(예: 매장 대기 줄)",
};
const leadGuide = (type: string) =>
  `리드: ${LEAD_BY_TYPE[type] ?? LEAD_BY_TYPE["소비 트렌드형"]}로 시작\n` +
  "  [현상·장면 1문단] → [이 변화가 중요한 이유 1문단] → [이랜드월드·브랜드 사례로 연결 1문단]\n" +
  "  ※ 실제로 확인된 장면이 없으면 가상의 고객을 만들지 말고, 확인 가능한 시장 변화로 도입\n";

export const MEETING_QUESTIONS: Record<string, string[]> = {
  공통: [
    "이번 기사 이후 고객·업계가 우리를 어떻게 보기를 원하는가? 지금 알려야 하는 이유는?",
    "어디에서 어떤 고객 행동을 봤는가? 기존 생각과 달랐던 점은?",
    "그 발견으로 상품·가격·생산·매장·업무 중 무엇을 바꿨는가? 누가 결정했는가?",
    "무엇이 얼마나 개선됐는가? 비교 기간과 대상은? 전체 성장과 특정 상품 성장을 구분할 수 있는가?",
    "예상과 다른 반응은 무엇이었나? 이를 다음 기획에 어떻게 반영했나? 확정된 다음 계획과 목표를 구분할 수 있는가?",
    "공개 가능한 수치·사진·표현은 어디까지인가? 별도 검토가 필요한 내용은?",
  ],
  "소비 트렌드형": ["고객이 기존 상품에서 불편해한 것은?", "관찰 뒤 바꾼 구체적 사양은?", "완판 기록의 회차·색상·시점, 판매 수치의 집계 범위는?"],
  "문화·역사 해설형": ["기존 아이템과 달라진 점은?", "이 계절·상황에도 가능한 이유는?", "한 시즌 이후 계속 전개할 근거는?"],
  "성장·역량형": ["글로벌 본사 상품과 자체 기획 상품을 구분하는 기준은? 비중의 분모는?", "기획 권한은 언제 어떤 계기로 확대됐나?", "'기획'과 '생산' 주체·국가를 각각 확인했나?"],
  "브랜드 전략형": ["누구와 무엇을 함께 구매하는가?", "전략이 드러나는 상품군의 성장률·비중은?", "슬로건 외에 실제로 달라진 상품 구성은?"],
  "조직·혁신형": ["예전에는 누구의 승인이 필요했고 지금은 누가 결정하는가?", "실제 사례의 시작과 출시 시점은?", "속도 비교를 동일 업무·시작점·종료점으로 맞췄나?"],
  "사업 모델형": ["고객 조사 뒤 실제 바뀐 디자인·품목은?", "신규 고객과 기존 팬을 어떻게 구분하는가?", "유입이 가입·구매로 이어졌는가? 리오더 품목과 성과는?"],
};

export function defaultDetail(r: Pick<PlanRow, "kind" | "type" | "evidence" | "brand" | "keyword" | "reporterName" | "press">): PlanDetail {
  const b = brandByName(r.brand) ?? CORPORATE;
  const angle = ANGLE[r.type] ?? ANGLE["소비 트렌드형"];
  return {
    why: r.evidence ? `${r.evidence}\n→ [이 흐름이 지금 독자에게 중요한 이유 한 문장]` : "[시장·고객 변화와 근거]",
    message:
      r.kind === "기획기사"
        ? `${angle.power} (${b.name === CORPORATE.name ? "이랜드월드" : `${b.name}`} 사례)\n※ 중심 메시지는 하나만 — 매출 성장·채용 브랜딩·고객 확대 등 나머지는 근거나 후속 기획으로 배치`
        : "[이 소식으로 전할 브랜드 경쟁력]",
    ebg: "[고객에게서 발견한 사실] → [이를 해석한 질문] → [실제 바꾼 내용] → [고객 반응·성과] → [다음 실행]",
    proof: "1. [수치] · [기간] · [범위] · [출처·확인 담당]\n2. [수치] · [기간] · [범위] · [출처·확인 담당]",
    outline: r.kind === "기획기사" ? leadGuide(r.type) + (OUTLINE_BY_TYPE[r.type] ?? OUTLINE_BY_TYPE["소비 트렌드형"]) : "리드: 누가·언제·무엇을 · 2문단: 배경·고객 효용 · 3문단: 상품·일정 · 관계자 멘트",
    ask: `${r.reporterName ? `${r.reporterName}(${r.press}) — ` : ""}이 주제에서 독자에게 가장 흥미로운 부분 / 상품·시장·기업 전략 중 더 깊이 다룰 쪽 / 추가로 필요한 비교 수치·과거 기준점·인터뷰 대상 / 사진·자료 전달 시점과 예상 게재 일정`,
    todo: "[항목] / [담당자] / [확인 기한]",
    photos: "[주장과 연결되는 사진·화면 / 캡션]",
    approval: "[확인 상태와 최종 승인본]",
  };
}

/** 노션 '표현 점검' 기준 — 헤드라인·부제·기획 문장에서 근거 확인이 필요한 표현 */
export function expressionWarnings(text: string): string[] {
  const out: string[] = [];
  if (/최초|유일|역대|최대|1위|넘버원|No\.?1/i.test(text)) out.push("'최초·역대·1위'는 범위와 근거가 확인된 경우에만 씁니다.");
  if (/끝났다|끝내|종말|전면|모두가|모든/.test(text)) out.push("변화를 단정하지 말고 확인된 고객 선택의 변화 수준으로 표현합니다.");
  if (/완판|품절|매진|오픈런/.test(text)) out.push("완판·품절은 회차·색상·시점 등 기준을 확인해 적습니다.");
  if (/\d+\s*(%|배)|증가|성장/.test(text)) out.push("수치는 비교 기준(전년·평소 대비)과 집계 범위를 함께 확인합니다.");
  if (isPromo(text)) out.push("할인·혜택 내용은 기사 소재로 쓰지 않습니다.");
  return out;
}

/** 노션 '헤드라인·부제' 규칙 — 제목은 변화 하나, 부제는 브랜드와 증명 */
export function headlineChecks(title: string, subtitle: string, brand: string): string[] {
  const out: string[] = [];
  if (!title.trim()) return out;
  const both = `${title} ${subtitle}`;
  const name = brand || "이랜드월드";
  if (!both.includes(name) && !/이랜드/.test(both))
    out.push(`제목·부제에 기업·브랜드명이 없습니다. 첫 브랜드 소개 문단에서 이랜드월드와 ${name}의 관계를 분명히 밝힙니다.`);
  const subs = subtitle.split(/\n+/).map((x) => x.trim()).filter(Boolean);
  if (subs.length > 1) out.push("부제가 여러 개면 시장 변화·실행·성과를 하나씩 맡기고 같은 내용을 반복하지 않습니다.");
  const words = (x: string) => new Set((x.replace(/\[[^\]]*\]/g, " ").match(/[가-힣A-Za-z0-9]{2,}/g) ?? []).filter((w) => w !== name && !/^(이랜드월드|전개하는|브랜드)$/.test(w)));
  const tw = words(title);
  const dup = [...words(subtitle)].filter((w) => tw.has(w));
  if (dup.length >= 3) out.push(`부제가 제목의 표현(${dup.slice(0, 3).join("·")})을 되풀이합니다. 부제에는 그 변화를 증명할 브랜드·실행·성과를 담습니다.`);
  return out;
}

/** 노션 '중심 메시지를 고른다' — 여러 메시지를 같은 비중으로 넣었는지 */
export function messageFocusWarning(message: string): string | null {
  const body = message.replace(/※.*$/gm, "");
  const groups = [/매출|실적|성장/, /채용|인재|조직문화/, /가족|고객 확대|신규 고객/, /글로벌|해외|수출/, /ESG|사회공헌|친환경/, /AI|AX|디지털/];
  const hit = groups.filter((g) => g.test(body)).length;
  return hit >= 3 ? "메시지가 여러 갈래입니다. 이번 기사에 필요한 중심 메시지 하나를 고르고 나머지는 근거나 후속 기획으로 옮깁니다." : null;
}

export function generateMonth(
  month: number,
  ctx: { seasons: SeasonKeyword[]; globalDays: GlobalDay[]; planner: PlannerPlan; reporters: Reporter[]; book: AddressEntry[]; social?: SocialDigestWeek[] }
): PlanRow[] {
  const weeks = weeksOfMonth(month);
  const rows: PlanRow[] = [];
  const assigned = new Map<string, number>(); // 한 기자에게 몰리지 않도록 상위 3명 중 배정이 적은 기자 선택
  const pick = (r: Omit<PlanRow, "id" | "reporter" | "reporterName" | "press" | "status" | "memo" | "auto" | "v" | "plan" | "gen">): PlanRow => {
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
      v: DRAFT_VERSION,
      gen: r.title,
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
    if (s.isBrand || isPromo(s.keyword)) continue; // 경쟁 브랜드명·할인 행사는 소재가 아님
    const brands = brandsForKeyword(s.keyword).slice(0, 2);
    for (const b of brands) {
      const key = `${b.name}-${s.keyword}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const type = STYLE_WORDS.has(s.keyword) ? "문화·역사 해설형" : "소비 트렌드형";
      rows.push(
        pick({
          month, week: s.pitchWeek, brand: b.name, kind: "기획기사", type, source: "시즌 키워드", keyword: s.keyword,
          evidence: `${s.years.join("·")}년 반복 · ${s.startWeek}주차 랭킹 진입 → ${s.peakWeek}주차(${weekRangeLabel(PLAN_YEAR, s.peakWeek)}) 피크 · 랭킹 기사 ${s.total}건`,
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
      if (i.kr < 0 || gapLevel(i) === "covered" || isPromo(i.name)) continue;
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

  // ④ 시즌 이벤트 — 할인 행사가 아니라 그 시기의 생활 장면과 엮은 기획기사. 배포는 이벤트 1주 전
  for (const pw of weeks) {
    const w = pw + 1;
    for (const e of eventsInWeek(PLAN_YEAR, w)) {
      for (const ang of EVENT_ANGLE[e.name] ?? []) {
        for (const name of ang.brands) {
          const b = brandByName(name)!;
          rows.push(
            pick({
              month, week: pw, brand: b.name, kind: "기획기사", type: ang.type, source: "시즌 이벤트", keyword: ang.kw,
              evidence: `${e.name} ${e.date} (${w}주차) — 1주 전 배포 · 엮을 흐름: ${ang.social}`,
              ...writeDraft({ kind: "기획기사", type: ang.type, brand: b, keyword: ang.kw, month, source: "시즌 이벤트", context: { event: e.name, social: ang.social } }),
            })
          );
        }
      }
    }
  }

  // ⑤ 사회 현상: 과거 같은 달 전체 분야 랭킹에서 '인기·열풍·품절' 같은 흐름과 함께 나온 문구 (패션 밖 흐름 포함)
  const soc = new Map<string, { p: string; sig: Map<string, number>; f: string; n: number; sn: number; pr: number; years: Set<string>; t: string }>();
  for (const wk of ctx.social ?? []) {
    if (+wk.from.slice(5, 7) !== month) continue;
    for (const it of wk.items) {
      if (isPromo(it.p) || isPromo(it.t)) continue;
      const a = soc.get(it.p) ?? { p: it.p, sig: new Map<string, number>(), f: it.f, n: 0, sn: 0, pr: 0, years: new Set<string>(), t: it.t };
      a.n += it.n;
      a.sn += it.sn;
      a.pr = Math.max(a.pr, it.pr);
      a.years.add(wk.from.slice(0, 4));
      if (it.sig) a.sig.set(it.sig, (a.sig.get(it.sig) ?? 0) + it.sn);
      soc.set(it.p, a);
    }
  }
  const socialTop = [...soc.values()]
    .filter((a) => {
      const two = a.p.includes(" ");
      // 흐름 단어가 이 문구와 실제로 붙어 나온 경우(기사 30% 이상)만 — '쿠팡'·'AI'처럼 늘 나오는 단어는 제외
      if (a.sn < Math.max(2, a.n * 0.3)) return false;
      // 한 단어는 날씨·운동·패션처럼 그 자체로 생활 장면인 것만 ('러닝', '한파'), 나머지는 두 단어 문구만 ('다이소 대란')
      // (분야는 기사 제목이 아니라 문구 자체로 판단 — '좋다고', '일가족' 같은 말이 섞이지 않게)
      if (!two && (!["날씨·시즌", "운동·여가", "패션"].includes(fieldOf(a.p)) || /^(패션|스타일|옷|의류)$/.test(a.p))) return false;
      if (/수능|설날|추석|개학|어린이날|어버이날|크리스마스/.test(a.p)) return false; // 시즌 이벤트로 따로 다룸
      return !!FIELD_BRANDS[a.f] || (a.f === "일반" && a.years.size >= 2);
    })
    .sort((a, c) => c.years.size - a.years.size || c.sn * c.pr - a.sn * a.pr)
    .slice(0, 3);
  for (const a of socialTop) {
    const sig = [...a.sig.entries()].sort((x, y) => y[1] - x[1])[0]?.[0];
    const words = a.p.split(" ");
    const direct = words.flatMap((w) => brandsForKeyword(w));
    // 소재와 말이 되게 엮이는 브랜드만 (예: 감기 × 로엠 같은 조합은 만들지 않음)
    const pool = [...direct, ...(FIELD_BRANDS[a.f] ?? []).map((n) => brandByName(n)!).filter(Boolean), ...ALL_PLAN_BRANDS.filter((x) => x.name !== CORPORATE.name)];
    const b = pool.find((x) => {
      const f = fitOf(a.p, x.name);
      return f.ok && f.theme?.id !== "general";
    });
    if (!b) continue;
    rows.push(
      pick({
        month, week: midWeek, brand: b.name, kind: "기획기사", type: "소비 트렌드형", source: "사회 현상", keyword: a.p, signal: sig,
        evidence: `${[...a.years].sort().join("·")}년 ${month}월 전체 분야 랭킹 '${a.p}${sig ? ` ${sig}` : ""}' 기사 ${a.n}건·매체 ${a.pr}곳 (${a.f}) · 예: ${a.t}`,
        ...writeDraft({ kind: "기획기사", type: "소비 트렌드형", brand: b, keyword: a.p, month, source: "사회 현상", context: { signal: sig, field: a.f } }),
      })
    );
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
  keyword: "", evidence: "", topic: "", title: "", subtitle: "", reporter: "", reporterName: "", press: "", status: "아이디어", memo: "", auto: false, v: DRAFT_VERSION,
});

export const PLAN_BRANDS = ALL_PLAN_BRANDS.map((b) => b.name);
