// 언론사 코드(oid) → 카테고리. 네이버 언론사 분류를 참고한 기본값이며,
// 목록에 없는 언론사는 "기타"로 표시됩니다. 필요하면 여기서 자유롭게 수정하세요.
export const CATEGORIES = ["종합지", "방송/통신", "경제", "IT", "인터넷", "매거진", "전문지", "지역", "기타"] as const;
export type Category = (typeof CATEGORIES)[number];

const MAP: Record<Category, string[]> = {
  종합지: ["005", "020", "021", "022", "023", "025", "028", "032", "081", "469", "353"],
  "방송/통신": ["001", "003", "421", "052", "055", "056", "057", "214", "437", "448", "449", "422", "374", "215"],
  경제: ["008", "009", "011", "014", "015", "016", "018", "277", "366", "648", "123", "243", "417", "024", "050", "665"],
  IT: ["029", "030", "031", "092", "138", "293"],
  인터넷: ["002", "006", "047", "079", "119", "629", "607"],
  매거진: ["036", "037", "053", "094", "145", "262", "308", "033", "586"],
  전문지: ["007", "044", "296", "310", "346", "584", "640", "127", "662"],
  지역: ["082", "087", "088", "655", "656", "657", "658", "659", "660", "661", "666", "654"],
  기타: [],
};

const BY_CODE = new Map<string, Category>();
for (const [cat, codes] of Object.entries(MAP) as [Category, string[]][]) {
  for (const c of codes) BY_CODE.set(c, cat);
}

export const categoryOf = (pressCode: string): Category => BY_CODE.get(pressCode) ?? "기타";

/** 화면 표시용 이름 (출입기자 공유판의 '구분'과 같은 말로) */
export const CATEGORY_LABEL: Record<Category, string> = {
  종합지: "종합지",
  "방송/통신": "방송·통신",
  경제: "경제지",
  IT: "IT",
  인터넷: "인터넷",
  매거진: "매거진",
  전문지: "전문지",
  지역: "지역지",
  기타: "기타",
};

/** 공유판 '구분' 값 → 같은 분류 (네이버 CP가 아닌 매체용) */
export function categoryFromGroup(group: string): Category {
  if (/종합/.test(group)) return "종합지";
  if (/방송|통신/.test(group)) return "방송/통신";
  if (/경제/.test(group)) return "경제";
  if (/IT|아이티/i.test(group)) return "IT";
  if (/온라인|인터넷/.test(group)) return "인터넷";
  if (/매거진|잡지|주간|월간/.test(group)) return "매거진";
  if (/전문/.test(group)) return "전문지";
  if (/지역/.test(group)) return "지역";
  return "기타";
}

export const CATEGORY_STYLE: Record<Category, string> = {
  종합지: "bg-indigo-50 text-indigo-700",
  "방송/통신": "bg-rose-50 text-rose-700",
  경제: "bg-amber-50 text-amber-800",
  IT: "bg-cyan-50 text-cyan-700",
  인터넷: "bg-lime-50 text-lime-800",
  매거진: "bg-fuchsia-50 text-fuchsia-700",
  전문지: "bg-teal-50 text-teal-700",
  지역: "bg-orange-50 text-orange-700",
  기타: "bg-slate-100 text-slate-600",
};
