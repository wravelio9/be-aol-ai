import { type Action, type Idea, type IdeaCard, METRICS, type Metrics, type Profile, STATUS, type Status } from "./types.ts";
import { HttpError, makePackage, reviseCard } from "./qwen.ts";

const text = (v: unknown, name: string) => {
  if (typeof v !== "string" || !v.trim()) throw new HttpError(400, `${name} wajib diisi`);
  return v.trim();
};
const strings = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === "string");

// status yang boleh menjalankan tiap aksi; inilah dua titik QC-nya
const ALLOWED: Record<Action["type"], Status[]> = {
  edit: ["review"],
  komentar: Object.keys(STATUS) as Status[],
  revisi: ["review"],
  setujui: ["review"],
  tolak: ["review"],
  jalurAI: ["disetujui"],
  jalurManual: ["disetujui"],
  revisiPaket: ["qc_konten"],
  setujuiPaket: ["qc_konten"],
  tugas: ["produksi"],
  selesai: ["produksi"],
  jadwal: ["disetujui", "qc_konten", "produksi", "final"],
  tautkan: ["final"],
  metrik: ["tayang"],
};

function checkCard(c: any, old: IdeaCard): IdeaCard {
  const fields = ["judul", "hook", "format", "konsep", "audio"] as const;
  if (!c || fields.some((f) => typeof c[f] !== "string") || !strings(c.outline) || !strings(c.hashtag) || !c.judul.trim())
    throw new HttpError(400, "Isi kartu ide tidak valid");
  const { judul, hook, format, konsep, audio, outline, hashtag } = c;
  return { ...old, judul, hook, format, konsep, audio, outline, hashtag };
}

function checkPostUrl(v: unknown) {
  const raw = text(v, "URL postingan");
  let url: URL | undefined;
  try {
    url = new URL(raw);
  } catch {}
  if (url?.protocol !== "https:" || !/(^|\.)(tiktok|instagram)\.com$/.test(url.hostname))
    throw new HttpError(400, "Harus URL https dari TikTok atau Instagram");
  return url.href;
}

/** Mengembalikan ide baru; tidak mengubah `idea` yang masuk. */
export async function apply(idea: Idea, a: Action, profile: Profile): Promise<Idea> {
  if (!a || !Object.hasOwn(ALLOWED, a.type)) throw new HttpError(400, "Aksi tidak dikenal");
  if (!ALLOWED[a.type].includes(idea.status)) throw new HttpError(409, `Aksi tidak bisa dilakukan saat status "${STATUS[idea.status]}"`);

  const next = structuredClone(idea);
  const log = (aksi: string) => next.riwayat.push({ waktu: new Date().toISOString(), aksi });

  switch (a.type) {
    case "edit":
      next.card = checkCard(a.card, idea.card);
      log("Ide diedit manual");
      break;
    case "komentar":
      next.komentar.push(text(a.teks, "Komentar"));
      break;
    case "revisi": {
      const catatan = text(a.catatan, "Catatan revisi");
      next.card = await reviseCard(profile, idea.card, catatan);
      log(`Direvisi AI: ${catatan}`);
      break;
    }
    case "setujui":
      next.status = "disetujui";
      log("Ide disetujui (QC 1)");
      break;
    case "tolak": {
      const alasan = text(a.alasan, "Alasan penolakan");
      next.status = "ditolak";
      log(`Ide ditolak: ${alasan}`);
      break;
    }
    case "jalurAI":
      next.paket = await makePackage(profile, idea.card);
      next.status = "qc_konten";
      log("Paket konten dibuat AI");
      break;
    case "jalurManual":
      next.tugas = { pelaksana: text(a.pelaksana, "Pelaksana"), checklist: ["Siapkan naskah", "Rekam / buat aset", "Edit"].map((teks) => ({ teks, selesai: false })), linkFile: "" };
      next.status = "produksi";
      log(`Ditugaskan ke ${next.tugas.pelaksana}`);
      break;
    case "revisiPaket": {
      const catatan = text(a.catatan, "Catatan revisi");
      next.paket = await makePackage(profile, idea.card, idea.paket, catatan);
      log(`Paket direvisi AI: ${catatan}`);
      break;
    }
    case "setujuiPaket":
      next.status = "final";
      log("Konten AI disetujui (QC 2)");
      break;
    case "tugas": {
      const t = a.tugas;
      if (!t || typeof t.pelaksana !== "string" || typeof t.linkFile !== "string" || !Array.isArray(t.checklist) || !t.checklist.every((c) => typeof c?.teks === "string" && typeof c.selesai === "boolean"))
        throw new HttpError(400, "Data tugas tidak valid");
      if (t.linkFile && !/^https?:\/\//.test(t.linkFile)) throw new HttpError(400, "Link file harus diawali http:// atau https://");
      next.tugas = { pelaksana: t.pelaksana, linkFile: t.linkFile, checklist: t.checklist.map(({ teks, selesai }) => ({ teks, selesai })) };
      break;
    }
    case "selesai":
      next.status = "final";
      log("Produksi manual selesai");
      break;
    case "jadwal":
      if (typeof a.tanggal !== "string" || !/^(\d{4}-\d{2}-\d{2})?$/.test(a.tanggal)) throw new HttpError(400, "Tanggal tidak valid");
      next.tanggal = a.tanggal;
      break;
    case "tautkan":
      next.postUrl = checkPostUrl(a.url);
      next.status = "tayang";
      log("Ditautkan ke postingan asli");
      break;
    case "metrik": {
      const keys = Object.keys(METRICS) as (keyof Metrics)[];
      if (!a.metrik || !keys.every((k) => Number.isFinite(a.metrik[k]) && a.metrik[k] >= 0)) throw new HttpError(400, "Metrik harus angka 0 atau lebih");
      next.metrik = Object.fromEntries(keys.map((k) => [k, a.metrik[k]])) as Metrics;
      log("Metrik diperbarui");
      break;
    }
  }
  return next;
}
