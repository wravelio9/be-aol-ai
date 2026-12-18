import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Idea, Profile, Research } from "./types.ts";
import { HttpError } from "./qwen.ts";

export function openStore(file: string) {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE IF NOT EXISTS profile (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS research (id INTEGER PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS idea (id INTEGER PRIMARY KEY, data TEXT NOT NULL);
  `);
  const insert = <T>(table: "research" | "idea", value: Omit<T, "id">) => {
    const { lastInsertRowid } = db.prepare(`INSERT INTO ${table} (data) VALUES (?)`).run(JSON.stringify(value));
    return { ...value, id: Number(lastInsertRowid) } as T;
  };
  const read = <T>(row: any) => ({ ...JSON.parse(row.data), id: row.id }) as T;
  const get = <T>(table: "research" | "idea", id: number) => {
    const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id);
    if (!row) throw new HttpError(404, "Data tidak ditemukan");
    return read<T>(row);
  };

  return {
    profile(): Profile | null {
      const row = db.prepare("SELECT data FROM profile WHERE id = 1").get() as { data: string } | undefined;
      return row ? JSON.parse(row.data) : null;
    },
    saveProfile(p: Profile) {
      db.prepare("INSERT INTO profile (id, data) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data").run(JSON.stringify(p));
    },
    addResearch: (r: Omit<Research, "id">) => insert<Research>("research", r),
    research: (id: number) => get<Research>("research", id),
    addIdea: (i: Omit<Idea, "id">) => insert<Idea>("idea", i),
    idea: (id: number) => get<Idea>("idea", id),
    ideas: () => db.prepare("SELECT * FROM idea ORDER BY id DESC").all().map((r) => read<Idea>(r)),
    saveIdea(i: Idea) {
      db.prepare("UPDATE idea SET data = ? WHERE id = ?").run(JSON.stringify(i), i.id);
    },
  };
}
export type Store = ReturnType<typeof openStore>;
