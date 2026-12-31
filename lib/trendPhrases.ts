// 전체 분야 트렌드: 모든 언론사 랭킹 기사 제목에서 '이슈 문구'를 뽑아 주차별로 묶습니다.
//
// - 단어 하나(한파, 레깅스)뿐 아니라 붙어 나오는 두 단어(검정 스타킹, 퍼 아우터)를 하나의 문구로 셉니다.
// - '인기·열풍·품절·성장' 같은 흐름 단어는 문구에 넣지 않고 따로 세어, '검정 스타킹 · 인기'처럼 붙여 보여 줍니다.
// - 여러 언론사가 함께 다룬 문구만 남겨, 한 매체의 연재·말머리가 트렌드로 잡히지 않게 합니다.

import { canonical } from "./textClean";
import { normalize } from "./keywords";
import { FASHION_VOCAB } from "./insights";
import { BRAND_GROUP_OF } from "./brands";

/** 흐름을 나타내는 단어 → 화면에 붙일 표현 */
export const SIGNALS: Record<string, string> = {
  인기: "인기", 열풍: "열풍", 돌풍: "열풍", 붐: "열풍", 유행: "유행", 품절: "품절", 완판: "완판", 매진: "품절", 품귀: "품귀",
  대란: "대란", 오픈런: "오픈런", 불티: "불티", 급증: "급증", 성장: "성장", 호황: "호황", 흥행: "흥행",
  뜬다: "뜬다", 떴다: "뜬다", 인증샷: "인증샷", 대세: "대세", 핫템: "핫템", 필수템: "필수템", 꿀템: "꿀템",
  줄서기: "줄서기", 웨이팅: "웨이팅", 신드롬: "신드롬", 챌린지: "챌린지", 재유행: "재유행",
};
// 논란·하락·실종 같은 사건·시세 단어는 소비 흐름이 아니어서 흐름 단어에서 뺌

/** 문구를 이루기엔 너무 일반적인 단어 */
const WEAK = new Set([
  "한국", "국내", "해외", "세계", "전국", "서울", "정부", "대통령", "국민", "시장", "업계", "기업", "회사", "사람", "남성", "여성",
  "사진", "모습", "이야기", "생각", "마음", "시작", "이상", "이하", "정도", "만큼", "대비", "전년", "지난", "이달", "다음",
  "최대", "최고", "최초", "역대", "처음", "마지막", "가격", "판매", "출시", "공개", "선보여", "선봬", "나섰다", "나선",
  "있어", "없어", "같은", "다른", "모든", "어떤", "무엇", "누구", "이런", "그런", "정말", "너무", "많이", "함께",
  "먼저", "우리", "하루", "지금", "아냐", "이렇게", "어디", "이어", "앞두고", "남긴", "빼고", "내가", "깜짝", "매일", "사이",
  "문제", "추가", "추진", "인정", "우려", "대응", "등장", "책임", "얼굴", "반전", "시대", "어린", "빠진", "철회", "금지",
  "위험", "회복", "친구", "아이", "엄마", "아빠", "아들", "딸", "아내", "남편", "부부", "직원", "회장", "발언", "사과", "경고",
  "아침", "새벽", "한국인", "외국인", "중국인", "일본", "미국", "중국", "결과", "상황", "가능", "필요", "변화", "방법", "이름",
  "확인", "요구", "거부", "반대", "지원", "제공", "운영", "진행", "예정", "계획", "기대", "목표", "의미", "효과", "영향", "수준",
  "돌아온", "평균", "청년", "제쳤다", "교체", "제친", "넘어", "넘은", "만든", "나왔다", "뜻밖", "공식", "하면", "간다", "줄줄", "자리",
  "VS", "vs", "THE", "AND", "OF", "IN", "TO", "대신", "본사", "주문", "소문", "글로벌",
]);

/** 분야 표시 (패션 기사와 엮을 때 참고) */
const WEATHER = /한파|폭염|폭설|장마|미세먼지|황사|꽃샘|일교차|추위|더위|무더위|강추위|영하|체감|태풍|가을비|첫눈|열대야|날씨|기온|강풍|빙판|대설|한랭|저온|이상기후/;
const MARKET = /코스피|코스닥|증시|주가|주식|삼성전자|하이닉스|엔비디아|비트코인|코인|반도체|금리|환율|부동산|아파트|집값|분양|청약|젠슨|버핏|GPU|실적|영업익|매출액|배당|공매도|IPO|상장/;
const POLITICS = /흉기|살해|살인|경찰|검찰|징역|구형|선고|탄핵|대통령|민주당|국힘|국민의힘|의원|선거|계엄|내란|혐의|재판|피의자|피습|사망|숨진|사고|폭행|성폭행|수사|구속|체포|기소|특검|장관|총리|국회|북한|김정은|트럼프|시진핑|전쟁|공습|대법원|헌재|윤석열|이재명|한동훈|李|尹/;
const CONSUMER = /소비|쇼핑|매출|가성비|불황|고물가|물가|할인|세일|블프|블랙프라이데이|다이소|쿠팡|편의점|백화점|아울렛|직구|중고|리셀|구독|선물|명절|연말/;
const CULTURE = /드라마|영화|넷플릭스|아이돌|배우|가수|컴백|콘서트|예능|유튜버|인플루언서|셀럽|패션위크|공항/;
const HEALTH = /러닝|마라톤|운동|헬스|필라테스|요가|다이어트|건강|등산|골프|테니스|캠핑|여행|휴가|바캉스/;

export type Field = "패션" | "날씨·시즌" | "소비·유통" | "연예·문화" | "운동·여가" | "경제·증시" | "사회·정치" | "일반";
export const FIELDS: Field[] = ["패션", "날씨·시즌", "소비·유통", "운동·여가", "연예·문화", "일반", "경제·증시", "사회·정치"];

export function fieldOf(phrase: string): Field {
  const words = phrase.split(" ");
  if (words.some((w) => FASHION_VOCAB.has(w) || w in BRAND_GROUP_OF) || /룩$|코어$|패션|스타일|아우터|웨어$/.test(phrase)) return "패션";
  if (WEATHER.test(phrase)) return "날씨·시즌";
  if (HEALTH.test(phrase)) return "운동·여가";
  if (CONSUMER.test(phrase)) return "소비·유통";
  if (CULTURE.test(phrase)) return "연예·문화";
  if (MARKET.test(phrase)) return "경제·증시";
  if (POLITICS.test(phrase)) return "사회·정치";
  return "일반";
}

/** 제목 → { 문구 목록, 흐름 단어 목록 } */
/**
 * 명사 추출기 (수집 스크립트가 형태소 분석기 Kiwi를 연결). 연결돼 있으면 어절마다 명사만 남기고,
 * '갔다·우르르·쏟아진' 같은 동사·부사·관형어는 문구에서 뺍니다. 없으면 예전 방식(조사 떼기)으로 돌아갑니다.
 */
let nounOf: ((eojeol: string) => string | null) | null = null;
export const setNounizer = (fn: typeof nounOf) => {
  nounOf = fn;
};

export function phrasesOf(title: string): { phrases: string[]; signals: string[] } {
  const cleaned = title
    .replace(/\[[^\]]*\]|【[^】]*】|<[^>]*>/g, " | ")
    .replace(/[‘’“”"'`…,.?!:;()~/|=+*#@^]/g, " | ")
    .replace(/·/g, " | ");
  const seq: (string | null)[] = [];
  const signals = new Set<string>();
  for (const raw of cleaned.split(/\s+/)) {
    if (!raw) continue;
    if (raw === "|") {
      seq.push(null);
      continue;
    }
    // 흐름 단어는 조사가 붙어도 잡음 ('인기에', '열풍이')
    const sig = Object.keys(SIGNALS).find((s) => raw.startsWith(s));
    if (sig) {
      signals.add(SIGNALS[sig]);
      seq.push(null);
      continue;
    }
    let t = nounOf ? nounOf(raw) : normalize(raw);
    if (t && nounOf) t = normalize(t) === null ? null : canonical(t); // 형식어·불용어·상투어(단독·기자·비결 등)는 명사여도 빼고, 같은 뜻 표기는 하나로
    seq.push(t && !WEAK.has(t) && !/^\d/.test(t) ? t : null);
  }
  const out = new Set<string>();
  for (let i = 0; i < seq.length; i++) {
    const a = seq[i];
    if (!a) continue;
    out.add(a);
    const b = seq[i + 1];
    if (b && a !== b) out.add(`${a} ${b}`);
  }
  return { phrases: [...out], signals: [...signals] };
}

/* ---------- 주차 파일 ---------- */

/** [제목, 언론사코드, 기사번호, 순위] */
export type TrendSample = [string, string, string, number];
export type TrendPhrase = {
  p: string; // 문구
  n: number; // 기사 수
  pr: number; // 다룬 언론사 수
  best: number; // 가장 높은 순위
  sig?: string; // 가장 많이 함께 나온 흐름 단어
  sn?: number; // 흐름 단어(인기·열풍·품절·성장 등)와 함께 나온 기사 수
  f: Field;
  s: TrendSample[]; // 대표 기사 (최대 4건)
};
export type TrendWeek = { week: string; from: string; to: string; articles: number; phrases: TrendPhrase[] };

export const trendPath = (week: string) => `trends/${week}.json`; // week = 2026-W49
export const weekKey = (year: number, week: number) => `${year}-W${String(week).padStart(2, "0")}`;

type Acc = { n: number; sn: number; presses: Set<string>; best: number; sig: Map<string, number>; s: TrendSample[]; seen: Set<string> };

/** 한 주의 기사 [제목, 언론사코드, 기사번호, 순위] → 주차 요약 */
export function summarizeWeek(week: string, from: string, to: string, articles: TrendSample[]): TrendWeek {
  const acc = new Map<string, Acc>();
  const seenArticle = new Set<string>();
  let total = 0;
  for (const art of articles) {
    const [title, code, aid] = art;
    const id = `${code}/${aid}`;
    if (seenArticle.has(id)) continue; // 같은 기사가 여러 날 랭킹에 있으면 1건
    seenArticle.add(id);
    total++;
    const { phrases, signals } = phrasesOf(title);
    for (const p of phrases) {
      const a: Acc = acc.get(p) ?? { n: 0, sn: 0, presses: new Set<string>(), best: 99, sig: new Map<string, number>(), s: [], seen: new Set<string>() };
      a.n++;
      if (signals.length) a.sn++;
      a.presses.add(code);
      a.best = Math.min(a.best, art[3]);
      for (const g of signals) a.sig.set(g, (a.sig.get(g) ?? 0) + 1);
      a.s.push(art);
      acc.set(p, a);
    }
  }
  let list = [...acc.entries()]
    // 여러 매체가 함께 다룬 문구, 또는 흐름 단어(인기·품절 등)와 두 번 이상 함께 나온 문구
    .filter(([, a]) => a.presses.size >= 2 && (a.n >= 3 || a.sn >= 2))
    .map(([p, a]) => {
      const sig = [...a.sig.entries()].sort((x, y) => y[1] - x[1])[0];
      const samples = a.s
        .sort((x, y) => x[3] - y[3])
        .filter((x, i, arr) => arr.findIndex((z) => z[1] === x[1]) === i) // 매체별 1건
        .slice(0, 4);
      // 문구 자체로 분야를 못 정하면 그 문구가 나온 기사 제목들로 판단 (예: '세종' → 흉기 사건 기사들 → 사회·정치)
      let f = fieldOf(p);
      if (f === "일반") {
        const votes = new Map<Field, number>();
        for (const x of a.s) {
          const g = fieldOf(x[0]);
          if (g !== "일반") votes.set(g, (votes.get(g) ?? 0) + 1);
        }
        const top = [...votes.entries()].sort((x, y) => y[1] - x[1])[0];
        if (top && top[1] >= a.n * 0.5) f = top[0];
      }
      return { p, n: a.n, pr: a.presses.size, best: a.best, sig: sig && sig[1] >= 2 ? sig[0] : undefined, sn: a.sn || undefined, f, s: samples.slice(0, 3) } as TrendPhrase;
    });
  // 두 단어 문구가 한 단어 문구 대부분을 설명하면 한 단어는 뺌 ('스타킹' 대신 '검정 스타킹')
  const pairs = list.filter((x) => x.p.includes(" "));
  list = list.filter((x) => x.p.includes(" ") || !pairs.some((b) => b.p.split(" ").includes(x.p) && b.n >= x.n * 0.7));
  list.sort((a, b) => b.n * Math.log2(1 + b.pr) - a.n * Math.log2(1 + a.pr));
  // 많이 나온 문구 상위 150개 + 흐름 단어와 함께 나온 생활·소비 문구는 순위와 상관없이 모두 보관
  const top = list.slice(0, 150);
  const keep = new Set(top.map((x) => x.p));
  const extra = list.filter((x) => !keep.has(x.p) && (x.sn ?? 0) >= 2 && x.f !== "사회·정치" && x.f !== "경제·증시").slice(0, 150);
  return { week, from, to, articles: total, phrases: [...top, ...extra] };
}
