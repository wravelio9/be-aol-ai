export interface Profile {
  niche: string;
  audiens: string;
  tone: string;
  pilar: string;
  bahasa: string;
  kataTerlarang: string; // dipisah koma
  kompetitor: string; // dipisah koma
}

export interface Trend {
  nama: string;
  platform: string;
  alasan: string;
  sumber: string[];
}

export interface Research {
  id: number;
  topik: string;
  negara: string;
  hari: 7 | 30;
  manual: string;
  trends: Trend[];
  dibuat: string;
}

export interface IdeaCard {
  judul: string;
  hook: string;
  format: string;
  konsep: string;
  outline: string[];
  audio: string;
  hashtag: string[];
  bukti: string;
  sumber: string[];
  skor: number;
  effort: "rendah" | "sedang" | "tinggi";
}

export interface ContentPackage {
  naskah: string;
  shotList: string[];
  caption: string;
  hashtag: string[];
  teksThumbnail: string;
}

export const STATUS = {
  review: "Menunggu review",
  disetujui: "Disetujui",
  qc_konten: "QC konten AI",
  produksi: "Dikerjakan manual",
  final: "Final",
  tayang: "Tayang",
  ditolak: "Ditolak",
} as const;
export type Status = keyof typeof STATUS;

export const METRICS = {
  views: "Views",
  likes: "Likes",
  komentar: "Komentar",
  share: "Share",
  save: "Save",
  reach: "Reach",
  watchTime: "Rata-rata tonton (dtk)",
} as const;
export type Metrics = Record<keyof typeof METRICS, number>;

export interface Task {
  pelaksana: string;
  checklist: { teks: string; selesai: boolean }[];
  linkFile: string;
}

export interface Idea {
  id: number;
  researchId: number;
  status: Status;
  card: IdeaCard;
  komentar: string[];
  riwayat: { waktu: string; aksi: string }[];
  tanggal: string; // tenggat / jadwal tayang, YYYY-MM-DD
  paket?: ContentPackage;
  tugas?: Task;
  postUrl?: string;
  metrik?: Metrics;
}

export type Action =
  | { type: "edit"; card: IdeaCard }
  | { type: "komentar"; teks: string }
  | { type: "revisi"; catatan: string }
  | { type: "setujui" }
  | { type: "tolak"; alasan: string }
  | { type: "jalurAI" }
  | { type: "jalurManual"; pelaksana: string }
  | { type: "revisiPaket"; catatan: string }
  | { type: "setujuiPaket" }
  | { type: "tugas"; tugas: Task }
  | { type: "selesai" }
  | { type: "jadwal"; tanggal: string }
  | { type: "tautkan"; url: string }
  | { type: "metrik"; metrik: Metrics };
