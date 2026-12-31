// 기사 제목에서 많이 나온 키워드를 세는 간단한 한국어 키워드 추출기.
// 형태소 분석기 없이 띄어쓰기 단위로 자르고, 끝에 붙은 조사를 떼고, 의미 없는 단어를 뺍니다.
// 빼고 싶은 단어가 보이면 STOPWORDS에 추가하면 됩니다.

import { canonical, isClicheWord } from "./textClean";
import { BRAND_GROUP_OF } from "./brands";

const STOPWORDS = new Set([
  // 기사 말머리·형식어
  "단독", "속보", "종합", "포토", "영상", "사진", "인터뷰", "기자", "뉴스", "오늘", "내일", "어제", "올해", "지난해",
  "내년", "이번", "최근", "현재", "관련", "위해", "통해", "대해", "대한", "따라", "이후", "이전", "가운데", "결국",
  "이유", "때문", "모두", "모든", "가장", "다시", "또", "더", "한", "중", "등", "및", "것", "수", "곳", "개", "명",
  "만에", "만원", "억원", "조원", "있다", "없다", "했다", "한다", "된다", "됐다", "이다", "아니다", "하는", "있는",
  "없는", "되는", "하고", "해도", "하며", "에도", "까지", "부터", "이제", "바로", "직접", "결정", "발표", "공개",
  "논란", "충격", "화제", "이게", "무슨", "어떻게", "왜", "누가", "진짜", "사실", "첫", "새", "제", "그", "이",
  "저", "뭐", "날", "일", "년", "월", "입고", "입은", "입는", "입어", "신고", "신은", "들고", "쓰고", "차고", "걸친",
  "난리", "이것", "이곳", "여기", "정체", "뭐길래", "이유", "요즘", "알고보니", "알고", "보니", "하나", "다들",
]);

// 길이 순으로 정렬해 긴 조사부터 떼어냄
const PARTICLES = [
  "이지만", "인데도", "인데", "이라", "인가", "일까", "으로부터", "에게서", "한테서", "이라며", "이라고", "에서는", "에서도", "으로는", "으로도", "이라는",
  "에서", "에게", "한테", "으로", "까지", "부터", "처럼", "보다", "마저", "조차", "이나", "라며", "라고", "라는",
  "이며", "이고", "이란", "했다", "한다", "된다", "됐다", "하는", "했던",
  "은", "는", "이", "가", "을", "를", "의", "에", "로", "와", "과", "도", "만", "랑",
].sort((a, b) => b.length - a.length);

export function normalize(token: string): string | null {
  let t = token.trim();
  if (!t) return null;
  // 영문·숫자만인 경우
  if (/^[A-Za-z0-9&+.\-]+$/.test(t)) {
    if (/^\d+([.,]\d+)?$/.test(t) || t.length < 2) return null;
    return t.toUpperCase();
  }
  // 브랜드 이름은 끝 글자를 조사로 잘못 떼지 않음 (유니클로→유니클, 까르띠에→까르띠 방지)
  const brandHead = Object.keys(BRAND_GROUP_OF).find((b) => t === b || (t.startsWith(b) && PARTICLES.includes(t.slice(b.length))));
  if (brandHead) return brandHead;
  for (const p of PARTICLES) {
    if (t.length - p.length >= 2 && t.endsWith(p)) {
      t = t.slice(0, -p.length);
      break;
    }
  }
  if (t.length < 2) return null;
  // 서술어·관형어(통과시켰다, 발표한, 화제된 등)는 키워드에서 제외
  if (t.length >= 3 && /(했다|한다|된다|됐다|였다|켰다|졌다|겠다|었다|았다|는다|습니다|니다|는데|섭다|럽다|롭다|하다|할까|을까|나요|군요|네요|어요|아요|하는|되는|했던|하던|시킨|시켜|된|한)$/.test(t)) return null;
  if (/^\d/.test(t) && /[원명개건일년월%배위]$/.test(t)) return null; // 숫자+단위(10억원, 3일 등)
  if (STOPWORDS.has(t) || isClicheWord(t)) return null;
  return canonical(t);
}

export function tokenize(title: string): string[] {
  const cleaned = title
    .replace(/\[[^\]]*\]|【[^】]*】|<[^>]*>/g, " ") // [단독] 같은 말머리 제거
    .replace(/[‘’“”"'`·…,.?!:;()~/|=+*#@^]/g, " ")
    .replace(/[…]+/g, " ");
  const out = new Set<string>(); // 한 제목에서 같은 단어는 1번만 셈
  for (const raw of cleaned.split(/\s+/)) {
    const t = normalize(raw);
    if (t) out.add(t);
  }
  return [...out];
}

/** 제목 목록에서 상위 키워드 [단어, 등장한 기사 수] */
export function topKeywords(titles: string[], limit = 30): [string, number][] {
  const count = new Map<string, number>();
  for (const title of titles) for (const t of tokenize(title)) count.set(t, (count.get(t) ?? 0) + 1);
  return [...count.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko"))
    .slice(0, limit);
}
