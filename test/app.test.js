import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { testDatabase } from "./database.js";
import { createApp } from "../server/app.js";
import { connectApp } from "../server/runtime.js";
import { student, listings } from "../server/seed.js";
import {
  draft,
  accepting,
  evidence,
  score,
  gaps,
  suggestions,
} from "../src/domain.js";

test("production cannot fall back to demo mode", async () => {
  await assert.rejects(
    connectApp(undefined, "a".repeat(64), true),
    /MONGODB_URI/,
  );
  await assert.rejects(
    connectApp("mongodb://localhost", undefined, true),
    /SESSION_SECRET/,
  );
  await assert.rejects(
    connectApp("mongodb://localhost", "short", true),
    /SESSION_SECRET/,
  );
});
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
async function start(t, options) {
  const { db, close } = await testDatabase();
  const app = await createApp(db, options);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(async () => {
    server.close();
    await close();
  });
  let cookie = "";
  const health = await fetch(
    "http://127.0.0.1:" + server.address().port + "/health",
  );
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { ok: true });
  async function request(path, body, status = 200) {
    const response = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/" + path,
      {
        method: body ? "POST" : "GET",
        headers: {
          cookie,
          "content-type": "application/json",
          "x-forwarded-proto": "https",
        },
        body: JSON.stringify(body),
      },
    );
    const setCookie = response.headers.get("set-cookie");
    if (path === "login" && status === 200)
      assert.match(
        setCookie,
        options?.demo === false ? /^campusfit\.sid=/ : /^campusfit\.demo\.sid=/,
      );
    if (options?.production && path === "login" && status === 200) {
      assert.match(setCookie, /; Secure/);
      assert.match(setCookie, /; HttpOnly/);
    }
    cookie = setCookie?.split(";")[0] ?? cookie;
    const data = await response.json();
    assert.equal(response.status, status, path + " " + data.error);
    return data;
  }
  return { db, request, login: (demoRole) => request("login", { demoRole }) };
}
test("registration and placement season enrollment", async (t) => {
  const { db, request } = await start(t, {
    demo: false,
    production: true,
    secret: randomBytes(32).toString("hex"),
  });
  const staff = {
    role: "staff",
    name: "Staff",
    email: "staff@muj.manipal.edu",
    password: "campus-test-123",
  };
  const person = {
    ...staff,
    role: "student",
    name: student.name,
    email: student.email,
  };
  await request("login", { demoRole: "staff" }, 400);
  await request("register", { ...staff, email: "fake@example.com" }, 400);
  await request("register", { ...staff, role: "company" }, 400);
  await request("register", staff, 201);
  await request("login", staff, 403);
  await db
    .collection("users")
    .updateOne({ email: staff.email }, { $set: { pending: false } });
  await request("login", staff);
  const j = listings()[0];
  const { id } = await request("jobs", j, 201);
  await request("seasons", { year: 2027, name: "Campus" }, 201);
  await request("seasons", { year: 2027, name: "Campus" }, 409);
  await request("logout", {});
  await request("register", person, 201);
  await request(
    "register",
    { ...person, email: person.email.toUpperCase() },
    409,
  );
  await request("login", { ...person, password: "bad-password" }, 401);
  await request("login", person);
  await request("profile", student);
  await request("seasons", { year: 2027, name: "Bad" }, 403);
  const path = "jobs/" + id + "/apply";
  await request(path, draft(student, j), 403);
  await request("enroll", { year: 2026 }, 403);
  await request("enroll", { year: 2027 });
  await request("enroll", { year: 2027 });
  await request(path, draft(student, j), 201);
  await request("login", staff);
  assert.equal((await request("state")).seasons[0].count, 1);
});
test("campus workflow with real MongoDB", async (t) => {
  const { db, request, login } = await start(t);
  await login("student");
  const j = listings()[0],
    resume = draft(student, j);
  await request("profile", { ...student, cgpa: 12 }, 400);
  await request("jobs", j, 403);
  await request("jobs/Pulse/apply", resume, 403);
  await request("login", { demoRole: "company" }, 400);
  await login("staff");
  const { id } = await request("jobs", { ...j, company: "Fake" }, 201);
  const path = "jobs/" + id + "/";
  await login("student");
  assert.ok((await request("state")).jobs.some((job) => job._id === id));
  await login("staff");
  await request(path + "manage", j);
  await request("jobs/Pulse/exception", {}, 404);
  await db
    .collection("jobs")
    .updateOne(
      { _id: "Pulse" },
      { $set: { exceptions: [{ student: "student" }], exempt: true } },
    );
  await login("student");
  await request("jobs/Pulse/apply", resume, 403);
  await request(path + "notes", { year: 2026, text: "Practice SQL" }, 201);
  assert.equal((await request("state")).notes.length, 0);
  await request(path + "apply", resume, 201);
  await request(path + "apply", resume, 409);
  await request("profile", { ...student, name: "Changed" });
  await login("staff");
  const state = await request("state");
  await request("notes/" + state.notes[0]._id + "/approve", {});

  assert.equal(state.apps[0].resume.name, student.name);
  assert.equal(state.apps[0].score, undefined);
  assert.equal(state.apps[0].resume.backlogs, undefined);
  assert.equal(state.apps[0].resume.items[0].tags, undefined);

  assert.equal(await db.collection("applications").countDocuments(), 1);
  await login("student");
  assert.equal((await request("state")).notes.length, 1);
});
