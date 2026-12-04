// 주제(카테고리) 필터 — 기사 제목 키워드로 판별합니다.
// 네이버 랭킹에는 '패션' 섹션 구분이 없어서, 제목에 아래 키워드가 들어간 기사를 해당 주제로 봅니다.
// 키워드를 추가·삭제한 뒤에는 GitHub Actions의 '랭킹 아카이브' 워크플로를 mode=reindex 로 한 번 실행하면
// 과거 기간 데이터에도 바뀐 키워드가 반영됩니다.

export type TopicId = "fashion";

type TopicDef = {
  id: TopicId;
  label: string;
  include: string[]; // 하나라도 포함되면 해당 주제
  exclude: string[]; // 포함되면 제외 (오탐 방지)
};

export const TOPICS: TopicDef[] = [
  {
    id: "fashion",
    label: "패션",
    include: [
      // 업계·유통
      "패션", "의류", "어패럴", "SPA", "편집숍", "아울렛", "무신사", "에이블리", "지그재그", "W컨셉", "29CM",
      "한섬", "삼성물산 패션", "신세계인터내셔날", "LF", "F&F", "코오롱FnC", "이랜드",
      // 브랜드
      "스파오", "미쏘", "로엠", "후아유", "뉴발란스", "유니클로", "자라", "탑텐", "H&M", "나이키", "아디다스",
      "푸마", "아식스", "호카", "노스페이스", "디스커버리", "젝시믹스", "안다르", "샤넬", "루이비통", "에르메스",
      "디올", "구찌", "프라다", "버버리", "몽클레르", "셀린느", "발렌시아가", "명품",
      // 품목
      "패딩", "다운재킷", "롱코트", "트렌치코트", "코트 ", "재킷", "자켓", "니트", "카디건", "청바지", "데님",
      "원피스", "레깅스", "속옷", "란제리", "운동화", "스니커즈", "신발", "구두", "부츠", "가방", "핸드백",
      "주얼리", "액세서리", "선글라스", "시계",
      // 스타일·화제
      "공항패션", "공항룩", "데일리룩", "하객룩", "출근룩", "착장", "OOTD", "패션위크", "런웨이", "컬렉션",
      "앰배서더", "화보", "스타일링", "코디",
    ],
    exclude: [
      "코트디부아르", "테니스 코트", "농구 코트", "배구 코트", "아이스링크", "자라니", "자라는", "자라나",
      "자라서", "자라고", "LFP", "LF쏘나타", "LH", "시계열", "시계탑", "역시계",
    ],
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
  const t = ` ${title} `;
  if (def.exclude.some((w) => t.includes(w))) return false;
  return def.include.some((w) => (/^[A-Za-z&0-9 ]+$/.test(w) ? matchLatin(t, w) : t.includes(w)));
}

// 영문 키워드는 단어 경계로만 매칭 (예: "LF"가 "SELF" 안에서 잡히지 않도록)
function matchLatin(text: string, word: string) {
  const esc = word.trim().replace(/[.*+?^${}()|[\]\\&]/g, (m) => `\\${m}`);
  return new RegExp(`(^|[^A-Za-z])${esc}([^A-Za-z]|$)`).test(text);
}
