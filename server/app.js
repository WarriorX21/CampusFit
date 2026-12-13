import express from "express";
import session from "express-session";
import { MongoStore } from "connect-mongo";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { z } from "zod";
import {
  accepting,
  stages,
  sections,
  gaps,
  contains,
  unique,
} from "../src/domain.js";
import { student, listings } from "./seed.js";

const line = z.string().trim().min(1).max(120);
const note = z.string().trim().max(2500);
const tags = z.array(line.max(45)).max(60).transform(unique);
const cgpa = z.number().min(0).max(10),
  count = z.int().min(0).max(50),
  year = z.int().min(2000).max(2100);
const item = z.object({
  section: z.enum(sections),
  title: line,
  text: note.min(1).max(480),
  tags,
  outcome: note.max(200),
  link: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(300)]),
});
const profile = z.object({
  name: line,
  email: z.email(),
  college: line,
  branch: line,
  year,
  cgpa,
  backlogs: count,
  skills: tags,
  items: z.array(item).max(100),
});
const job = z.object({
  company: line,
  title: line,
  location: line,
  type: line,
  pay: line,
  deadline: z.iso.date(),
  required: tags,
  preferred: tags,
  description: note.min(1),
  cgpa,
  branches: tags,
  year,
  backlogs: count,
});
const hash = (s) => createHash("sha256").update(s).digest("hex");
function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export async function createApp(
  db,
  { demo = true, secret = randomBytes(32).toString("hex"), adminKey } = {},
) {
  const app = express(),
    jobs = db.collection("jobs"),
    users = db.collection("users"),
    applications = db.collection("applications"),
    notes = db.collection("notes");
  await applications.createIndex({ job: 1, student: 1 }, { unique: true });
  if (demo) {
    for (const [id, role, name] of [
      ["student", "student", "Aarav Shah"],
      ["staff", "staff", "Placement cell"],
      ["company", "company", "Orbit"],
    ]) {
      await users.updateOne(
        { _id: id },
        {
          $setOnInsert: {
            role,
            name,
            ...(role === "student" ? { profile: student } : {}),
          },
        },
        { upsert: true },
      );
    }
    for (const j of listings())
      await jobs.updateOne(
        { _id: j.company },
        { $setOnInsert: j },
        { upsert: true },
      );
  } else {
    check(adminKey?.length >= 32, "Set ADMIN_KEY to at least 32 characters");
    await users.updateOne(
      { _id: "staff" },
      {
        $set: { name: "Placement cell", role: "staff", token: hash(adminKey) },
      },
      { upsert: true },
    );
  }
  app.use(express.static("dist"));
  app.use(
    "/api",
    express.json({ limit: "240kb" }),
    session({
      secret,
      resave: false,
      saveUninitialized: false,
      store: MongoStore.create({ client: db.client, dbName: db.databaseName }),
      cookie: { sameSite: "strict", maxAge: 86400000 },
    }),
  );
  app.use("/api", async (req, res, next) => {
    if (req.method === "POST")
      check(req.is("application/json"), "Expected JSON", 415);
    req.user = await users.findOne({
      _id: req.session.uid ?? (demo ? "student" : ""),
    });
    next();
  });
  app.post("/api/login", async (req, res) => {
    const key = line.parse(req.body.key);
    const user = await users.findOne(
      demo && ["student", "staff", "company"].includes(key)
        ? { _id: key }
        : { token: hash(key) },
    );
    check(user, "Invalid access key", 401);
    req.session.uid = user._id;
    res.json({ ok: true });
  });
  app.post("/api/logout", (req, res) =>
    req.session.destroy(() => res.json({ ok: true })),
  );
  app.get("/api/state", async ({ user: u }, res) => {
    if (!u) return res.json({ demo });
    const staff = u.role === "staff",
      student = u.role === "student";
    const feed = await jobs
      .find(staff ? {} : student ? { published: true } : { company: u.name })
      .toArray();
    const apps = await applications
      .find(
        student ? { student: u._id } : { job: { $in: feed.map((j) => j._id) } },
      )
      .toArray();
    const history = await notes
      .find(
        staff ? {} : { approved: true, job: { $in: feed.map((j) => j._id) } },
      )
      .toArray();
    res.json({
      demo,
      role: u.role,
      name: u.name,
      email: u.email,
      profile: u.profile,
      jobs: staff
        ? feed
        : feed.map(({ exceptions, ...j }) => ({
            ...j,
            exempt: student && !!exceptions?.some((e) => e.student === u._id),
          })),
      apps,
      notes: history,
    });
  });
  app.use("/api", (req, res, next) => {
    check(req.user, "Sign in first", 401);
    next();
  });
  function allow(...roles) {
    return (req, res, next) => {
      check(roles.includes(req.user.role), "Access denied", 403);
      next();
    };
  }
  app.post("/api/invite", allow("staff"), async ({ body }, res) => {
    const data = z
      .object({
        role: z.enum(["company", "student"]),
        name: line,
        email: z.email(),
      })
      .parse(body);
    const key = randomBytes(24).toString("hex");
    await users.insertOne({ ...data, _id: randomUUID(), token: hash(key) });
    res.status(201).json({ key });
  });
  app.post("/api/profile", allow("student"), async ({ user, body }, res) => {
    const data = profile.parse(body);
    check(
      !user.email || data.email === user.email,
      "Use your invited email address",
    );
    await users.updateOne({ _id: user._id }, { $set: { profile: data } });
    res.json({ ok: true });
  });
  app.post(
    "/api/jobs",
    allow("staff", "company"),
    async ({ user, body }, res) => {
      const data = job.parse(body);
      check(
        data.required.length &&
          !data.required.some((t) => contains(data.preferred, t)),
        "Choose required skills and keep preferred skills separate",
      );
      check(accepting(data), "Deadline has passed");
      if (user.role === "company") data.company = user.name;
      const id = randomUUID();
      await jobs.insertOne({
        ...data,
        _id: id,
        owner: user.role,
        stage: stages[0],
        published: user.role === "staff",
        prep: "",
        source: "",
      });
      res.status(201).json({ id });
    },
  );
  app.post(
    "/api/jobs/:id/manage",
    allow("staff"),
    async ({ body, params }, res) => {
      const update = z
        .object({ stage: z.enum(stages), prep: note, source: note.max(250) })
        .parse(body);
      check(!update.prep || update.source, "Add a preparation source");
      const result = await jobs.updateOne(
        { _id: params.id },
        { $set: { ...update, published: true } },
      );
      check(result.matchedCount, "Listing not found", 404);
      res.json({ ok: true });
    },
  );
  app.post(
    "/api/jobs/:id/exception",
    allow("staff"),
    async ({ params, body }, res) => {
      const { email, reason } = z
        .object({ email: z.email(), reason: line })
        .parse(body);
      const student = await users.findOne({
        role: "student",
        $or: [{ email }, { _id: "student", "profile.email": email }],
      });
      check(student, "Student not found", 404);
      const result = await jobs.updateOne(
        { _id: params.id },
        { $addToSet: { exceptions: { student: student._id, email, reason } } },
      );
      check(result.matchedCount, "Listing not found", 404);
      res.json({ ok: true });
    },
  );
  app.post(
    "/api/jobs/:id/apply",
    allow("student"),
    async ({ user, params, body }, res) => {
      const listing = await jobs.findOne({ _id: params.id, published: true });
      check(listing, "Listing not found", 404);
      check(accepting(listing), "Applications closed", 409);
      check(
        user.profile &&
          (!gaps(user.profile, listing).length ||
            listing.exceptions?.some((e) => e.student === user._id)),
        "Check your eligibility",
        403,
      );
      const selection = z
        .object({
          style: z.enum(["Modern", "Classic"]),
          items: z.array(item).min(1).max(100),
          skills: tags,
        })
        .parse(body);
      const { name, email, branch, year, cgpa, college } = user.profile;
      const resume = {
        name,
        email,
        branch,
        year,
        cgpa,
        college,
        ...selection,
        items: selection.items.map(({ tags, ...visible }) => visible),
      };
      await applications.insertOne({
        student: user._id,
        job: listing._id,
        resume,
        date: new Date(),
      });
      res.status(201).json({ ok: true });
    },
  );
  app.post(
    "/api/jobs/:id/notes",
    allow("student"),
    async ({ params, body }, res) => {
      check(
        await jobs.findOne({ _id: params.id, published: true }),
        "Listing not found",
        404,
      );
      const data = z.object({ year, text: note.min(1) }).parse(body);
      await notes.insertOne({
        _id: randomUUID(),
        ...data,
        job: params.id,
        approved: false,
      });
      res.status(201).json({ ok: true });
    },
  );
  app.post(
    "/api/notes/:id/:decision",
    allow("staff"),
    async ({ params }, res) => {
      const filter = { _id: params.id, approved: false };
      const result =
        params.decision === "approve"
          ? await notes.updateOne(filter, { $set: { approved: true } })
          : params.decision === "reject"
            ? await notes.deleteOne(filter)
            : null;
      check(
        result?.matchedCount || result?.deletedCount,
        "Pending note not found",
        404,
      );
      res.json({ ok: true });
    },
  );
  app.use("/api", (req, res) =>
    res.status(404).json({ error: "Unknown API route" }),
  );
  app.use((err, req, res, next) => {
    if (err instanceof z.ZodError) {
      const issue = err.issues[0];
      return res
        .status(400)
        .json({ error: issue.path.join(".") + " — " + issue.message });
    }
    if (err.code === 11000)
      return res.status(409).json({ error: "Already applied" });
    if (!err.status) console.error(err);
    res.status(err.status || 500).json({
      error: err.type
        ? "Invalid request body"
        : err.status
          ? err.message
          : "Database or server error. Please retry.",
    });
  });
  return app;
}
