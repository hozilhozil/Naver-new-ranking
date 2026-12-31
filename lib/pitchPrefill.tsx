/** 기획 자료 준비 탭 사용 여부 — 탭을 다시 켤 때 true로 바꾸고 app/page.tsx의 TABS에 pitch를 되돌리면 됩니다 */
export const PITCH_ENABLED = false;

/** 다른 탭에서 '기획자료로 보내기'를 누르면 여기 담아 두고, 기획 자료 준비 탭이 열릴 때 채움 */
export const PITCH_PREFILL = "naver-ranking:pitch-prefill";
export type PitchPrefill = { brand?: string; headline?: string; subtitle?: string; memo?: string; release?: string /* YYYY-MM */ };

export function sendToPitch(p: PitchPrefill) {
  localStorage.setItem(PITCH_PREFILL, JSON.stringify(p));
  location.hash = "pitch";
}

/** 날짜(YYYY-MM-DD) 기준 다음 달 → YYYY-MM */
export function nextMonthOf(date = new Date()) {
  const d = new Date(date);
  d.setDate(1);
  d.setMonth(d.getMonth() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function SendToPitchButton({ prefill, label = "기획자료로 보내기", className = "" }: { prefill: PitchPrefill; label?: string; className?: string }) {
  if (!PITCH_ENABLED) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        sendToPitch(prefill);
      }}
      title="기획 자료 준비 탭에 헤드라인·근거 메모·배포월을 채워서 엽니다"
      className={`rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-emerald-400 hover:text-emerald-700 ${className}`}
    >
      {label} →
    </button>
  );
}
