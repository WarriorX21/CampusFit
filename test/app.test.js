import test from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { MongoClient } from "mongodb";
import { createApp } from "../server/app.js";
import { student, listings } from "../server/seed.js";
import {
  draft,
  accepting,
  evidence,
  score,
  gaps,
  suggestions,
} from "../src/domain.js";

test("matching accounts for evidence while eligibility remains independent", () => {
  const j = listings()[0];
  assert.equal(evidence(student, "react"), 100);
  assert.equal(evidence(student, "Git"), 40);
  assert.equal(score(student, j), 80);
  assert.deepEqual(gaps(student, j), []);
  assert.equal(gaps(student, { ...j, cgpa: 9 }).length, 1);
  assert.deepEqual(suggestions("JavaScript, SQL and React."), [
    "React",
    "JavaScript",
    "SQL",
  ]);
  assert.equal(draft(student, j).items[0].title, "Campus Cart");
});
test("applications close at midnight in India or when selection starts", () => {
  const j = { deadline: "2027-01-01" };
  const midnight = Date.parse("2027-01-01T18:30:00Z");
  assert.ok(accepting(j, midnight - 1));
  assert.ok(!accepting(j, midnight));
  assert.ok(!accepting({ ...j, stage: "Assessment" }, midnight - 1));
});
test("campus workflow with real MongoDB", async (t) => {
  const mongo = await MongoMemoryServer.create();

  const client = await MongoClient.connect(mongo.getUri());

  const db = client.db("test");
  const app = await createApp(db);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(async () => {
    server.close();
    await client.close();
    await mongo.stop();
  });
  let cookie = "";
  async function request(path, body, status = 200) {
    const response = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/" + path,
      {
        method: body ? "POST" : "GET",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify(body),
      },
    );
    cookie = response.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    const data = await response.json();
    assert.equal(response.status, status, path + " " + data.error);
    return data;
  }
  const login = (key) => request("login", { key });
  const j = listings()[0],
    resume = draft(student, j);
  await request("profile", { ...student, cgpa: 12 }, 400);
  await request("jobs", j, 403);
  await request("jobs/Pulse/apply", resume, 403);
  await login("company");
  const { id } = await request("jobs", { ...j, company: "Fake" }, 201);
  const path = "jobs/" + id + "/";
  await login("student");
  assert.ok(!(await request("state")).jobs.some((job) => job._id === id));
  await request(path + "apply", resume, 404);
  await login("staff");
  await request(path + "manage", j);
  await request("jobs/Pulse/exception", {
    email: student.email,
    reason: "Approved by recruiter",
  });
  await login("student");
  const pulse = (await request("state")).jobs.find((j) => j._id === "Pulse");
  assert.ok(pulse.exempt);
  assert.equal(pulse.exceptions, undefined);
  await request(path + "notes", { year: 2026, text: "Practice SQL" }, 201);
  assert.equal((await request("state")).notes.length, 0);
  await request(path + "apply", resume, 201);
  await request(path + "apply", resume, 409);
  await request("profile", { ...student, name: "Changed" });
  await login("staff");
  const state = await request("state");
  await request("notes/" + state.notes[0]._id + "/approve", {});
  await login("company");
  const company = await request("state");
  assert.equal(company.apps[0].resume.name, student.name);
  assert.equal(company.apps[0].score, undefined);
  assert.equal(company.apps[0].resume.backlogs, undefined);
  assert.equal(company.apps[0].resume.items[0].tags, undefined);
  assert.ok(company.jobs.every((job) => job.company === "Orbit"));
  assert.equal(await db.collection("applications").countDocuments(), 1);
  await login("student");
  assert.equal((await request("state")).notes.length, 1);
});
