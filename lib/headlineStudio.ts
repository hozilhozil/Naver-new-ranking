// 헤드라인 스튜디오 — 사회 트렌드(소재)와 브랜드를 '말이 되는 연결고리'로 엮어 기획기사 헤드라인 후보를 만듭니다.
//
// 1. 소재를 테마로 분류합니다 (한파, 러닝, 결혼, 출근, 가성비, K컬처 …).
// 2. 테마마다 '브랜드 카테고리별 연결고리'(어떤 아이템을, 어떤 장면에서)를 정해 두고,
//    연결고리가 없는 조합(예: 감기 × 로엠)은 헤드라인을 만들지 않고 잘 맞는 브랜드를 대신 추천합니다.
// 3. 노션 기획기사 헤드라인 유형(통념 질문·대신·신조어·해설·성과·장면)을 섞어,
//    소재나 브랜드를 바꾸면 아이템·장면·구조가 함께 바뀌도록 후보를 만듭니다.
// [ ]는 담당 부서에서 확인해 채울 자리입니다. 확인되지 않은 수치·고객 발언은 만들지 않습니다.

export type Cat = "spa" | "womens" | "casual" | "sports" | "kidsWear" | "kidsShoes" | "inner" | "jewelry" | "shoes" | "corp";

export type BrandProfile = { cat: Cat; target: string; strength: string; intro: string };

export const BRAND_PROFILE: Record<string, BrandProfile> = {
  스파오: { cat: "spa", target: "온 가족 고객", strength: "전 연령이 함께 입는 기본템과 IP 콜라보", intro: "이랜드월드가 전개하는 SPA 브랜드 스파오" },
  미쏘: { cat: "womens", target: "2030 여성", strength: "유행을 빠르게 담는 여성 SPA", intro: "이랜드월드가 전개하는 여성 SPA 브랜드 미쏘" },
  로엠: { cat: "womens", target: "출근룩 고르는 3040 여성", strength: "출근·하객 자리에 강한 페미닌 여성복", intro: "이랜드월드가 전개하는 여성복 브랜드 로엠" },
  클라비스: { cat: "womens", target: "3040 여성", strength: "니트·아우터 중심의 여성 캐주얼", intro: "이랜드월드가 전개하는 여성복 브랜드 클라비스" },
  후아유: { cat: "casual", target: "1020 고객", strength: "캠퍼스에서 출발한 아메리칸 캐주얼", intro: "이랜드월드가 전개하는 아메리칸 캐주얼 브랜드 후아유" },
  뉴발란스: { cat: "sports", target: "2030 고객", strength: "러닝화·스니커즈와 스포츠웨어", intro: "이랜드월드가 전개하는 글로벌 스포츠 브랜드 뉴발란스" },
  뉴발란스키즈: { cat: "kidsShoes", target: "아이 신발 고르는 부모", strength: "성장기 발에 맞춘 키즈 신발", intro: "이랜드월드가 전개하는 글로벌 스포츠 브랜드 뉴발란스의 키즈 라인 뉴발란스키즈" },
  스파오키즈: { cat: "kidsWear", target: "아이 옷 고르는 부모", strength: "캐릭터 콜라보와 실용적인 키즈 의류", intro: "이랜드월드가 전개하는 SPA 브랜드 스파오의 키즈 라인 스파오키즈" },
  에블린: { cat: "inner", target: "2030 여성", strength: "란제리·심리스 이너·홈웨어", intro: "이랜드월드가 전개하는 란제리 브랜드 에블린" },
  로이드: { cat: "jewelry", target: "2030 고객", strength: "커플·웨딩 주얼리와 데일리 시계", intro: "이랜드월드가 전개하는 주얼리·시계 브랜드 로이드" },
  오찌: { cat: "shoes", target: "2030 여성", strength: "플립플랍·메리제인 같은 시즌 슈즈", intro: "이랜드월드가 전개하는 슈즈 브랜드 오찌" },
  이랜드월드: { cat: "corp", target: "패션 고객", strength: "브랜드를 키우는 기획·생산 역량", intro: "이랜드월드" },
};

/** 브랜드 카테고리별 연결고리: 어떤 아이템을(item) 어떤 장면에서(scene), 기존 통념(old)은 무엇인가 */
type Bridge = { item: string; scene: string; old?: string; coin?: string };
type Theme = {
  id: string;
  label: string; // 화면 표시용
  re: RegExp;
  coin?: string; // 기사에 쓸 수 있는 신조어·표현
  bridges: Partial<Record<Cat, Bridge>>;
};

const THEMES: Theme[] = [
  {
    id: "cold", label: "한파·추위", re: /한파|강추위|영하|추위|첫눈|폭설|대설|혹한|동장군|체감온도|빙판/, coin: "방한템",
    bridges: {
      spa: { item: "발열내의·경량패딩", scene: "출근길", old: "두꺼운 롱패딩" },
      womens: { item: "울 코트·니트", scene: "출근길", old: "롱패딩" },
      casual: { item: "푸퍼·플리스", scene: "등굣길", old: "검정 롱패딩" },
      sports: { item: "다운·윈터 스니커즈", scene: "겨울 러닝", old: "부츠" },
      kidsWear: { item: "아이 패딩", scene: "등원길", old: "무거운 롱패딩" },
      kidsShoes: { item: "방한 운동화", scene: "눈길 등굣길", old: "장화" },
      inner: { item: "발열 이너·홈웨어", scene: "출근길과 집", old: "두꺼운 내복" },
      shoes: { item: "퍼 슬리퍼·방한 슈즈", scene: "동네 마실", old: "어그부츠" },
      corp: { item: "겨울 아우터", scene: "출근길" },
    },
  },
  {
    id: "heat", label: "폭염·더위", re: /폭염|무더위|열대야|찜통|불볕|이른 더위|더위/, coin: "쿨템",
    bridges: {
      spa: { item: "쿨 소재 티셔츠", scene: "출근길", old: "반팔 한 장" },
      womens: { item: "린넨 셔츠·원피스", scene: "냉방 사무실", old: "민소매" },
      casual: { item: "반바지·그래픽 티", scene: "캠퍼스", old: "청바지" },
      sports: { item: "러닝 쇼츠·샌들", scene: "새벽 러닝", old: "한낮 운동" },
      kidsWear: { item: "쿨 소재 실내복·래쉬가드", scene: "물놀이", old: "면 티셔츠" },
      kidsShoes: { item: "아쿠아 샌들", scene: "물놀이", old: "운동화" },
      inner: { item: "쿨 이너·심리스", scene: "한여름 출근길", old: "면 속옷" },
      shoes: { item: "플립플랍", scene: "도심 출근길", old: "운동화" },
      corp: { item: "여름 기능성 의류", scene: "출근길" },
    },
  },
  {
    id: "rain", label: "장마·비", re: /장마|폭우|소나기|호우|우산|비 소식|우비|침수/, coin: "레인룩",
    bridges: {
      spa: { item: "생활 방수 아우터", scene: "장마철 출근길", old: "우산 하나" },
      womens: { item: "트렌치코트·크롭 팬츠", scene: "비 오는 출근길", old: "긴 바지" },
      casual: { item: "바람막이", scene: "등굣길", old: "후드티" },
      sports: { item: "방수 러닝화", scene: "우중 러닝", old: "운동 쉬는 날" },
      kidsShoes: { item: "방수 운동화·장화", scene: "등굣길", old: "젖은 운동화" },
      kidsWear: { item: "우비·바람막이", scene: "등원길", old: "우산" },
      shoes: { item: "젤리슈즈·플립플랍", scene: "장마철 출근길", old: "장화" },
    },
  },
  {
    id: "season", label: "환절기·일교차", re: /일교차|환절기|꽃샘|미세먼지|황사|간절기/, coin: "간절기룩",
    bridges: {
      spa: { item: "가디건·레이어드 셔츠", scene: "아침저녁 출근길", old: "두꺼운 겉옷" },
      womens: { item: "트렌치코트·가디건", scene: "출근길", old: "얇은 블라우스" },
      casual: { item: "후디·스웨트셔츠", scene: "캠퍼스", old: "반팔" },
      sports: { item: "바람막이", scene: "퇴근 후 러닝", old: "패딩" },
      kidsWear: { item: "얇은 점퍼", scene: "등원길", old: "두꺼운 외투" },
      inner: { item: "레이어드 이너", scene: "출근길", old: "반팔 이너" },
    },
  },
  {
    id: "run", label: "러닝·운동", re: /러닝|런닝|마라톤|조깅|헬스|필라테스|요가|운동|등산|트레킹|하이킹|골프|테니스|크루|트레일/, coin: "런코어",
    bridges: {
      sports: { item: "러닝화·러닝웨어", scene: "출근 전 러닝", old: "비싼 장비" },
      spa: { item: "애슬레저 팬츠", scene: "운동과 일상", old: "운동복 따로 일상복 따로" },
      womens: { item: "애슬레저 셋업", scene: "운동 후 약속", old: "레깅스 한 장" },
      casual: { item: "트랙 재킷", scene: "러닝 크루 모임", old: "트레이닝복" },
      inner: { item: "스포츠 브라·심리스 이너", scene: "필라테스·러닝", old: "면 속옷" },
      kidsShoes: { item: "가족 러닝 운동화", scene: "주말 가족 운동", old: "아무 운동화" },
      kidsWear: { item: "가족 운동복", scene: "주말 가족 운동", old: "체육복" },
      jewelry: { item: "스포츠 시계", scene: "러닝과 출근", old: "스마트워치" },
      shoes: { item: "리커버리 슬리퍼", scene: "운동 후", old: "삼선 슬리퍼" },
    },
  },
  {
    id: "travel", label: "여행·여가", re: /여행|휴가|바캉스|캠핑|페스티벌|공항|여행지|축제|피크닉|글램핑|호캉스|나들이/, coin: "트래블룩",
    bridges: {
      spa: { item: "여행 기본템", scene: "가족 여행", old: "캐리어 가득 옷" },
      womens: { item: "리조트 원피스", scene: "여행지 인증샷", old: "평소 옷" },
      casual: { item: "캠핑·페스티벌룩", scene: "페스티벌", old: "트레이닝복" },
      sports: { item: "트레킹화·바람막이", scene: "여행지 걷기", old: "등산화" },
      kidsWear: { item: "가족 여행룩", scene: "가족 여행", old: "아이 옷 따로 챙기기" },
      kidsShoes: { item: "아이 샌들·운동화", scene: "가족 여행", old: "새 신발" },
      inner: { item: "여행용 심리스·파자마", scene: "여행지 숙소", old: "아무 잠옷" },
      jewelry: { item: "여행 액세서리", scene: "여행지 인증샷", old: "명품 가방" },
      shoes: { item: "플립플랍·샌들", scene: "휴양지", old: "운동화" },
    },
  },
  {
    id: "wedding", label: "결혼·하객", re: /결혼|웨딩|혼인|예식|하객|신혼|프러포즈|커플|청첩장|스몰웨딩/, coin: "하객룩",
    bridges: {
      womens: { item: "하객 원피스·셋업", scene: "주말 결혼식", old: "블랙 원피스" },
      jewelry: { item: "웨딩밴드·커플링", scene: "결혼 준비", old: "명품 예물", coin: "실속 예물" },
      spa: { item: "셋업 수트", scene: "하객 자리", old: "정장 한 벌 구매" },
      shoes: { item: "메리제인·플랫슈즈", scene: "하객 자리", old: "하이힐" },
      inner: { item: "웨딩 이너", scene: "본식", old: "보정 속옷", coin: "웨딩 이너" },
      corp: { item: "웨딩 시즌 아이템", scene: "결혼 준비" },
    },
  },
  {
    id: "office", label: "출근·직장", re: /출근|직장인|회사|오피스|재택|면접|취업|신입|사회초년생|퇴근|야근|직장/, coin: "출근룩",
    bridges: {
      womens: { item: "출근 셋업·블라우스", scene: "출근길", old: "정장" },
      spa: { item: "셔츠 대신 니트", scene: "출근길", old: "와이셔츠" },
      casual: { item: "꾸안꾸 셔츠", scene: "첫 출근", old: "정장" },
      sports: { item: "출근 운동화", scene: "출근길", old: "구두" },
      jewelry: { item: "출근 시계", scene: "첫 출근", old: "스마트워치" },
      shoes: { item: "플랫슈즈", scene: "출근길", old: "구두" },
      inner: { item: "심리스 이너", scene: "출근룩 속", old: "보정 속옷" },
    },
  },
  {
    id: "school", label: "새 학기·입시", re: /새학기|새 학기|입학|졸업|개학|등교|신학기|수능|수험생|대학생|캠퍼스|학부모/, coin: "등교룩",
    bridges: {
      kidsWear: { item: "새 학기 등교룩", scene: "등굣길", old: "교복만" },
      kidsShoes: { item: "등교 운동화", scene: "등굣길", old: "실내화" },
      casual: { item: "캠퍼스룩", scene: "새 학기 캠퍼스", old: "과잠" },
      spa: { item: "수능 이후 첫 꾸밈 아이템", scene: "수능 이후", old: "교복" },
      sports: { item: "등교·통학 운동화", scene: "통학길", old: "실내화" },
      jewelry: { item: "졸업·입학 선물 시계", scene: "졸업·입학", old: "현금 선물" },
    },
  },
  {
    id: "gift", label: "명절·선물·연말", re: /명절|설날|추석|선물|연말|크리스마스|어버이날|어린이날|홈파티|송년|신년|새해|가정의 달/, coin: "선물템",
    bridges: {
      jewelry: { item: "선물용 주얼리·시계", scene: "가족 선물", old: "현금" },
      spa: { item: "패밀리 파자마", scene: "연말 홈파티", old: "선물 세트" },
      inner: { item: "홈웨어", scene: "연말 집콕", old: "파자마 아무거나" },
      kidsWear: { item: "어린이날 선물 옷", scene: "어린이날", old: "장난감" },
      kidsShoes: { item: "선물 운동화", scene: "어린이날", old: "장난감" },
      womens: { item: "연말 모임룩", scene: "송년 모임", old: "블랙 원피스" },
      shoes: { item: "선물용 슬리퍼", scene: "연말", old: "양말 선물" },
    },
  },
  {
    id: "kculture", label: "K컬처·셀럽", re: /드라마|영화|넷플릭스|아이돌|콘서트|팬덤|덕질|K팝|케이팝|케데헌|배우|가수|공항패션|흥행|뮤지컬|컴백|팝업/, coin: "덕질룩",
    bridges: {
      spa: { item: "IP 콜라보 굿즈 의류", scene: "팬덤 모임", old: "공식 굿즈" },
      womens: { item: "드라마 속 그 룩", scene: "데이트룩", old: "명품" },
      casual: { item: "콘서트룩", scene: "공연장", old: "응원봉만" },
      sports: { item: "셀럽 스니커즈", scene: "공항패션", old: "한정판 리셀" },
      jewelry: { item: "셀럽 액세서리", scene: "공항패션", old: "명품 주얼리" },
      shoes: { item: "셀럽 슈즈", scene: "공항패션", old: "명품 슈즈" },
      kidsWear: { item: "캐릭터 콜라보 키즈웨어", scene: "아이 팬덤", old: "캐릭터 장난감" },
    },
  },
  {
    id: "value", label: "가성비·실속 소비", re: /고물가|물가|가성비|듀프|짠테크|무지출|불황|실속|가심비|중고|리셀|다이소|저가|요노/, coin: "듀프",
    bridges: {
      spa: { item: "가격 역설계 기본템", scene: "실속 쇼핑", old: "비싸야 좋은 옷" },
      womens: { item: "명품맛 잡화", scene: "데일리룩", old: "명품 가방" },
      jewelry: { item: "가성비 클래식 시계", scene: "데일리", old: "명품 시계" },
      casual: { item: "기본 스웨트셔츠", scene: "캠퍼스", old: "브랜드 로고 티" },
      inner: { item: "기본 이너 묶음", scene: "매일", old: "비싼 란제리" },
      shoes: { item: "시즌 슈즈", scene: "데일리", old: "명품 슈즈" },
      sports: { item: "데일리 러닝화", scene: "출퇴근", old: "한정판 리셀" },
      kidsWear: { item: "성장기 실속 키즈웨어", scene: "아이 옷장", old: "한 철 입는 비싼 옷" },
    },
  },
  {
    id: "luxury", label: "명품·럭셔리", re: /명품|샤넬|에르메스|루이비통|까르띠에|롤렉스|오픈런|럭셔리|프라다|디올|구찌|버킨/, coin: "스테이터스 듀프",
    bridges: {
      jewelry: { item: "사각 시계·데일리 주얼리", scene: "데일리룩", old: "명품 시계", coin: "스테이터스 듀프" },
      womens: { item: "명품맛 잡화·트위드 재킷", scene: "데일리룩", old: "명품 로고" },
      spa: { item: "스테이터스 듀프 아이템", scene: "SNS 인증", old: "명품 오픈런" },
      shoes: { item: "메리제인·발레리나", scene: "데일리룩", old: "명품 슈즈" },
    },
  },
  {
    id: "sns", label: "MZ·SNS 유행", re: /MZ|Z세대|잘파|알파세대|숏폼|틱톡|인스타|챌린지|밈|인증샷|핫플|성수|신조어|코어/, coin: "인증샷 아이템",
    bridges: {
      spa: { item: "숏폼에서 뜬 기본템", scene: "SNS 인증", old: "광고 모델" },
      womens: { item: "숏폼 속 그 룩", scene: "핫플 나들이", old: "잡지 화보" },
      casual: { item: "Y2K 캐주얼", scene: "핫플 나들이", old: "로고 티" },
      sports: { item: "인증샷 스니커즈", scene: "러닝 크루", old: "한정판" },
      jewelry: { item: "레이어드 주얼리", scene: "인증샷", old: "명품 하나" },
      shoes: { item: "인증샷 슈즈", scene: "핫플", old: "운동화" },
      inner: { item: "보이는 이너", scene: "SNS 코디", old: "숨기는 속옷" },
      kidsWear: { item: "아이 커플룩", scene: "가족 인증샷", old: "아이 옷 따로" },
    },
  },
  {
    id: "home", label: "집콕·1인 가구", re: /집콕|홈카페|1인 가구|1인가구|혼자|홈캉스|자취|원룸|홈트|재택/, coin: "원마일웨어",
    bridges: {
      inner: { item: "홈웨어·라운지웨어", scene: "집과 동네", old: "늘어난 티셔츠" },
      spa: { item: "원마일웨어", scene: "집 앞 마실", old: "잠옷" },
      womens: { item: "원마일 셋업", scene: "재택근무", old: "트레이닝복" },
      shoes: { item: "실내외 겸용 슬리퍼", scene: "동네 마실", old: "삼선 슬리퍼" },
    },
  },
  {
    id: "family", label: "육아·가족", re: /출산|육아|저출산|출생아|자녀|아이|가족|텐포켓|골드키즈|부모|키즈|엄마|아빠/, coin: "텐포켓",
    bridges: {
      kidsWear: { item: "키즈 데일리룩", scene: "가족 나들이", old: "물려 입기" },
      kidsShoes: { item: "첫 걸음마 신발", scene: "첫 걸음마", old: "아무 신발" },
      spa: { item: "패밀리룩", scene: "가족 나들이", old: "아이 옷만 따로" },
      inner: { item: "가족 파자마", scene: "집", old: "아이 잠옷만" },
      jewelry: { item: "가족 기념 주얼리", scene: "기념일", old: "꽃다발" },
    },
  },
  {
    id: "senior", label: "시니어·중장년", re: /시니어|중장년|4050|5060|액티브 시니어|노년|은퇴|부모님/, coin: "에이지리스",
    bridges: {
      spa: { item: "에이지리스 니트", scene: "출근길", old: "나이대별 옷" },
      sports: { item: "워킹화", scene: "아침 걷기", old: "등산화" },
      womens: { item: "어른 여자 룩", scene: "모임", old: "중년 여성복" },
      jewelry: { item: "부모님 선물 시계", scene: "가족 모임", old: "건강식품" },
    },
  },
  {
    id: "sportsEvent", label: "스포츠 경기·응원", re: /야구|올림픽|월드컵|축구|KBO|프로야구|e스포츠|LCK|응원|직관|구단|유니폼/, coin: "직관룩",
    bridges: {
      spa: { item: "구단 콜라보 응원룩", scene: "경기장 직관", old: "유니폼만" },
      casual: { item: "블록코어 저지", scene: "직관", old: "유니폼" },
      sports: { item: "응원 스니커즈", scene: "직관", old: "아무 운동화" },
      kidsWear: { item: "아이 응원복", scene: "가족 직관", old: "어른 유니폼" },
    },
  },
  {
    id: "health", label: "건강·감기", re: /감기|독감|면역|건강|RSV|코로나|비염|수면/, coin: "보온템",
    bridges: {
      spa: { item: "발열내의·넥워머", scene: "출퇴근길 보온", old: "두꺼운 겉옷" },
      inner: { item: "보온 이너·수면 홈웨어", scene: "집과 잠자리", old: "두꺼운 이불" },
      kidsWear: { item: "아이 내복·실내복", scene: "등원길 보온", old: "두꺼운 외투" },
    },
  },
  {
    id: "tech", label: "AI·기술", re: /AI|인공지능|로봇|챗GPT|자동화|디지털|데이터/, coin: "AI 기획",
    bridges: {
      corp: { item: "AI 기반 기획·생산", scene: "옷 한 벌이 나오기까지", old: "100일 걸리던 기획" },
      spa: { item: "AI로 빨라진 신상", scene: "옷 한 벌이 나오기까지", old: "시즌마다 한 번 신상" },
      sports: { item: "데이터로 설계한 러닝화", scene: "러닝", old: "감에 의존한 디자인" },
    },
  },
];

/** 패션 아이템 자체가 소재일 때(패딩, 코트, 레깅스 …) */
const FASHION_ITEM = /패딩|코트|니트|가디건|원피스|스커트|셔츠|블라우스|재킷|자켓|점퍼|바람막이|플리스|후드|맨투맨|티셔츠|청바지|데님|팬츠|레깅스|스타킹|부츠|운동화|스니커즈|샌들|슬리퍼|가방|머플러|목도리|모자|비니|시계|반지|목걸이|귀걸이|주얼리|속옷|내복|발열|파자마|수영복|래쉬가드|트렌치|퍼|무스탕|조끼|베스트|셋업|수트/;

const CAT_ITEM_OK: Record<Cat, RegExp> = {
  spa: /./,
  womens: /패딩|코트|니트|가디건|원피스|스커트|셔츠|블라우스|재킷|자켓|트렌치|퍼|무스탕|셋업|팬츠|데님|스타킹|머플러|목도리/,
  casual: /패딩|후드|맨투맨|티셔츠|청바지|데님|바람막이|플리스|재킷|자켓|점퍼|팬츠|모자|비니|베스트|조끼/,
  sports: /운동화|스니커즈|러닝|바람막이|레깅스|패딩|다운|플리스|샌들|팬츠/,
  kidsWear: /패딩|점퍼|내복|파자마|래쉬가드|수영복|티셔츠|청바지|데님|후드|맨투맨/,
  kidsShoes: /운동화|스니커즈|샌들|부츠|슬리퍼/,
  inner: /속옷|내복|발열|파자마|브라|심리스|레깅스|스타킹/,
  jewelry: /시계|반지|목걸이|귀걸이|주얼리/,
  shoes: /샌들|슬리퍼|부츠|메리제인|플랫|슈즈|플립플랍/,
  corp: /./,
};

export type Fit = {
  ok: boolean;
  theme?: { id: string; label: string; coin?: string };
  bridge?: Bridge;
  /** 연결이 약할 때 이 소재와 잘 맞는 브랜드 */
  better: { brand: string; item: string }[];
  reason?: string;
};

const BRANDS_BY_CAT = (cat: Cat) => Object.entries(BRAND_PROFILE).filter(([, p]) => p.cat === cat).map(([n]) => n);

/** 소재 × 브랜드가 말이 되는 조합인지, 된다면 어떤 아이템·장면으로 엮는지 */
export function fitOf(keyword: string, brand: string): Fit {
  const p = BRAND_PROFILE[brand] ?? BRAND_PROFILE["이랜드월드"];
  const kw = keyword.trim();
  if (!kw) return { ok: false, better: [], reason: "소재를 입력하면 헤드라인 후보가 나옵니다." };

  // ① 패션 아이템이 소재인 경우: 브랜드가 다루는 아이템인지
  const item = FASHION_ITEM.exec(kw)?.[0];
  const theme = THEMES.find((t) => t.re.test(kw));
  if (item && !theme) {
    if (CAT_ITEM_OK[p.cat].test(kw))
      return { ok: true, theme: { id: "item", label: "패션 아이템" }, bridge: { item: kw, scene: "일상", old: undefined }, better: [] };
    const better = Object.entries(BRAND_PROFILE)
      .filter(([n, q]) => n !== brand && q.cat !== "corp" && q.cat !== "spa" && CAT_ITEM_OK[q.cat].test(kw))
      .slice(0, 3)
      .map(([n]) => ({ brand: n, item: kw }));
    return { ok: false, better: better.length ? better : [{ brand: "스파오", item: kw }], reason: `${brand}에서 '${kw}'${josa(kw, "을", "를")} 대표 상품으로 다루지 않아 억지스러운 기사가 됩니다.` };
  }

  // ② 사회 트렌드 소재: 테마별 연결고리
  if (theme) {
    const bridge = theme.bridges[p.cat];
    if (bridge) return { ok: true, theme: { id: theme.id, label: theme.label, coin: bridge.coin ?? theme.coin }, bridge, better: [] };
    const better = (Object.entries(theme.bridges) as [Cat, Bridge][])
      .filter(([c]) => c !== "corp")
      .flatMap(([c, b]) => BRANDS_BY_CAT(c).map((n) => ({ brand: n, item: b.item })))
      .filter((x) => x.brand !== brand)
      .slice(0, 4);
    return { ok: false, theme: { id: theme.id, label: theme.label }, better, reason: `'${kw}'(${theme.label})와 ${brand}${josa(brand, "은", "는")} 연결고리가 약해 억지스러운 기사가 됩니다.` };
  }

  // ③ 테마를 모르는 소재: 브랜드 고유 강점으로만 엮되, 연결이 약할 수 있음을 표시
  return {
    ok: true,
    theme: { id: "general", label: "기타 소재" },
    bridge: { item: "[대표 상품]", scene: "[사용 장면]" },
    better: [],
    reason: `'${kw}'는 미리 정한 테마에 없어 브랜드 강점 중심으로 엮었습니다. 연결이 자연스러운지 확인하십시오.`,
  };
}

/* ---------- 헤드라인 후보 ---------- */

function josa(word: string, withBatchim: string, without: string) {
  const w = word.replace(/[\]\s'’”"]+$/g, "");
  const c = w.charCodeAt(w.length - 1);
  if (c >= 0xac00 && c <= 0xd7a3) return (c - 0xac00) % 28 ? withBatchim : without;
  return without;
}
const seasonOf = (m: number) => (m <= 2 || m >= 11 ? "겨울" : m <= 5 ? "봄" : m <= 8 ? "여름" : "가을");

export type Candidate = { form: string; title: string; subtitle: string };

/**
 * 소재·브랜드·흐름 단어로 헤드라인 후보를 만듭니다.
 * seed를 바꾸면 같은 조합에서 다른 후보 묶음이 나옵니다 ('다른 후보' 버튼).
 */
export function headlineCandidates(opts: { keyword: string; brand: string; month: number; signal?: string; seed?: number }): { fit: Fit; list: Candidate[] } {
  const { keyword, brand, month, signal, seed = 0 } = opts;
  const fit = fitOf(keyword, brand);
  if (!fit.ok || !fit.bridge) return { fit, list: [] };
  const p = BRAND_PROFILE[brand] ?? BRAND_PROFILE["이랜드월드"];
  const name = brand || "이랜드월드";
  const kw = keyword.trim();
  const kwLabel = signal && !kw.includes(signal) ? `${kw} ${signal}` : kw;
  const { item, scene, old } = fit.bridge;
  const target = p.target;
  const now = `올${seasonOf(month)}`;
  const coin = fit.theme?.coin;
  const i_ = josa(item, "이", "가");
  const t_ = josa(target, "이", "가");
  const n_ = josa(name, "이", "가");

  const st_ = josa(p.strength, "이", "가");
  // '러닝 열풍' / '한파' / '‘결혼’ 흐름' — 날씨처럼 그 자체로 현상인 소재는 그대로
  const natural = ["cold", "heat", "rain", "season"].includes(fit.theme?.id ?? "");
  const flow = signal ? kwLabel : natural ? kw : `‘${kw}’ 흐름`;
  const all: Candidate[] = [];
  // 노션 기존 제목의 대구 구조 ("운동화로 시작했지만, 의류로 증명했다" / "옷이 아니라 경험을 입는다")
  const verb = ["sports", "kidsShoes", "shoes"].includes(p.cat) ? "신는다" : p.cat === "jewelry" ? "찬다" : "입는다";
  const contrast: Candidate[] = [];

  if (fit.theme?.id === "item") {
    contrast.push({
      form: "대구",
      title: `“한철 유행인 줄 알았는데”…${now}에도 ${target}${t_} 찾는 ‘${kw}’`,
      subtitle: `${p.intro} — [재구매·재생산 근거]와 [시즌을 넘는 전개 계획]`,
    });
    // 패션 아이템 자체가 소재일 때: 아이템의 재등장·선택 기준을 앞세움
    all.push({ form: "해설", title: `왜 지금 ‘${kw}’인가…${target}${t_} 다시 찾는 이유`, subtitle: `${p.intro}, [고객 발견]에서 출발한 [대표 상품]…[대표 반응]` });
    all.push({ form: "문화·역사", title: `“유행은 돌고 돈다”…${now} 다시 돌아온 ‘${kw}’`, subtitle: `[과거 유행 배경]부터 지금의 재해석까지 — ${p.intro}의 [대표 상품]` });
    all.push({ form: "성과", title: `‘${kw}’ [판매 수치]…${now} ${name}${n_} 먼저 웃었다`, subtitle: `[집계 기간·범위] 기준 — ${p.strength}${st_} 만든 결과` });
    all.push({ form: "선택 기준", title: `“${kw}도 고르는 기준이 있다”…${now} 지갑 연 ${target}`, subtitle: `${p.intro}, [선택 기준]을 반영한 [대표 상품]과 [성과 수치]` });
  } else {
    contrast.push({
      form: "대구",
      title: `“${flow}에 샀지만, ${scene}에서 매일 ${verb}”…${name} ${item}`,
      subtitle: `${p.intro}, [고객 발견]을 반영한 [대표 상품]…[기간] [성과 수치]`,
    });
    contrast.push({
      form: "대구",
      title: `“${item}${josa(item, "은", "는")} 어디에나 있지만, ${scene}에 맞춘 건 다르다”…${flow} 속 ${name}`,
      subtitle: `${p.strength}${st_} 만든 차이 — [실행 내용]과 [대표 반응]`,
    });
    if (old)
      contrast.push({
        form: "대구",
        title: `“${old}${josa(old, "이", "가")} 아니라 ${item}”…${scene}의 기준을 바꾼 ${target}`,
        subtitle: `${flow} 속 ${p.intro}의 [대표 상품]…[성과 수치]`,
      });
    if (old && fit.theme?.id !== "luxury") {
      all.push({
        form: "통념 질문",
        title: `“${kw}엔 ${old}?”…${target}${t_} ${item}${josa(item, "을", "를")} 고른 이유`,
        subtitle: `${p.intro}, [고객에게서 발견한 점]을 ${item}에 담아 [성과 수치]`,
      });
      all.push({
        form: "대신",
        title: `${old} 대신 ${item}…${target}의 ${scene} 공식`,
        subtitle: `${flow} 속 ${p.intro}의 ${p.strength} — [대표 상품]과 [대표 반응]`,
      });
    } else if (old) {
      all.push({
        form: "대신",
        title: `${old} 대신 ${item}…${target}의 ${scene} 공식`,
        subtitle: `${kw}${josa(kw, "이", "가")} 불붙인 관심 속 ${p.intro}의 ${p.strength} — [대표 상품]과 [대표 반응]`,
      });
    }
    // 신조어가 소재 자체와 겹치면 빼기 ('출근'이 부른 '출근룩' 같은 반복 방지)
    if (coin && !coin.includes(kw) && !kw.includes(coin.replace(/룩|템$/, "")))
      all.push({
        form: "신조어",
        title: `${flow}${josa(flow, "이", "가")} 부른 ‘${coin}’…${name}${n_} 먼저 읽은 ${scene}`,
        subtitle: `${scene}에 맞춘 ${item} 설계…${p.intro}, [기간] [성과 수치]`,
      });
    all.push({
      form: "해설",
      title: `왜 지금 ${item}인가…${flow}${josa(flow, "이", "가")} 불러온 ${target}의 선택`,
      subtitle: `${p.intro}, [고객 발견]에서 출발한 [대표 상품]…[대표 반응]`,
    });
    all.push({
      form: "성과",
      title: `${flow} 타고 [판매 수치]…${name} ${item}${i_} 먼저 웃었다`,
      subtitle: `[집계 기간·범위] 기준 — ${p.strength}${st_} 만든 결과`,
    });
    all.push({
      form: "장면",
      title: `${scene}의 고민, ${item}${josa(item, "으로", "로")} 풀다…${flow}에 답한 ${name}`,
      subtitle: `${p.intro}, [사용 장면]에서 찾은 [고객 요구]를 [대표 상품]으로`,
    });
  }
  // 같은 조합에서도 seed에 따라 순서를 돌려 다른 묶음이 앞에 오게
  const start = ([...(kw + brand)].reduce((a, ch) => a + ch.charCodeAt(0), 0) + seed * 2) % all.length;
  const rotated = [...all.slice(start), ...all.slice(0, start)].slice(0, 3);
  // 대구형 하나는 늘 포함 — seed마다 다른 대구 문장
  if (contrast.length) rotated.splice((seed % 3) + 1, 0, contrast[(seed + start) % contrast.length]);
  return { fit, list: rotated.slice(0, 4) };
}

/** 기획 문장 (노션 기획 문장 틀) — 연결고리(아이템·장면)를 넣어 구체적으로 */
export function topicFromFit(opts: { keyword: string; brand: string; signal?: string; act: string; power: string }): string | null {
  const fit = fitOf(opts.keyword, opts.brand);
  if (!fit.ok || !fit.bridge) return null;
  const kwLabel = opts.signal && !opts.keyword.includes(opts.signal) ? `${opts.keyword} ${opts.signal}` : opts.keyword;
  const who = opts.brand && opts.brand !== "이랜드월드" ? `이랜드월드의 ${opts.brand}` : "이랜드월드";
  const theme = fit.theme && fit.theme.id !== "general" && fit.theme.id !== "item" ? `(${fit.theme.label}) ` : "";
  return `‘${kwLabel}’ ${theme}흐름이 ${fit.bridge.scene}의 옷차림으로 이어지는 지점에 주목해, ${who}${josa(who, "이", "가")} ${fit.bridge.item}에서 [고객에게서 발견한 점]을 ${opts.act}을 보여준다. [성과 수치·기간]을 근거로 ${opts.power}을 설명한다.`;
}
