// 네이버 언론사 편집판 구독자 100만 이상 언론사 (기준일: 2026-04-24)
// 출처: 거북이 미디어 전략 연구소 「네이버 언론사 편집판 구독자 수 정리」(네이버 뉴스 언론사 구독 화면 집계)
// tier = 구독자 구간(만 명). exact = 출처에 정확한 수치가 있는 경우만 기재.
// 갱신이 필요하면 이 목록만 수정하면 됩니다.

type Entry = { name: string; tier: 500 | 400 | 300 | 200 | 100; exact?: number };

export const SUBSCRIBER_BASE_DATE = "2026-04-24";

const LIST: Entry[] = [
  // 500만 이상
  { name: "JTBC", tier: 500, exact: 5671979 },
  { name: "YTN", tier: 500, exact: 5511829 },
  { name: "MBC", tier: 500, exact: 5247473 },
  { name: "매일경제", tier: 500 },
  { name: "아시아경제", tier: 500 },
  { name: "중앙일보", tier: 500 },
  { name: "한국경제", tier: 500 },
  // 400만대
  { name: "SBS", tier: 400, exact: 4958639 },
  { name: "KBS", tier: 400, exact: 4814320 },
  { name: "한겨레", tier: 400, exact: 4544377 },
  { name: "국민일보", tier: 400 },
  { name: "동아일보", tier: 400 },
  { name: "머니투데이", tier: 400 },
  { name: "서울경제", tier: 400 },
  { name: "서울신문", tier: 400 },
  { name: "연합뉴스", tier: 400 },
  { name: "이데일리", tier: 400 },
  { name: "조선비즈", tier: 400 },
  { name: "조선일보", tier: 400 },
  { name: "파이낸셜뉴스", tier: 400 },
  { name: "한국일보", tier: 400 },
  { name: "헤럴드경제", tier: 400 },
  // 300만대
  { name: "경향신문", tier: 300, exact: 3936437 },
  { name: "MBN", tier: 300 },
  { name: "노컷뉴스", tier: 300 },
  { name: "뉴스1", tier: 300 },
  { name: "뉴시스", tier: 300 },
  { name: "디지털타임스", tier: 300 },
  { name: "세계일보", tier: 300 },
  { name: "시사저널", tier: 300 },
  { name: "연합뉴스TV", tier: 300 },
  { name: "한국경제TV", tier: 300 },
  // 200만대
  { name: "kbc광주방송", tier: 200, exact: 2563827 },
  { name: "TV조선", tier: 200, exact: 2453983 },
  { name: "경기일보", tier: 200, exact: 2263685 },
  { name: "농민신문", tier: 200, exact: 2201917 },
  { name: "SBS Biz", tier: 200, exact: 2139100 },
  { name: "미디어오늘", tier: 200, exact: 2056140 },
  { name: "강원일보", tier: 200 },
  { name: "데일리안", tier: 200 },
  { name: "매일신문", tier: 200 },
  { name: "문화일보", tier: 200 },
  { name: "부산일보", tier: 200 },
  { name: "비즈워치", tier: 200 },
  { name: "아이뉴스24", tier: 200 },
  { name: "오마이뉴스", tier: 200 },
  { name: "전자신문", tier: 200 },
  { name: "채널A", tier: 200 },
  // 100만대
  { name: "블로터", tier: 100, exact: 1674395 },
  { name: "뉴스타파", tier: 100, exact: 1555267 },
  { name: "대구MBC", tier: 100, exact: 1354774 },
  { name: "CJB청주방송", tier: 100, exact: 1238560 },
  { name: "전주MBC", tier: 100, exact: 1106892 },
  { name: "강원도민일보", tier: 100 },
  { name: "대전일보", tier: 100 },
  { name: "더팩트", tier: 100 },
  { name: "디지털데일리", tier: 100 },
  { name: "매경이코노미", tier: 100 },
  { name: "시사IN", tier: 100 },
  { name: "이코노미스트", tier: 100 },
  { name: "지디넷코리아", tier: 100 },
  { name: "코리아헤럴드", tier: 100 },
  { name: "코메디닷컴", tier: 100 },
  { name: "프레시안", tier: 100 },
  { name: "한겨레21", tier: 100 },
  { name: "한경비즈니스", tier: 100 },
  { name: "헬스조선", tier: 100 },
];

// 네이버 표기와 띄어쓰기·대소문자가 달라도 매칭되도록 정규화
const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();
const BY_NAME = new Map(LIST.map((e) => [norm(e.name), e]));

export const subscriberInfo = (pressName: string) => BY_NAME.get(norm(pressName)) ?? null;
export const isOver1M = (pressName: string) => subscriberInfo(pressName) !== null;

/** 카드 배지용: 정확한 수치가 있으면 "567만", 없으면 "400만+" */
export function subscriberLabel(pressName: string): string | null {
  const e = subscriberInfo(pressName);
  if (!e) return null;
  return e.exact ? `${Math.round(e.exact / 10000).toLocaleString()}만` : `${e.tier}만+`;
}
