import { fileURLToPath } from "node:url";
import { createApp } from "./app.ts";
import { openStore } from "./store.ts";

const store = openStore(fileURLToPath(new URL("../data/racik.db", import.meta.url)));
const port = Number(process.env.PORT) || 3001;
// shortcut: tanpa login, jadi hanya listen di localhost; tambah auth sebelum dibuka ke jaringan
createApp(store).listen(port, "127.0.0.1", (err) => {
  if (err) throw err;
  console.log(`Racik di http://localhost:${port}`);
});
