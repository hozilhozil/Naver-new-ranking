"use client";

// 플래너·기자 찾기·트렌드 리포트가 함께 쓰는 데이터: 저장된 전체 기간의 패션 랭킹 기사 + 기자명
import { useEffect, useMemo, useState } from "react";
import type { BylineFile, TopicItem } from "./archiveFormat";
import { enrich, type Enriched } from "./insights";

export const ARCHIVE_START = "2024-01-01";

type State = {
  loading: boolean;
  error: string | null;
  rows: Enriched[];
  first: string | null;
  last: string | null;
  years: number[];
  bylineCoverage: number; // 기자명이 확인된 기사 비율
};

let cache: Promise<{ items: TopicItem[]; bylines: BylineFile; first: string | null; last: string | null }> | null = null;

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const text = await res.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`서버 응답 오류 (HTTP ${res.status})`);
  }
  if (!res.ok) throw new Error((json as { message?: string }).message ?? "불러오기 실패");
  return json as T;
}

function load() {
  if (!cache) {
    cache = (async () => {
      const idx = await getJson<{ first: string | null; last: string | null }>("/api/archive/dates");
      if (!idx.first || !idx.last) return { items: [], bylines: {}, first: null, last: null };
      const [topic, bylines] = await Promise.all([
        getJson<{ items: TopicItem[] }>(`/api/archive/topic?topic=fashion&from=${idx.first}&to=${idx.last}`),
        getJson<BylineFile>(`/api/archive/bylines?from=${idx.first}&to=${idx.last}`).catch(() => ({}) as BylineFile),
      ]);
      return { items: topic.items, bylines, first: idx.first, last: idx.last };
    })();
    cache.catch(() => (cache = null));
  }
  return cache;
}

export function useFashionArchive(): State {
  const [raw, setRaw] = useState<{ items: TopicItem[]; bylines: BylineFile; first: string | null; last: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    load().then(setRaw).catch((e) => setError((e as Error).message));
  }, []);

  return useMemo(() => {
    if (!raw) return { loading: !error, error, rows: [], first: null, last: null, years: [], bylineCoverage: 0 };
    const rows = enrich(raw.items, raw.bylines);
    const years = [...new Set(rows.map((r) => r.year))].sort();
    const withBy = rows.filter((r) => r.reporters.length).length;
    return {
      loading: false,
      error,
      rows,
      first: raw.first,
      last: raw.last,
      years,
      bylineCoverage: rows.length ? withBy / rows.length : 0,
    };
  }, [raw, error]);
}

/* ---------- 브라우저 저장 (2027 계획·기자 연락 기록) ----------
   이 정보는 공개 저장소에 올라가지 않도록 '이 브라우저'에만 저장하고, CSV로 내보내기/불러오기 합니다. */
export function useLocalStore<T>(key: string, initial: T): [T, (v: T | ((cur: T) => T)) => void] {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    const read = () => {
      try {
        const s = localStorage.getItem(key);
        if (s) setValue(JSON.parse(s));
      } catch {
        /* 저장소를 쓸 수 없는 환경이면 메모리에만 유지 */
      }
    };
    read();
    // 같은 화면의 다른 곳에서 저장하면 함께 갱신
    const onChange = (e: Event) => (e as CustomEvent).detail === key && read();
    window.addEventListener("local-store", onChange);
    return () => window.removeEventListener("local-store", onChange);
  }, [key]);
  const update = (v: T | ((cur: T) => T)) =>
    setValue((cur) => {
      const next = typeof v === "function" ? (v as (c: T) => T)(cur) : v;
      try {
        localStorage.setItem(key, JSON.stringify(next));
        setTimeout(() => window.dispatchEvent(new CustomEvent("local-store", { detail: key })), 0);
      } catch {
        /* 무시 */
      }
      return next;
    });
  return [value, update];
}

/* ---------- CSV ---------- */
export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const esc = (s: string | number) => `"${String(s).replaceAll('"', '""')}"`;
  const csv = "﻿" + rows.map((r) => r.map(esc).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** 간단한 CSV 파서 (따옴표 포함) */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  const t = text.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}
