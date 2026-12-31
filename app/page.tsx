"use client";

import { useEffect, useState } from "react";
import RankingTab from "@/components/RankingTab";
import PlannerTab from "@/components/PlannerTab";
import ReportersTab from "@/components/ReportersTab";
import TrendsTab from "@/components/TrendsTab";
import GlobalTab from "@/components/GlobalTab";
import MasterPlanTab from "@/components/MasterPlanTab";
import PitchTab from "@/components/PitchTab";
import OutcomesTab from "@/components/OutcomesTab";
import { useLocalStore } from "@/lib/useFashionArchive";
import { BEAT_KEY, BEAT_STALE_DAYS, daysSince, type BeatState } from "@/lib/beatList";

const TABS = [
  { id: "ranking", group: "보기", label: "랭킹", desc: "오늘·날짜별·기간별 랭킹" },
  { id: "trends", group: "보기", label: "트렌드 리포트", desc: "급상승·점유율·앵글" },
  { id: "global", group: "보기", label: "글로벌 이슈 갭", desc: "해외에선 화제, 국내엔 덜 알려진 패션 이슈" },
  { id: "planner", group: "짜기", label: "2027 주차 플래너", desc: "시즌 키워드·배포 시점·계획" },
  { id: "master", group: "짜기", label: "2027 월별 마스터플랜", desc: "월별 브랜드 × 주제 × 소재 × 기자, 엑셀 내려받기" },
  { id: "reporters", group: "짜기", label: "A급 기자 찾기", desc: "기자 점수·프로필·연락 기록" },
  { id: "pitch", group: "짜기", label: "기획 자료 준비", desc: "근거·추천 기자(무료) → AI 기획자료(유료)" },
  { id: "outcomes", group: "남기기", label: "성과 기록", desc: "기획 → 피칭 → 게재 → 대문·면탑 (팀 공유)" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export default function Home() {
  const [tab, setTab] = useState<TabId>("ranking");
  // 출입기자 명단을 오래 안 바꿨으면 탭에 알림 점
  const [beat] = useLocalStore<BeatState | null>(BEAT_KEY, null);
  const beatStale = !!beat?.rows?.length && daysSince(beat.fetchedAt) >= BEAT_STALE_DAYS;

  // 주소 뒤 #planner 처럼 탭을 기억 (새로고침·공유해도 같은 탭)
  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.slice(1) as TabId;
      if (TABS.some((t) => t.id === h)) setTab(h);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  const go = (id: TabId) => {
    setTab(id);
    history.replaceState(null, "", `#${id}`);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <nav className="border-b border-slate-800 bg-slate-900 text-white">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5 sm:px-6">
          <span className="text-sm font-bold tracking-tight">패션 홍보 랭킹 보드</span>
          <div className="flex flex-wrap gap-1">
            {TABS.map((t, i) => (
              <span key={t.id} className="flex items-center gap-1">
              {(i === 0 || TABS[i - 1].group !== t.group) && (
                <span className={`select-none text-[10px] font-semibold tracking-wider text-slate-500 ${i ? "ml-2 border-l border-slate-700 pl-3" : ""}`}>{t.group}</span>
              )}
              <button
                onClick={() => go(t.id)}
                title={t.desc}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  tab === t.id ? "bg-white text-slate-900" : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                {t.label}
                {t.id === "reporters" && beatStale && (
                  <span title="출입기자 명단을 최신 엑셀로 바꿀 때가 됐습니다" className="ml-1.5 inline-block h-2 w-2 rounded-full bg-rose-500 align-middle" />
                )}
              </button>
              </span>
            ))}
          </div>
          <span className="ml-auto hidden text-xs text-slate-400 md:inline">{TABS.find((t) => t.id === tab)?.desc}</span>
        </div>
      </nav>

      {tab === "ranking" && <RankingTab />}
      {tab === "trends" && <TrendsTab />}
      {tab === "global" && <GlobalTab />}
      {tab === "planner" && <PlannerTab />}
      {tab === "reporters" && <ReportersTab />}
      {tab === "master" && <MasterPlanTab />}
      {tab === "pitch" && <PitchTab />}
      {tab === "outcomes" && <OutcomesTab />}
    </div>
  );
}
