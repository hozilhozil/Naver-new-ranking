// 패션 브랜드 사전 — 기사 제목에서 브랜드 언급을 찾습니다.
// names: 제목에서 찾을 이름(한글·영문). 영문은 단어 단위로만 찾습니다(대소문자 무시).
// exclude: 이 말이 들어가면 해당 브랜드로 보지 않음(동음이의어 오탐 방지)
// 브랜드를 추가·수정한 뒤에는 Actions에서 mode=reindex를 한 번 실행하면 과거 기간에도 반영됩니다.

export const BRAND_GROUPS = ["이랜드", "SPA", "스포츠·아웃도어", "명품", "국내 패션", "플랫폼"] as const;
export type BrandGroup = (typeof BRAND_GROUPS)[number];

type Brand = { name: string; group: BrandGroup; names: string[]; exclude?: string[] };

export const BRANDS: Brand[] = [
  // 이랜드
  { name: "이랜드", group: "이랜드", names: ["이랜드", "E-LAND", "ELAND"] },
  { name: "스파오", group: "이랜드", names: ["스파오", "SPAO"] },
  { name: "미쏘", group: "이랜드", names: ["미쏘", "MIXXO"] },
  { name: "로엠", group: "이랜드", names: ["로엠", "ROEM"] },
  { name: "후아유", group: "이랜드", names: ["후아유", "WHO.A.U"] },
  { name: "뉴발란스", group: "이랜드", names: ["뉴발란스", "New Balance"] },
  { name: "클라비스", group: "이랜드", names: ["클라비스", "CLAVIS"] },
  { name: "에블린", group: "이랜드", names: ["에블린", "EBLIN"] },
  { name: "로이드", group: "이랜드", names: ["로이드", "LLOYD"], exclude: ["안드로이드", "셀룰로이드", "스테로이드", "타블로이드", "폴라로이드"] },
  { name: "오찌", group: "이랜드", names: ["오찌"] },
  { name: "슈펜", group: "이랜드", names: ["슈펜", "SHOOPEN"] },

  // SPA
  { name: "유니클로", group: "SPA", names: ["유니클로", "UNIQLO"] },
  { name: "자라", group: "SPA", names: ["자라", "ZARA"], exclude: ["자라는", "자라나", "자라서", "자라고", "자라며", "자라도", "자라야", "자라지", "자라온", "자란", "자라니", "자라섬", "자라 몰", "자라 왔", "자라났", "계속 자라", "키 자라", "쑥쑥 자라", "잘 자라", "다 자라", "자라”", "자라\""] },
  { name: "H&M", group: "SPA", names: ["H&M", "에이치앤엠"] },
  { name: "탑텐", group: "SPA", names: ["탑텐", "TOPTEN"] },
  { name: "에잇세컨즈", group: "SPA", names: ["에잇세컨즈", "8SECONDS"] },
  { name: "망고", group: "SPA", names: ["MANGO"] },
  { name: "GU", group: "SPA", names: ["GU", "지유"], exclude: ["지유는", "지유가"] },

  // 스포츠·아웃도어
  { name: "나이키", group: "스포츠·아웃도어", names: ["나이키", "NIKE"] },
  { name: "아디다스", group: "스포츠·아웃도어", names: ["아디다스", "ADIDAS"] },
  { name: "푸마", group: "스포츠·아웃도어", names: ["푸마", "PUMA"] },
  { name: "아식스", group: "스포츠·아웃도어", names: ["아식스", "ASICS"] },
  { name: "호카", group: "스포츠·아웃도어", names: ["호카", "HOKA"] },
  { name: "온러닝", group: "스포츠·아웃도어", names: ["온러닝", "ON RUNNING"] },
  { name: "살로몬", group: "스포츠·아웃도어", names: ["살로몬", "SALOMON"] },
  { name: "노스페이스", group: "스포츠·아웃도어", names: ["노스페이스", "NORTH FACE"] },
  { name: "디스커버리", group: "스포츠·아웃도어", names: ["디스커버리 익스페디션", "디스커버리"], exclude: ["디스커버리 채널", "디스커버리채널", "SK디스커버리", "디스커버리 계열", "디스커버리호"] },
  { name: "코오롱스포츠", group: "스포츠·아웃도어", names: ["코오롱스포츠"] },
  { name: "블랙야크", group: "스포츠·아웃도어", names: ["블랙야크"] },
  { name: "네파", group: "스포츠·아웃도어", names: ["네파", "NEPA"] },
  { name: "K2", group: "스포츠·아웃도어", names: ["K2"], exclude: ["K2 전차", "K2전차", "K2 흑표", "현대로템", "폴란드", "K2 소총", "K2 장갑"] },
  { name: "아크테릭스", group: "스포츠·아웃도어", names: ["아크테릭스", "ARC'TERYX"] },
  { name: "파타고니아", group: "스포츠·아웃도어", names: ["파타고니아", "PATAGONIA"], exclude: ["남미", "칠레", "아르헨티나", "파타고니아 지역", "토레스 델 파이네"] },
  { name: "데상트", group: "스포츠·아웃도어", names: ["데상트", "DESCENTE"] },
  { name: "휠라", group: "스포츠·아웃도어", names: ["휠라", "FILA"] },
  { name: "언더아머", group: "스포츠·아웃도어", names: ["언더아머"] },
  { name: "룰루레몬", group: "스포츠·아웃도어", names: ["룰루레몬", "LULULEMON"] },
  { name: "젝시믹스", group: "스포츠·아웃도어", names: ["젝시믹스", "XEXYMIX"] },
  { name: "안다르", group: "스포츠·아웃도어", names: ["안다르", "ANDAR"] },

  // 명품
  { name: "샤넬", group: "명품", names: ["샤넬", "CHANEL"] },
  { name: "루이비통", group: "명품", names: ["루이비통", "루이 비통", "LOUIS VUITTON"] },
  { name: "에르메스", group: "명품", names: ["에르메스", "HERMES"] },
  { name: "디올", group: "명품", names: ["디올", "DIOR"] },
  { name: "구찌", group: "명품", names: ["구찌", "GUCCI"] },
  { name: "프라다", group: "명품", names: ["프라다", "PRADA"] },
  { name: "버버리", group: "명품", names: ["버버리", "BURBERRY"] },
  { name: "몽클레르", group: "명품", names: ["몽클레르", "몽클레어", "MONCLER"] },
  { name: "셀린느", group: "명품", names: ["셀린느", "셀린", "CELINE"], exclude: ["셀린 디온"] },
  { name: "발렌시아가", group: "명품", names: ["발렌시아가", "BALENCIAGA"] },
  { name: "생로랑", group: "명품", names: ["생로랑", "입생로랑", "SAINT LAURENT"] },
  { name: "보테가베네타", group: "명품", names: ["보테가베네타", "보테가 베네타", "BOTTEGA"] },
  { name: "로에베", group: "명품", names: ["로에베", "LOEWE"] },
  { name: "미우미우", group: "명품", names: ["미우미우", "MIU MIU"] },
  { name: "펜디", group: "명품", names: ["펜디", "FENDI"] },
  { name: "까르띠에", group: "명품", names: ["까르띠에", "CARTIER"] },
  { name: "티파니", group: "명품", names: ["티파니앤코", "티파니", "TIFFANY"], exclude: ["소녀시대", "티파니 영", "티파니영", "콘서트", "솔로", "앨범"] },
  { name: "롤렉스", group: "명품", names: ["롤렉스", "ROLEX"] },
  { name: "불가리", group: "명품", names: ["불가리", "BVLGARI"], exclude: ["불가리아"] },

  // 국내 패션
  { name: "삼성물산 패션", group: "국내 패션", names: ["삼성물산 패션", "삼성물산패션"] },
  { name: "빈폴", group: "국내 패션", names: ["빈폴", "BEANPOLE"] },
  { name: "한섬", group: "국내 패션", names: ["한섬", "HANDSOME"] },
  { name: "LF", group: "국내 패션", names: ["LF"] },
  { name: "헤지스", group: "국내 패션", names: ["헤지스", "HAZZYS"] },
  { name: "신세계인터내셔날", group: "국내 패션", names: ["신세계인터내셔날", "신세계인터", "SI빌리지"] },
  { name: "F&F", group: "국내 패션", names: ["F&F", "에프앤에프"] },
  { name: "코오롱FnC", group: "국내 패션", names: ["코오롱FnC", "코오롱인더스트리 FnC"] },
  { name: "마뗑킴", group: "국내 패션", names: ["마뗑킴", "MATIN KIM"] },
  { name: "마르디 메크르디", group: "국내 패션", names: ["마르디 메크르디", "마르디메크르디"] },
  { name: "젠틀몬스터", group: "국내 패션", names: ["젠틀몬스터", "GENTLE MONSTER"] },
  { name: "아더에러", group: "국내 패션", names: ["아더에러", "ADER ERROR"] },
  { name: "이미스", group: "국내 패션", names: ["이미스", "EMIS"] },

  // 플랫폼
  { name: "무신사", group: "플랫폼", names: ["무신사", "MUSINSA"] },
  { name: "에이블리", group: "플랫폼", names: ["에이블리", "ABLY"] },
  { name: "지그재그", group: "플랫폼", names: ["지그재그"], exclude: ["지그재그로", "지그재그 행보"] },
  { name: "W컨셉", group: "플랫폼", names: ["W컨셉", "더블유컨셉"] },
  { name: "29CM", group: "플랫폼", names: ["29CM", "이십구센티미터"] },
  { name: "KREAM", group: "플랫폼", names: ["KREAM"] },
  { name: "SSF샵", group: "플랫폼", names: ["SSF샵", "SSF SHOP"] },
];

export const BRAND_GROUP_OF: Record<string, BrandGroup> = Object.fromEntries(BRANDS.map((b) => [b.name, b.group]));

const isLatin = (s: string) => /^[A-Za-z0-9&.'\- ]+$/.test(s);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// 브랜드별 매칭 정규식을 미리 만들어 둠
const MATCHERS = BRANDS.map((b) => {
  const latin = b.names.filter(isLatin);
  const korean = b.names.filter((n) => !isLatin(n));
  const latinRe = latin.length ? new RegExp(`(^|[^A-Za-z0-9])(${latin.map(esc).join("|")})(?![A-Za-z0-9])`, "i") : null;
  // 한글 이름은 앞 글자가 한글이 아닐 때만 인정 ('여자라'의 '자라', '클로이드'의 '로이드' 방지)
  const koreanRe = korean.length ? new RegExp(`(^|[^가-힣])(${korean.map(esc).join("|")})`) : null;
  return { brand: b, latinRe, koreanRe, exclude: b.exclude ?? [] };
});

/** 제목에 언급된 브랜드 이름 목록 */
export function brandsIn(title: string): string[] {
  const out: string[] = [];
  for (const m of MATCHERS) {
    if (m.exclude.some((ex) => title.includes(ex))) continue; // 동음이의어 맥락이면 제외
    if ((m.latinRe && m.latinRe.test(title)) || (m.koreanRe && m.koreanRe.test(title))) out.push(m.brand.name);
  }
  // '뉴발란스'와 '디스커버리 익스페디션'처럼 겹치는 경우를 정리할 필요가 생기면 여기서 처리
  return out;
}

export const mentionsBrand = (title: string, brand: string) => brandsIn(title).includes(brand);
export const mentionsAnyBrand = (title: string) => brandsIn(title).length > 0;
