/**
 * 출입기자 명단 → 네이버 랭킹 대시보드 (A급 기자 탭)
 *
 * 내보내는 열: 구분 · 매체명 · 부서명 · 이름 · 직함 · NEW 담당
 * 내보내지 않는 열: 전화번호 · 이메일 · 비고 · 담당(이전) — 이 스크립트 밖으로 나가지 않습니다.
 *
 * 설치: 시트의 확장 프로그램 → Apps Script → 이 코드 붙여넣기 → KEY 바꾸기 → 저장
 *       → 배포 → 새 배포 → 웹 앱 (실행: 나 / 액세스: 모든 사용자) → 웹 앱 URL 복사
 * 대시보드에는  웹앱URL?key=KEY값  을 붙여넣습니다.
 */
const KEY = "여기에-영문숫자-20자-이상-아무-문자열"; // 비밀번호처럼 다른 사람에게 알리지 마십시오
const SHEET_GID = 2097104013; // 출입기자 탭 (시트 주소의 gid= 뒤 숫자)

const COLS = {
  group: /^구분$/,
  press: /^매체명?$|언론사/,
  dept: /^부서명?$/,
  name: /^(이름|기자명|성명)$/,
  beat: /^NEW\s*담당$/i,
};
const BLOCK = /(전화|휴대|연락처|핸드폰|HP|이메일|메일|e-?mail|메모|비고|주소)/i;
const TITLE = /(인턴\s*기자|선임기자|전문기자|기자|편집국장|부국장|국장|부장|차장|팀장|데스크|부사장|사장|PD|에디터|논설위원|위원|대표|실장|본부장)$/;

function doGet(e) {
  if (!e || !e.parameter || e.parameter.key !== KEY) return out_({ error: "키가 맞지 않습니다. 주소 끝의 ?key= 값을 확인해 주십시오." });
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheets().find((s) => s.getSheetId() === SHEET_GID);
  if (!sh) return out_({ error: "출입기자 탭을 찾을 수 없습니다. SHEET_GID를 확인해 주십시오." });
  const v = sh.getDataRange().getDisplayValues();
  const hr = v.findIndex((r) => r.some((c) => COLS.beat.test(String(c).trim())));
  if (hr < 0) return out_({ error: "'NEW 담당' 머리글을 찾을 수 없습니다." });
  const head = v[hr].map((h) => String(h).trim());
  const idx = {};
  head.forEach((h, i) => {
    if (!h || BLOCK.test(h)) return;
    for (const k in COLS) if (idx[k] == null && COLS[k].test(h)) idx[k] = i;
  });

  // 매체명·부서명·구분은 병합된 칸이라 위 칸 값을 아래로 채움
  let group = "", press = "", dept = "";
  const rows = [];
  for (const r of v.slice(hr + 1)) {
    const get = (k) => (idx[k] == null ? "" : String(r[idx[k]]).trim());
    if (get("group")) group = get("group");
    if (get("press")) { press = get("press"); dept = ""; }
    if (get("dept")) dept = get("dept");
    const raw = get("name").replace(/\(.*?\)/g, " ").replace(/\s+/g, " ").trim();
    if (!raw) continue;
    let name = raw, title = "";
    const m = raw.match(/^([가-힣]{2,4})\s+(.+)$/);
    if (m) { name = m[1]; title = m[2]; }
    else {
      const t = (raw.match(TITLE) || [""])[0];
      if (t) { name = raw.slice(0, -t.length).trim(); title = t; }
    }
    rows.push({ group, press, dept, name, title, beat: get("beat") });
  }
  return out_({ updated: new Date().toISOString(), count: rows.length, rows });
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
