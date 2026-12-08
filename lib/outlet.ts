// 기자명 자리에 들어오면 안 되는 매체명 판별 (화면·수집 공통)
import { isOver1M } from "./subscribers";

/** 언론사 이름·'네이버' 같은 매체명은 기자명이 아님 */
export function isOutletName(name: string): boolean {
  return (
    /네이버|뉴스|일보|신문|경제|방송|통신|미디어|저널|조선|동아|중앙|한겨레|경향|연합|뉴시스|매경|한경|머니|헤럴드|데일리|비즈|투데이|타임스|포스트|위클리|매거진|프레스|닷컴|TV|tv/.test(name) ||
    isOver1M(name)
  );
}

// 한국 성씨 (첫 글자) — 이름처럼 보이지만 성씨로 시작하지 않는 말('더스쿠프', '전했고' 등)을 거르기 위함
const SURNAME1 = new Set([..."김이박최정강조윤장임한오서신권황안송류전홍고문양손배백허유남심노하곽성차주우구민진나지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예봉경사부가복태목형피두감음빈동온호범좌라승시맹갈"]);
const SURNAME2 = ["남궁", "황보", "제갈", "선우", "독고", "사공", "서문", "동방"];
// 조사·어미로 끝나는 말 ('이번에', '전했고')
const ENDING = /[에고며서를을도만와과께야요다]$/;
const COMMON = new Set(["현재", "이날", "오늘", "지난", "최근", "정부", "한편", "이후", "이번", "당시", "전문", "이상", "장관", "대표", "회장", "사장", "고객", "구독", "기사", "전체", "조선", "한국", "서울", "전국", "국내", "해외", "정치", "사회", "경제", "문화", "연예", "스포츠", "오피니언", "편집", "편집국", "관리자", "운영자", "온라인", "디지털", "뉴스팀", "취재팀", "기획팀"]);

/** 사람 이름으로 볼 수 있는 2~4글자 한글인지 */
export function isPlausibleName(name: string): boolean {
  if (!/^[가-힣]{2,4}$/.test(name) || COMMON.has(name) || isOutletName(name) || ENDING.test(name) || /(팀|부|실|국|센터)$/.test(name)) return false;
  if (name.length === 4) return SURNAME2.some((s) => name.startsWith(s));
  return SURNAME1.has(name[0]) || SURNAME2.some((s) => name.startsWith(s));
}
