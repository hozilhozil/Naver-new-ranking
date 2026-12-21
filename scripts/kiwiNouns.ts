// 트렌드 문구를 '명사'로만 만들기 위한 한국어 형태소 분석기(Kiwi) 연결.
// 수집 스크립트(GitHub Actions)에서만 씁니다. 모델(약 100MB)은 실행할 때 내려받아 /tmp에 두며 저장소에는 올리지 않습니다.
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";

const VER = "0.26.0";
const DIR = process.env.KIWI_DIR || "/tmp/kiwi-model";
const MODEL = path.join(DIR, "models/cong/base");

const NOUN = new Set(["NNG", "NNP", "SL", "SH", "XPN"]);

async function ensureModel() {
  if (fs.existsSync(path.join(MODEL, "default.dict"))) return;
  fs.mkdirSync(DIR, { recursive: true });
  const url = `https://github.com/bab2min/Kiwi/releases/download/v${VER}/kiwi_model_v${VER}_base.tgz`;
  console.log(`형태소 모델 내려받는 중… ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`모델 다운로드 실패 HTTP ${res.status}`);
  const tgz = path.join(DIR, "model.tgz");
  fs.writeFileSync(tgz, Buffer.from(await res.arrayBuffer()));
  execFileSync("tar", ["xzf", tgz, "-C", DIR]);
  fs.unlinkSync(tgz);
}

/** 어절 하나 → 앞쪽 명사 덩어리 (없으면 null). 예: '집주인들'→'집주인', '일본서'→'일본', '갔다'·'우르르'·'쏟아진'→null */
export async function loadNounizer(): Promise<(eojeol: string) => string | null> {
  await ensureModel();
  const { KiwiBuilder } = await import("kiwi-nlp");
  const wasm = path.join(process.cwd(), "node_modules/kiwi-nlp/dist/kiwi-wasm.wasm");
  const modelFiles: Record<string, Uint8Array> = {};
  for (const f of fs.readdirSync(MODEL)) modelFiles[f] = new Uint8Array(fs.readFileSync(path.join(MODEL, f)));
  const builder = await KiwiBuilder.create(wasm);
  const kiwi = await builder.build({ modelFiles, modelType: "cong" } as Parameters<typeof builder.build>[0]);
  const cache = new Map<string, string | null>();
  console.log("형태소 분석기 준비 완료 — 트렌드 문구는 명사만 씁니다.");
  return (eojeol: string) => {
    if (cache.has(eojeol)) return cache.get(eojeol)!;
    let out = "";
    for (const t of kiwi.analyze(eojeol).tokens) {
      if (NOUN.has(t.tag)) out += t.tag === "SL" ? t.str.toUpperCase() : t.str;
      else if (t.tag === "XSN" && out) {
        if (t.str !== "들") out += t.str; // '-율·-족·-권'은 붙이고, 복수 '-들'만 뗌
      }
      else break; // 조사·어미·동사·부사가 나오면 그 앞까지만
    }
    const v = /^[A-Z0-9&.+-]+$/.test(out) ? (out.length >= 2 ? out : null) : out.length >= 2 ? out : null;
    cache.set(eojeol, v);
    return v;
  };
}
