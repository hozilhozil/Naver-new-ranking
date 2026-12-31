// 이랜드월드 패션 브랜드 사전 — 월별 마스터플랜에서 '어떤 키워드·이슈를 어떤 브랜드로 풀지' 연결하는 기준.
// desc: 본문 첫 소개 문구 (노션 가이드: "이랜드월드가 전개하는 SPA 브랜드 스파오"처럼 운영 주체와 브랜드 성격을 연결)
// keywords: 이 브랜드로 연결할 시즌·트렌드 키워드
// rivals: 이 브랜드와 비교되는 경쟁 브랜드 (국내 brands.ts 이름 + 글로벌 이슈 사전 id)
// 브랜드·키워드를 추가하거나 고치면 '추천안 다시 채우기'부터 반영됩니다.

export type ElandBrand = { name: string; desc: string; keywords: string[]; rivals: string[] };

export const ELAND_BRANDS: ElandBrand[] = [
  {
    name: "스파오",
    desc: "SPA 브랜드",
    keywords: ["패딩", "경량패딩", "숏패딩", "플리스", "후리스", "발열내의", "히트텍", "내복", "니트", "캐시미어", "맨투맨", "후드", "청바지", "데님", "파자마", "잠옷", "콜라보", "SPA", "가성비", "셋업", "반바지"],
    rivals: ["유니클로", "탑텐", "자라", "H&M", "GU", "에잇세컨즈", "무신사", "uniqlo", "zara", "h-m", "shein", "temu", "gap-inc", "primark"],
  },
  {
    name: "스파오키즈",
    desc: "SPA 브랜드 스파오의 키즈 라인",
    keywords: ["키즈", "아동복", "래쉬가드", "새학기", "신학기", "어린이날", "교복"],
    rivals: [],
  },
  {
    name: "미쏘",
    desc: "여성 SPA 브랜드",
    keywords: ["트렌치코트", "코트", "롱코트", "원피스", "블라우스", "머플러", "목도리", "부츠", "레더", "가죽재킷", "주얼리", "가방", "명품백", "하객룩", "출근룩", "올드머니", "발레코어", "듀프"],
    rivals: ["자라", "에잇세컨즈", "망고", "zara", "mango", "massimo-dutti"],
  },
  {
    name: "로엠",
    desc: "여성복 브랜드",
    keywords: ["원피스", "블라우스", "니트", "카디건", "스커트", "트렌치코트", "하객룩", "출근룩"],
    rivals: ["한섬", "신세계인터내셔날"],
  },
  {
    name: "클라비스",
    desc: "여성복 브랜드",
    keywords: ["코트", "아우터", "원피스", "셋업"],
    rivals: [],
  },
  {
    name: "후아유",
    desc: "아메리칸 캐주얼 브랜드",
    keywords: ["바시티", "후드", "맨투맨", "스웨트", "프레피", "아메리칸", "데님", "푸퍼"],
    rivals: ["ralph-lauren", "levi-s", "tommy-hilfiger", "abercrombie", "american-eagle", "빈폴"],
  },
  {
    name: "뉴발란스",
    desc: "글로벌 스포츠 브랜드",
    keywords: ["운동화", "러닝화", "스니커즈", "러닝", "트레일", "마라톤", "바람막이", "윈터", "다운", "구스다운"],
    rivals: ["나이키", "아디다스", "호카", "온러닝", "아식스", "살로몬", "푸마", "nike", "adidas", "hoka", "on-running", "asics", "salomon", "puma", "new-balance"],
  },
  {
    name: "뉴발란스키즈",
    desc: "글로벌 스포츠 브랜드 뉴발란스의 키즈 라인",
    keywords: ["걸음마", "키즈 운동화", "아동 운동화"],
    rivals: [],
  },
  {
    name: "에블린",
    desc: "란제리 브랜드",
    keywords: ["속옷", "란제리", "심리스", "브라", "언더웨어"],
    rivals: ["victoria-s-secret", "skims"],
  },
  {
    name: "로이드",
    desc: "주얼리·시계 브랜드",
    keywords: ["시계", "손목시계", "명품 시계", "주얼리", "반지", "웨딩", "웨딩밴드", "목걸이"],
    rivals: ["까르띠에", "티파니", "롤렉스", "불가리", "cartier", "tiffany-co", "rolex", "bulgari"],
  },
  {
    name: "오찌",
    desc: "슈즈 브랜드",
    keywords: ["메리제인", "플랫폼", "샌들", "플립플랍", "슈즈", "로퍼"],
    rivals: ["crocs", "birkenstock", "ugg"],
  },
];

/** 회사 단위 메시지(관세·M&A·AX 등)는 브랜드 대신 이랜드월드로 */
export const CORPORATE = { name: "이랜드월드", desc: "패션 기업", keywords: [], rivals: [] } as ElandBrand;

export const ALL_PLAN_BRANDS = [CORPORATE, ...ELAND_BRANDS];
/** 영문·띄어쓰기 표기 → 사전 표기 (스파오 vs SPAO 흔들림 방지) */
const BRAND_ALIAS: Record<string, string> = {
  SPAO: "스파오", "SPAO KIDS": "스파오키즈", SPAOKIDS: "스파오키즈", "스파오 키즈": "스파오키즈",
  MIXXO: "미쏘", ROEM: "로엠", "WHO.A.U": "후아유", WHOAU: "후아유", "WHO A U": "후아유",
  "NEW BALANCE": "뉴발란스", NB: "뉴발란스", "NEW BALANCE KIDS": "뉴발란스키즈", "뉴발란스 키즈": "뉴발란스키즈",
  OTZ: "오찌", HOKA: "호카", LLOYD: "로이드", CLAVIS: "클라비스", "E-LAND": "이랜드월드", 이랜드: "이랜드월드", "ELAND WORLD": "이랜드월드",
};
export const brandByName = (name: string) => {
  const n = name.trim();
  const key = BRAND_ALIAS[n.toUpperCase()] ?? BRAND_ALIAS[n] ?? n;
  return ALL_PLAN_BRANDS.find((b) => b.name === key);
};

/** 키워드(또는 경쟁 브랜드)와 연결되는 이랜드 브랜드 */
export function brandsForKeyword(keyword: string): ElandBrand[] {
  const k = keyword.toLowerCase();
  return ELAND_BRANDS.filter(
    (b) => b.name === keyword || b.keywords.some((w) => w.toLowerCase() === k) || b.rivals.some((r) => r.toLowerCase() === k)
  );
}

/** 글로벌 이슈(사전 id·분류)와 연결되는 이랜드 브랜드 */
export function brandsForGlobal(entityId: string, cat: string): ElandBrand[] {
  const direct = ELAND_BRANDS.filter((b) => b.rivals.includes(entityId));
  if (direct.length) return direct;
  if (cat === "그룹·M&A" || cat === "정책·이슈") return [CORPORATE];
  if (cat === "SPA·리테일" || cat === "플랫폼·커머스") return ELAND_BRANDS.filter((b) => b.name === "스파오");
  if (cat === "스포츠·아웃도어") return ELAND_BRANDS.filter((b) => b.name === "뉴발란스");
  if (cat === "명품") return ELAND_BRANDS.filter((b) => b.name === "미쏘" || b.name === "로이드");
  if (cat === "디자이너·인물" || cat === "행사") return ELAND_BRANDS.filter((b) => b.name === "미쏘" || b.name === "로엠");
  return [];
}
