// 주제(카테고리) 필터 — 기사 제목 키워드로 판별합니다.
// 네이버 랭킹에는 '패션' 섹션 구분이 없어서, 제목에 아래 키워드가 들어간 기사를 해당 주제로 봅니다.
// 키워드를 추가·삭제한 뒤에는 GitHub Actions의 '랭킹 아카이브' 워크플로를 mode=reindex 로 한 번 실행하면
// 과거 기간 데이터에도 바뀐 키워드가 반영됩니다.

import { isCornerArticle } from "./corner";
import { mentionsAnyBrand } from "./brands";

export type TopicId = "fashion" | "corner";

type TopicDef = {
  id: TopicId;
  label: string;
  include: string[]; // 하나라도 포함되면 해당 주제
  exclude: string[]; // 포함되면 제외 (오탐 방지)
  match?: (title: string) => boolean; // 키워드 대신 직접 판별할 때
};

export const TOPICS: TopicDef[] = [
  {
    id: "fashion",
    label: "패션",
    include: [
      // 업계 (브랜드명은 lib/brands.ts 사전으로 따로 판별)
      "패션", "의류", "어패럴", "SPA", "편집숍", "아울렛", "명품",
      // 품목 ('가방'·'시계'·'신발'처럼 단독으로는 애매한 단어는 패션 맥락 표현만)
      "패딩", "다운재킷", "경량패딩", "롱코트", "트렌치코트", "니트", "카디건", "청바지", "데님", "원피스",
      "레깅스", "란제리", "운동화", "스니커즈", "러닝화", "명품백", "핸드백", "명품 가방", "명품 시계",
      "손목시계", "주얼리", "선글라스", "아우터", "셋업", "플리스", "후리스",
      // 스타일·화제
      "공항패션", "공항룩", "데일리룩", "하객룩", "출근룩", "착장", "OOTD", "패션위크", "런웨이", "컬렉션",
      "앰배서더", "화보", "스타일링", "코디",
    ],
    // 정치·사건 맥락에서 명품이 언급되는 기사는 패션으로 보지 않음
    exclude: ["코트디부아르", "K2 전차", "발명품", "화보면", "생일화보", "[오늘의 날씨]", "날씨]", "김건희", "통일교", "매관매직", "청탁", "뇌물", "수수 의혹"],
  },
  {
    // 제목에 [코너명]이 들어간 기자 기획 코너기사 (판별 규칙은 lib/corner.ts)
    id: "corner",
    label: "코너기사",
    include: [],
    exclude: [],
    match: isCornerArticle,
  },
];

export const TOPIC_LABEL: Record<TopicId, string> = Object.fromEntries(TOPICS.map((t) => [t.id, t.label])) as Record<
  TopicId,
  string
>;

/** 제목이 해당 주제에 속하는지 */
export function matchTopic(title: string, topic: TopicId): boolean {
  const def = TOPICS.find((t) => t.id === topic);
  if (!def) return false;
  if (def.match) return def.match(title);
  const t = ` ${title} `;
  if (def.exclude.some((w) => t.includes(w))) return false;
  if (topic === "fashion" && mentionsAnyBrand(title)) return true; // 패션 브랜드 언급 기사는 패션으로
  return def.include.some((w) => (/^[A-Za-z&0-9 ]+$/.test(w) ? matchLatin(t, w) : t.includes(w)));
}

// 영문 키워드는 단어 경계로만 매칭 (예: "LF"가 "SELF" 안에서 잡히지 않도록)
function matchLatin(text: string, word: string) {
  const esc = word.trim().replace(/[.*+?^${}()|[\]\\&]/g, (m) => `\\${m}`);
  return new RegExp(`(^|[^A-Za-z])${esc}([^A-Za-z]|$)`).test(text);
}
