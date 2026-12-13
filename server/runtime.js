import { MongoClient } from "mongodb";
import { createApp } from "./app.js";

export async function connectApp(uri, secret, production) {
  if (production && (!uri || !secret))
    throw new Error("Production requires MONGODB_URI and SESSION_SECRET");
  if (
    secret &&
    (secret.length < 32 || secret.length > 120 || secret.trim() !== secret)
  )
    throw new Error(
      "Use a 32–120 character SESSION_SECRET without surrounding spaces",
    );

  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 8000,
    maxPoolSize: 10,
  });
  try {
    await client.connect();
    const app = await createApp(
      client.db(secret ? "campusfit" : "campusfit_demo"),
      {
        demo: !secret,
        secret,
        production,
      },
    );
    return { client, app };
  } catch (error) {
    await client.close();
    throw error;
  }
}
