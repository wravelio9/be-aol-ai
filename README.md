# Racik BE

API Express + TypeScript + SQLite bawaan Node. Butuh Node 24+.

## Menjalankan

```bash
npm install
cp .env.example .env   # isi QWEN_API_KEY
npm run dev            # http://localhost:3001, restart otomatis (atau npm start)
```

`npm test` memakai Qwen tiruan (tidak butuh API key). `npm run typecheck` cek tipe.

## Environment

| Variabel | Wajib | Default | Keterangan |
| --- | --- | --- | --- |
| `QWEN_API_KEY` | ya | - | API key Model Studio |
| `QWEN_BASE_URL` | tidak | `https://dashscope-intl.aliyuncs.com/compatible-mode/v1` | Base URL Responses API |
| `QWEN_MODEL` | tidak | `qwen3.6-flash` | Harus mendukung `web_search` |
| `PORT` | tidak | `3001` | Port API |

## Endpoint

| Method | Path | Fungsi |
| --- | --- | --- |
| GET, PUT | `/api/profile` | Brand profile |
| POST | `/api/research` | Riset tren |
| POST | `/api/research/:id/ideas` | Susun 5–10 kartu ide |
| GET | `/api/ideas` | Semua ide |
| POST | `/api/ideas/:id/actions` | Review, eksekusi, jadwal, tautan, metrik (lihat `Action` di `src/types.ts`) |

Selain GET, permintaan harus `Content-Type: application/json`.

Data ada di `data/racik.db`. Tidak ada login: server hanya listen di localhost, jangan dibuka ke internet.

`src/types.ts` harus sama persis dengan `../FE/src/types.ts` (dicek oleh `npm test`).
