// 글로벌 패션 이슈 사전 — 해외(영어) 기사 제목에서 찾을 대상과, 국내 보도량을 확인할 한국어 검색어.
// en: 영어 제목에서 찾을 이름(단어 단위, 대소문자 무시) / ko: 국내 기사 검색어(첫 번째가 화면 표시 이름)
// notEn: 이 말이 함께 있으면 다른 뜻으로 보고 제외 (예: Supreme Court)
// 새 브랜드·디자이너·행사를 추가하면 다음 수집부터 반영됩니다.

export const GLOBAL_CATS = ["트렌드·소비", "명품", "SPA·리테일", "스포츠·아웃도어", "플랫폼·커머스", "그룹·M&A", "디자이너·인물", "행사", "정책·이슈"] as const;
export type GlobalCat = (typeof GLOBAL_CATS)[number];

export type GlobalEntity = { id: string; ko: string[]; en: string[]; cat: GlobalCat; notEn?: string[]; desc?: string };

/** 트렌드·소비 키워드: 브랜드가 아니라 '현상'이라 기획 소재로 바로 쓰기 좋은 것들 */
export const TREND_CAT: GlobalCat = "트렌드·소비";

const E = (cat: GlobalCat, ko: string | string[], en: string | string[], notEn?: string[]): GlobalEntity => {
  const koArr = Array.isArray(ko) ? ko : [ko];
  const enArr = Array.isArray(en) ? en : [en];
  const id = enArr[0].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return { id, ko: koArr, en: enArr, cat, notEn };
};

export const GLOBAL_ENTITIES: GlobalEntity[] = [
  // 명품
  E("명품", "샤넬", "Chanel"),
  E("명품", ["루이비통", "루이 비통"], ["Louis Vuitton", "LV"]),
  E("명품", "에르메스", ["Hermès", "Hermes", "Birkin"]),
  E("명품", "디올", "Dior"),
  E("명품", "구찌", "Gucci", ["Gucci Westman"]),
  E("명품", "프라다", "Prada"),
  E("명품", "미우미우", "Miu Miu"),
  E("명품", "버버리", "Burberry"),
  E("명품", "생로랑", ["Saint Laurent", "YSL"]),
  E("명품", "발렌시아가", "Balenciaga"),
  E("명품", "보테가베네타", ["Bottega Veneta", "Bottega"]),
  E("명품", "셀린느", "Celine"),
  E("명품", "로에베", "Loewe"),
  E("명품", "펜디", "Fendi"),
  E("명품", "발렌티노", "Valentino"),
  E("명품", "베르사체", "Versace"),
  E("명품", "지방시", "Givenchy"),
  E("명품", "끌로에", ["Chloé", "Chloe"]),
  E("명품", "몽클레르", "Moncler"),
  E("명품", "로로피아나", "Loro Piana"),
  E("명품", "브루넬로 쿠치넬리", "Brunello Cucinelli"),
  E("명품", "더로우", "The Row"),
  E("명품", "자크뮈스", "Jacquemus"),
  E("명품", "알라이아", "Alaïa"),
  E("명품", "토리버치", "Tory Burch"),
  E("명품", "랄프로렌", "Ralph Lauren"),
  E("명품", "까르띠에", "Cartier"),
  E("명품", "티파니", ["Tiffany & Co", "Tiffany"]),
  E("명품", "롤렉스", "Rolex"),
  E("명품", "불가리", "Bulgari", ["Bulgaria"]),
  E("명품", "리모와", "Rimowa"),
  E("명품", "골든구스", "Golden Goose"),
  // SPA·리테일
  E("SPA·리테일", "자라", "Zara"),
  E("SPA·리테일", "유니클로", "Uniqlo"),
  E("SPA·리테일", ["H&M", "에이치앤엠"], ["H&M"]),
  E("SPA·리테일", "망고", "Mango"),
  E("SPA·리테일", "프라이마크", "Primark"),
  E("SPA·리테일", "마시모두띠", "Massimo Dutti"),
  E("SPA·리테일", "리바이스", ["Levi's", "Levi Strauss"]),
  E("SPA·리테일", "캘빈클라인", "Calvin Klein"),
  E("SPA·리테일", "타미힐피거", "Tommy Hilfiger"),
  E("SPA·리테일", "아베크롬비", ["Abercrombie", "Abercrombie & Fitch"]),
  E("SPA·리테일", "아메리칸이글", "American Eagle"),
  E("SPA·리테일", "스킴스", "Skims"),
  E("SPA·리테일", "빅토리아 시크릿", "Victoria's Secret"),
  E("SPA·리테일", "노드스트롬", "Nordstrom"),
  E("SPA·리테일", "삭스", ["Saks", "Saks Global", "Neiman Marcus"]),
  E("SPA·리테일", "메이시스", "Macy's"),
  E("SPA·리테일", "갭", "Gap Inc"),
  E("SPA·리테일", "슈프림", "Supreme", ["Supreme Court", "supreme leader"]),
  E("SPA·리테일", "스투시", ["Stüssy", "Stussy"]),
  // 스포츠·아웃도어
  E("스포츠·아웃도어", "나이키", "Nike", ["Nike Cycling", "Nike Cycling Team"]),
  E("스포츠·아웃도어", "아디다스", "Adidas"),
  E("스포츠·아웃도어", "푸마", "Puma"),
  E("스포츠·아웃도어", "뉴발란스", "New Balance"),
  E("스포츠·아웃도어", "아식스", "Asics"),
  E("스포츠·아웃도어", "호카", "Hoka"),
  E("스포츠·아웃도어", "온러닝", ["On Running", "On Holding"]),
  E("스포츠·아웃도어", "룰루레몬", "Lululemon"),
  E("스포츠·아웃도어", "알로", "Alo Yoga"),
  E("스포츠·아웃도어", "뷰오리", "Vuori"),
  E("스포츠·아웃도어", "살로몬", "Salomon"),
  E("스포츠·아웃도어", "아크테릭스", ["Arc'teryx", "Arcteryx"]),
  E("스포츠·아웃도어", "파타고니아", "Patagonia", ["Patagonia region", "Chile", "Argentina"]),
  E("스포츠·아웃도어", "노스페이스", "The North Face"),
  E("스포츠·아웃도어", "캐나다구스", "Canada Goose"),
  E("스포츠·아웃도어", "언더아머", "Under Armour"),
  E("스포츠·아웃도어", "리복", "Reebok"),
  E("스포츠·아웃도어", "컨버스", "Converse"),
  E("스포츠·아웃도어", "크록스", "Crocs"),
  E("스포츠·아웃도어", "버켄스탁", "Birkenstock"),
  E("스포츠·아웃도어", "어그", "UGG"),
  E("스포츠·아웃도어", "닥터마틴", "Dr. Martens"),
  E("스포츠·아웃도어", "데커스", "Deckers"),
  // 플랫폼·커머스
  E("플랫폼·커머스", "쉬인", "Shein"),
  E("플랫폼·커머스", "테무", "Temu"),
  E("플랫폼·커머스", "틱톡샵", "TikTok Shop"),
  E("플랫폼·커머스", "파페치", "Farfetch"),
  E("플랫폼·커머스", "마이테레사", "Mytheresa"),
  E("플랫폼·커머스", "네타포르테", ["Net-a-Porter", "YNAP"]),
  E("플랫폼·커머스", "센스", "SSENSE"),
  E("플랫폼·커머스", "잘란도", "Zalando"),
  E("플랫폼·커머스", "스탁엑스", "StockX"),
  E("플랫폼·커머스", "더리얼리얼", "The RealReal"),
  E("플랫폼·커머스", "빈티드", "Vinted"),
  E("플랫폼·커머스", "디팝", "Depop"),
  E("플랫폼·커머스", "무신사", "Musinsa"),
  // 그룹·M&A
  E("그룹·M&A", ["LVMH", "루이비통모에헤네시"], "LVMH"),
  E("그룹·M&A", "케링", "Kering"),
  E("그룹·M&A", "리치몬트", "Richemont"),
  E("그룹·M&A", "인디텍스", "Inditex"),
  E("그룹·M&A", "패스트리테일링", "Fast Retailing"),
  E("그룹·M&A", "태피스트리", "Tapestry", ["tapestry of"]),
  E("그룹·M&A", "카프리홀딩스", "Capri Holdings"),
  E("그룹·M&A", "에실로룩소티카", "EssilorLuxottica"),
  E("그룹·M&A", "VF코퍼레이션", ["VF Corp", "VF Corporation"]),
  E("그룹·M&A", "PVH", "PVH"),
  // 디자이너·인물
  E("디자이너·인물", "베르나르 아르노", ["Bernard Arnault", "Arnault"]),
  E("디자이너·인물", "퍼렐", ["Pharrell", "Pharrell Williams"]),
  E("디자이너·인물", "뎀나", "Demna"),
  E("디자이너·인물", "조나단 앤더슨", ["Jonathan Anderson", "JW Anderson"]),
  E("디자이너·인물", "마티유 블라지", "Matthieu Blazy"),
  E("디자이너·인물", "알레산드로 미켈레", "Alessandro Michele"),
  E("디자이너·인물", "에디 슬리먼", "Hedi Slimane"),
  E("디자이너·인물", "사라 버튼", "Sarah Burton"),
  E("디자이너·인물", "하이더 아커만", "Haider Ackermann"),
  E("디자이너·인물", "피엘파올로 피촐리", "Pierpaolo Piccioli"),
  E("디자이너·인물", "마리아 그라치아 키우리", "Maria Grazia Chiuri"),
  E("디자이너·인물", "글렌 마텐스", "Glenn Martens"),
  E("디자이너·인물", "미셸 라이더", "Michael Rider"),
  E("디자이너·인물", "릭 오웬스", "Rick Owens"),
  E("디자이너·인물", "안나 윈투어", "Anna Wintour"),
  E("디자이너·인물", "킴 카다시안", "Kim Kardashian"),
  // 행사
  E("행사", ["멧갈라", "멧 갈라"], "Met Gala"),
  E("행사", ["파리 패션위크", "파리패션위크"], ["Paris Fashion Week", "PFW"]),
  E("행사", ["밀라노 패션위크", "밀란 패션위크"], ["Milan Fashion Week", "MFW"]),
  E("행사", ["런던 패션위크", "런던패션위크"], "London Fashion Week"),
  E("행사", ["뉴욕 패션위크", "뉴욕패션위크"], ["New York Fashion Week", "NYFW"]),
  E("행사", "코펜하겐 패션위크", "Copenhagen Fashion Week"),
  E("행사", "피티 워모", "Pitti Uomo"),
  E("행사", "빅토리아 시크릿 패션쇼", "Victoria's Secret Fashion Show"),
  E("행사", "CFDA", "CFDA"),
  E("행사", "LVMH 프라이즈", "LVMH Prize"),
  // 정책·이슈
  E("정책·이슈", ["패션 관세", "의류 관세"], ["tariff", "tariffs"]),
  E("정책·이슈", ["소액면세", "소액 면세"], "de minimis"),
  E("정책·이슈", ["명품 가품", "짝퉁"], ["counterfeit", "counterfeits", "fake luxury"]),
  E("정책·이슈", ["리셀", "중고 명품"], ["resale", "secondhand", "second-hand", "thrift"]),
  E("정책·이슈", ["그린워싱", "패션 탄소"], ["greenwashing", "sustainability", "sustainable fashion"]),
  E("정책·이슈", ["패션 감원", "구조조정"], ["layoffs", "job cuts"]),
  E("정책·이슈", ["패션 파산", "법정관리"], ["bankruptcy", "Chapter 11"]),
  E("정책·이슈", ["명품 가격 인상"], ["price hike", "price increase", "raises prices"]),
  E("정책·이슈", ["패션 AI", "AI 패션"], ["AI-generated", "AI model", "AI models"]),
  ...TRENDS(),
];

/* ---------------- 트렌드·소비 사전 ----------------
   en: 영어 기사 제목에서 찾을 표현 / ko: 국내 보도량을 셀 한국어 검색어 (국내에서 실제로 부르는 말 위주)
   desc: 화면에 보이는 한 줄 설명. 새 표현은 여기에 한 줄 추가하면 다음 수집부터 잡힙니다. */
function TRENDS(): GlobalEntity[] {
  const T = (ko: string[], en: string[], desc: string, notEn?: string[]) => ({ ...E(TREND_CAT, ko, en, notEn), id: `trend-${E(TREND_CAT, ko, en).id}`, desc });
  return [
    // 소비 방식
    T(["듀프", "스테이터스 듀프", "저렴이", "대체템"], ["status dupe", "status dupes", "dupe", "dupes", "dupe culture"], "명품·인기템과 닮은 저가 대체품을 당당하게 사고 자랑하는 소비"),
    T(["코스트 퍼 웨어", "착용당 비용"], ["cost per wear", "cost-per-wear"], "옷값을 입는 횟수로 나눠 따지는 소비 — 비싸도 오래 입으면 이득"),
    T(["콰이어트 럭셔리", "조용한 럭셔리", "콰이엇 럭셔리"], ["quiet luxury", "stealth wealth"], "로고 없이 소재·핏으로 고급스러움을 드러내는 스타일"),
    T(["올드머니"], ["old money aesthetic", "old money style", "old-money", "old money"], "대대로 부유한 집안 같은 단정·클래식 스타일"),
    T(["노바이", "언더컨섬션", "무지출 챌린지"], ["no-buy", "no buy year", "no-buy challenge", "underconsumption", "underconsumption core"], "덜 사고 가진 것을 오래 쓰는 소비 절제 흐름"),
    T(["디인플루언싱"], ["deinfluencing", "de-influencing", "deinfluencer"], "'이건 사지 마세요' 식으로 과소비를 말리는 콘텐츠"),
    T(["리세션 코어", "립스틱 효과", "불황형 소비"], ["recession core", "recessioncore", "recession indicator", "recession pop", "lipstick effect", "lipstick index"], "불황기에 나타나는 소비·스타일 신호"),
    T(["트레이딩 다운", "소비 하향"], ["trading down", "trade down", "trade-down"], "더 싼 브랜드·채널로 옮겨 가는 소비"),
    T(["캡슐 옷장", "캡슐 워드로브"], ["capsule wardrobe", "capsule closet"], "적은 수의 기본 아이템으로 돌려 입는 옷장"),
    T(["라우드 버짓팅"], ["loud budgeting"], "절약 중이라고 당당히 말하는 소비 태도"),
    T(["명품 피로", "명품 소비 둔화"], ["luxury fatigue", "luxury slowdown", "luxury shame", "luxury slump"], "명품 가격 인상에 대한 피로와 소비 둔화"),
    T(["빈티지 소비", "중고 패션"], ["thrifting", "thrift haul", "vintage shopping"], "빈티지·중고 옷을 골라 사는 소비"),
    // 스타일
    T(["고프코어", "고프 코어"], ["gorpcore"], "등산·아웃도어 옷을 일상복으로 입는 스타일"),
    T(["발레코어", "발레리나 슈즈", "발레 플랫"], ["balletcore", "ballet flats", "ballet flat", "ballerina flats", "ballerina shoes", "sneakerina", "sneakerinas"], "발레복·발레 플랫을 응용한 스타일"),
    T(["블록코어"], ["blokecore"], "축구 유니폼을 일상복에 섞는 스타일"),
    T(["놈코어", "대드코어"], ["normcore", "dadcore", "dad-core", "dad shoes"], "평범한 아빠 옷 같은 꾸미지 않은 스타일"),
    T(["테니스코어", "프레피 룩"], ["tenniscore", "tennis core", "preppy style", "preppy aesthetic"], "테니스복·명문 학교풍의 단정한 스타일"),
    T(["보헤미안 룩", "보호 시크"], ["boho chic", "boho", "bohemian style"], "자유로운 레이스·프린지·플로럴 스타일"),
    T(["오피스 사이렌", "코프코어"], ["office siren", "corpcore", "corporate core"], "90년대 오피스룩을 섹시하게 비튼 스타일"),
    T(["몹 와이프"], ["mob wife", "mob wife aesthetic"], "퍼·레오파드·골드로 화려하게 꾸민 스타일"),
    T(["코케트", "리본 트렌드"], ["coquette", "bow trend", "bow-core", "bowcore"], "리본·레이스로 소녀스럽게 꾸미는 스타일"),
    T(["클린걸"], ["clean girl", "clean-girl"], "꾸민 듯 안 꾸민 단정한 스타일"),
    T(["Y2K 패션"], ["Y2K fashion", "Y2K style", "Y2K trend"], "2000년대 초반풍 스타일"),
    T(["애슬레저", "애슬레져"], ["athleisure"], "운동복을 일상복처럼 입는 스타일"),
    T(["러닝 크루", "런클럽"], ["run club", "running club", "run clubs", "running clubs", "runcore"], "러닝 모임·러닝웨어가 패션·사교 문화가 되는 흐름"),
    T(["배럴 진", "배기 진", "와이드 데님"], ["barrel jeans", "barrel-leg jeans", "horseshoe jeans", "baggy jeans", "wide-leg jeans"], "통 넓은·곡선 실루엣 데님"),
    T(["슬림 스니커즈", "로우 프로파일 스니커즈"], ["slim sneakers", "skinny sneakers", "low-profile sneakers", "terrace sneakers"], "얇고 납작한 스니커즈 유행"),
    T(["메리제인"], ["mary janes", "mary jane shoes", "mary-janes"], "끈 달린 둥근 코 구두"),
    T(["젤리슈즈", "젤리 슈즈"], ["jelly shoes", "jelly sandals"], "말랑한 PVC 소재 신발"),
    T(["스웨이드 트렌드"], ["suede trend", "suede season", "suede jacket"], "스웨이드 소재 재유행"),
    T(["버터옐로", "버터 옐로", "버터옐로우", "올해의 컬러"], ["butter yellow", "color of the year", "colour of the year", "mocha mousse"], "시즌을 대표하는 유행 컬러"),
    T(["레오파드 패턴", "호피"], ["leopard print", "animal print trend"], "레오파드·애니멀 프린트 유행"),
    T(["스트리트 스타일"], ["street style"], "패션위크·도시 거리 착장이 화제가 되는 흐름"),
    T(["틱톡 패션", "바이럴 패션"], ["TikTok trend", "TikTok-viral", "viral on TikTok", "TikTok viral"], "틱톡에서 퍼진 패션 아이템·스타일"),
  ];
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const MATCHERS = GLOBAL_ENTITIES.map((e) => ({
  e,
  re: new RegExp(`(^|[^A-Za-z0-9])(${e.en.map(esc).join("|")})(?![A-Za-z0-9])`, "i"),
  not: e.notEn?.map((n) => n.toLowerCase()) ?? [],
}));

/** 영어 제목에 등장한 사전 항목 */
export function entitiesIn(title: string): GlobalEntity[] {
  const lower = title.toLowerCase();
  return MATCHERS.filter((m) => m.re.test(title) && !m.not.some((n) => lower.includes(n))).map((m) => m.e);
}

export const ENTITY_BY_ID = new Map(GLOBAL_ENTITIES.map((e) => [e.id, e]));
