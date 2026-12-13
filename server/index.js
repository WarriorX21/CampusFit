import { MongoClient } from "mongodb";
import { mkdir } from "node:fs/promises";
import { createApp } from "./app.js";

const { MONGODB_URI, ADMIN_KEY, PORT = 3000 } = process.env;
let local;
if (!MONGODB_URI) {
  const { MongoMemoryServer } = await import("mongodb-memory-server-core");
  await mkdir(".data", { recursive: true });
  local = await MongoMemoryServer.create({
    instance: { dbPath: ".data", storageEngine: "wiredTiger" },
  });
}
const client = await MongoClient.connect(MONGODB_URI || local.getUri(), {
  serverSelectionTimeoutMS: 8000,
});
const app = await createApp(
  client.db(ADMIN_KEY ? "campusfit" : "campusfit_demo"),
  { demo: !ADMIN_KEY, adminKey: ADMIN_KEY },
);
const server = app.listen(Number(PORT), "127.0.0.1", () =>
  console.log("CampusFit at http://127.0.0.1:" + PORT),
);
async function stop() {
  server.close();
  await client.close();
  await local?.stop({ doCleanup: false });
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
