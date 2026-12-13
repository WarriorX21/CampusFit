import { randomUUID } from "node:crypto";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { MongoClient } from "mongodb";

export async function testDatabase() {
  const uri = process.env.TEST_MONGODB_URI;
  const local = uri ? null : await MongoMemoryServer.create();
  const client = await MongoClient.connect(uri || local.getUri(), {
    serverSelectionTimeoutMS: 5000,
  });
  const db = client.db("campusfit_test_" + randomUUID());
  return {
    db,
    async close() {
      try {
        if (uri) await db.dropDatabase();
      } finally {
        await client.close();
        await local?.stop();
      }
    },
  };
}
