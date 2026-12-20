// 팀 공유 저장소 (Vercel Storage → Upstash Redis, 무료)
// Vercel에서 Upstash Redis를 프로젝트에 연결하면 KV_REST_API_URL / KV_REST_API_TOKEN
// (또는 UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN) 환경변수가 자동으로 생깁니다.
// 사이트 전체가 SITE_PASSWORD로 잠겨 있으므로, 이 저장소 API도 암호를 아는 사람만 씁니다.

const url = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const token = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
export const storeReady = () => !!(url() && token());

async function cmd<T = unknown>(...args: (string | number)[]): Promise<T> {
  const res = await fetch(url(), {
    method: "POST",
    headers: { authorization: `Bearer ${token()}`, "content-type": "application/json" },
    body: JSON.stringify(args),
    cache: "no-store",
  });
  const j = await res.json();
  if (!res.ok || j.error) throw new Error(j.error ?? `저장소 오류 (HTTP ${res.status})`);
  return j.result as T;
}

/** 해시(이름 → { id: JSON }) 단위로 기록을 다룸 */
export async function hgetAll<T>(name: string): Promise<T[]> {
  const flat = await cmd<string[]>("HGETALL", name);
  const out: T[] = [];
  for (let i = 1; i < (flat?.length ?? 0); i += 2) {
    try {
      out.push(JSON.parse(flat[i]));
    } catch {
      /* 깨진 값은 건너뜀 */
    }
  }
  return out;
}
export const hset = (name: string, id: string, value: unknown) => cmd("HSET", name, id, JSON.stringify(value));
export const hdel = (name: string, id: string) => cmd("HDEL", name, id);
export const hget = async <T>(name: string, id: string): Promise<T | null> => {
  const v = await cmd<string | null>("HGET", name, id);
  return v ? (JSON.parse(v) as T) : null;
};
