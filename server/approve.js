import { MongoClient } from "mongodb";
import { z } from "zod";
const email = z.email().parse(process.argv[2]?.trim().toLowerCase());
if (!process.env.MONGODB_URI) throw Error("Set MONGODB_URI first");
const client = await MongoClient.connect(process.env.MONGODB_URI);
try {
  const result = await client
    .db("campusfit")
    .collection("users")
    .updateOne(
      { email, role: "staff", pending: true },
      { $set: { pending: false } },
    );
  if (!result.modifiedCount)
    throw Error("No pending staff registration for this address");
  console.log("Staff account approved");
} finally {
  await client.close();
}
