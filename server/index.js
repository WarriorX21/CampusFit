import { connectApp } from "./runtime.js";
import { mkdir } from "node:fs/promises";

const { MONGODB_URI, SESSION_SECRET, PORT = 3000 } = process.env;
const production = process.env.NODE_ENV === "production";
const host = production ? "0.0.0.0" : "127.0.0.1";
let local;
if (!production && !MONGODB_URI) {
  const { MongoMemoryServer } = await import("mongodb-memory-server-core");
  await mkdir(".data", { recursive: true });
  local = await MongoMemoryServer.create({
    instance: { dbPath: ".data", storageEngine: "wiredTiger" },
  });
}
const { client, app } = await connectApp(
  MONGODB_URI || local?.getUri(),
  SESSION_SECRET,
  production,
);
const server = app.listen(Number(PORT), host, () =>
  console.log(
    `CampusFit listening on ${host}:${PORT} using ${MONGODB_URI ? "configured" : "embedded"} MongoDB`,
  ),
);
async function stop() {
  await new Promise((resolve) => server.close(resolve));
  await client.close();
  await local?.stop({ doCleanup: false });
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
