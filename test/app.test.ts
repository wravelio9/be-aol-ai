// Alur penuh lewat HTTP dengan Qwen tiruan (tidak memakai kuota / API key asli).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { createApp } from "../src/app.ts";
import { openStore } from "../src/store.ts";

const card = { judul: "Ide A", hook: "h", format: "video", konsep: "k", outline: ["1"], audio: "a", hashtag: ["#x"], bukti: "b", sumber: ["https://ok.test/1", "javascript:alert(1)", "https://karangan.test"], skor: 250, effort: "?" };
const sent: any[] = [];

const fake = createServer(async (req, res) => {
  let raw = "";
  for await (const c of req) raw += c;
  const body = JSON.parse(raw);
  sent.push(body);
  const answer = body.tools
    ? { trends: [{ nama: "Tren 1", platform: "TikTok", alasan: "naik", sumber: ["https://ok.test/1", "https://karangan.test"] }] }
    : body.input.includes("ide konten berbeda")
      ? { ideas: [card, card] }
      : body.input.includes("paket konten")
        ? { naskah: "n", shotList: ["s"], caption: "c", hashtag: ["#x"], teksThumbnail: "t" }
        : { ...card, judul: "Ide revisi" };
  res.setHeader("Content-Type", "application/json");
  res.end(
    JSON.stringify({
      output: [
        { type: "web_search_call", action: { sources: [{ type: "url", url: "https://ok.test/1" }] } },
        { type: "message", content: [{ type: "output_text", text: "```json\n" + JSON.stringify(answer) + "\n```" }] },
      ],
    }),
  );
});

let server: Server;
let base: string;
const listen = (s: Server) => new Promise<number>((ok) => s.listen(0, "127.0.0.1", () => ok((s.address() as AddressInfo).port)));

before(async () => {
  process.env.QWEN_API_KEY = "test";
  process.env.QWEN_BASE_URL = `http://127.0.0.1:${await listen(fake)}`;
  server = createServer(createApp(openStore(":memory:")));
  base = `http://127.0.0.1:${await listen(server)}`;
});
after(() => {
  fake.close();
  server.close();
});

async function call(path: string, body?: unknown, method = "POST") {
  const res = await fetch(base + path, body === undefined ? {} : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as any };
}
const act = (id: number, a: object) => call(`/api/ideas/${id}/actions`, a);

test("alur riset -> ide -> dua QC -> tayang -> statistik", async () => {
  assert.equal((await call("/api/research", { topik: "kopi" })).status, 400, "profil wajib dulu");
  await call("/api/profile", { niche: "kopi" }, "PUT");
  const research = (await call("/api/research", { topik: "kopi", hari: 30 })).body;
  assert.deepEqual(research.trends[0].sumber, ["https://ok.test/1"], "URL karangan dibuang");

  const ideas = (await call(`/api/research/${research.id}/ideas`, {})).body;
  assert.equal(ideas.length, 2);
  assert.deepEqual(ideas[0].card.sumber, ["https://ok.test/1"]);
  assert.equal(ideas[0].card.skor, 100);
  assert.equal(ideas[0].card.effort, "sedang");
  const [a, b] = ideas.map((i: any) => i.id);

  assert.equal((await act(a, { type: "jalurAI" })).status, 409, "belum lolos QC 1");
  assert.equal((await act(a, { type: "revisi", catatan: "" })).status, 400);
  assert.equal((await act(a, { type: "revisi", catatan: "lebih lucu" })).body.card.judul, "Ide revisi");
  await act(a, { type: "setujui" });
  assert.equal((await act(a, { type: "jalurAI" })).body.status, "qc_konten");
  assert.equal((await act(a, { type: "tautkan", url: "https://tiktok.com/v/1" })).status, 409, "belum lolos QC 2");
  assert.equal((await act(a, { type: "setujuiPaket" })).body.status, "final");
  assert.equal((await act(a, { type: "tautkan", url: "https://eviltiktok.com/v/1" })).status, 400);
  assert.equal((await act(a, { type: "tautkan", url: "https://www.tiktok.com/@x/video/1" })).body.status, "tayang");
  const metrik = { views: 10, likes: 1, komentar: 0, share: 0, save: 0, reach: 8, watchTime: 3.5 };
  assert.equal((await act(a, { type: "metrik", metrik: { ...metrik, views: -1 } })).status, 400);
  assert.equal((await act(a, { type: "metrik", metrik })).body.metrik.views, 10);

  assert.equal((await act(b, { type: "tolak", alasan: "basi" })).body.status, "ditolak");
  assert.equal((await act(b, { type: "setujui" })).status, 409);
  assert.equal((await act(b, { type: "constructor" })).status, 400);
});

test("jalur manual dan penjagaan permintaan", async () => {
  const research = (await call("/api/research", { topik: "teh" })).body;
  const [{ id }] = (await call(`/api/research/${research.id}/ideas`, {})).body;
  await act(id, { type: "setujui" });
  const task = (await act(id, { type: "jalurManual", pelaksana: "Sari" })).body.tugas;
  assert.equal((await act(id, { type: "tugas", tugas: { ...task, linkFile: "javascript:alert(1)" } })).status, 400);
  assert.equal((await act(id, { type: "selesai" })).body.status, "final");

  const form = await fetch(`${base}/api/ideas/${id}/actions`, { method: "POST", body: new URLSearchParams({ type: "setujui" }) });
  assert.equal(form.status, 415);
});

test("types.ts di BE dan FE harus sama", () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8").replaceAll("\r", "");
  assert.equal(read("../src/types.ts"), read("../../FE/src/types.ts"));
});
