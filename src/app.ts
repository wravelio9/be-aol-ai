import express, { type NextFunction, type Request, type Response } from "express";
import type { Idea, Profile } from "./types.ts";
import { HttpError, makeIdeas, researchTrends } from "./qwen.ts";
import type { Store } from "./store.ts";
import { apply } from "./workflow.ts";

const PROFILE_KEYS = ["niche", "audiens", "tone", "pilar", "bahasa", "kataTerlarang", "kompetitor"] as const;

export function createApp(store: Store) {
  const app = express();
  // Belum ada login: hanya terima permintaan untuk localhost (cegah DNS rebinding),
  // dan tulis hanya lewat JSON (form lintas-situs tidak bisa mengirimnya tanpa preflight).
  app.use((req, _res, next) => {
    if (!["localhost", "127.0.0.1"].includes(req.hostname)) throw new HttpError(403, "Host tidak diizinkan");
    if (req.method !== "GET" && !req.is("application/json")) throw new HttpError(415, "Gunakan application/json");
    next();
  });
  app.use(express.json({ limit: "100kb" }));

  const profile = () => {
    const p = store.profile();
    if (!p) throw new HttpError(400, "Isi brand profile dulu");
    return p;
  };

  app.get("/api/profile", (_req, res) => {
    res.json(store.profile());
  });
  app.put("/api/profile", (req, res) => {
    const p = Object.fromEntries(PROFILE_KEYS.map((k) => [k, String(req.body?.[k] ?? "").trim()])) as unknown as Profile;
    if (!p.niche) throw new HttpError(400, "Niche wajib diisi");
    store.saveProfile(p);
    res.json(p);
  });

  // dua langkah terpisah supaya UI bisa menampilkan progres
  app.post("/api/research", async (req, res) => {
    const topik = String(req.body?.topik ?? "").trim();
    if (!topik) throw new HttpError(400, "Topik wajib diisi");
    const input = {
      topik,
      negara: String(req.body.negara || "Indonesia"),
      hari: req.body.hari === 30 ? (30 as const) : (7 as const),
      manual: String(req.body.manual ?? ""),
    };
    const trends = await researchTrends(profile(), input);
    res.json(store.addResearch({ ...input, trends, dibuat: new Date().toISOString() }));
  });
  app.post("/api/research/:id/ideas", async (req, res) => {
    const research = store.research(Number(req.params.id));
    const cards = await makeIdeas(profile(), research);
    const waktu = new Date().toISOString();
    res.json(
      cards.map((card) =>
        store.addIdea({ researchId: research.id, status: "review", card, komentar: [], tanggal: "", riwayat: [{ waktu, aksi: "Draft AI dibuat" }] }),
      ),
    );
  });

  app.get("/api/ideas", (_req, res) => {
    res.json(store.ideas());
  });
  // satu aksi per ide pada satu waktu: aksi AI bisa lama dan tidak boleh saling menimpa
  const busy = new Set<number>();
  app.post("/api/ideas/:id/actions", async (req, res) => {
    const id = Number(req.params.id);
    const idea: Idea = store.idea(id);
    if (busy.has(id)) throw new HttpError(409, "Ide ini sedang diproses, tunggu sebentar");
    busy.add(id);
    try {
      const next = await apply(idea, req.body, profile());
      store.saveIdea(next);
      res.json(next);
    } finally {
      busy.delete(id);
    }
  });

  app.use("/api", () => {
    throw new HttpError(404, "Endpoint tidak ada");
  });

  app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status ?? 500;
    if (status === 500) console.error(err);
    res.status(status).json({ error: status === 500 ? "Kesalahan server" : err.message });
  });
  return app;
}
