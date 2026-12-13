import express from "express";
import session from "express-session";
import { MongoStore } from "connect-mongo";
import { randomUUID, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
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
import { promisify } from "node:util";
const derive = promisify(scrypt);
const credentials = z.object({
  role: z.enum(["staff", "student"]),
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(10).max(128),
});
async function passwordHash(password, salt) {
  return derive(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
}
function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export async function createApp(
  db,
  { demo = true, secret, production = false } = {},
) {
  const app = express(),
    jobs = db.collection("jobs"),
    seasons = db.collection("seasons"),
    users = db.collection("users"),
    applications = db.collection("applications"),
    notes = db.collection("notes");
  await applications.createIndex({ job: 1, student: 1 }, { unique: true });
  await users.createIndex(
    { email: 1 },
    {
      unique: true,
      partialFilterExpression: { passwordHash: { $exists: true } },
    },
  );
  if (demo) {
    await seasons.updateOne(
      { _id: 2027 },
      { $setOnInsert: { name: "Campus placements", students: ["student"] } },
      { upsert: true },
    );
    for (const [id, role, name] of [
      ["student", "student", "Aarav Shah"],
      ["staff", "staff", "Placement cell"],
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
  }
  app.disable("x-powered-by");
  const cookieName = demo ? "campusfit.demo.sid" : "campusfit.sid";
  if (production) app.set("trust proxy", 1);
  app.get("/health", async (req, res) => {
    try {
      await db.command({ ping: 1 }, { timeoutMS: 2500 });
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false });
    }
  });
  app.use(express.static("dist"));
  app.use(
    "/api",
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      next();
    },
    express.json({ limit: "240kb" }),
    session({
      name: cookieName,
      secret: secret || randomBytes(32).toString("hex"),
      resave: false,
      saveUninitialized: false,
      store: MongoStore.create({ client: db.client, dbName: db.databaseName }),
      cookie: {
        sameSite: "strict",
        secure: production ? "auto" : false,
        maxAge: 86400000,
      },
    }),
  );
  app.use("/api", async (req, res, next) => {
    if (req.method === "POST")
      check(req.is("application/json"), "Expected JSON", 415);
    req.user = await users.findOne({
      _id: req.session.uid ?? "",
      role: { $in: ["student", "staff"] },
    });
    next();
  });
  app.post("/api/register", async (req, res) => {
    const { name, email, password, role } = credentials
      .extend({ name: line })
      .parse(req.body);
    if (role === "staff")
      check(
        /\.(edu|ac\.[a-z]{2}|edu\.[a-z]{2})$/.test(email),
        "Use a campus email address",
        400,
      );
    const salt = randomBytes(16).toString("hex");
    const pending = role === "staff" && !demo;
    await users.insertOne({
      _id: randomUUID(),
      name,
      email,
      role,
      pending,
      salt,
      passwordHash: (await passwordHash(password, salt)).toString("hex"),
    });
    res.status(201).json({ pending });
  });
  app.post("/api/login", async (req, res) => {
    let user;
    if (demo && ["student", "staff"].includes(req.body?.demoRole)) {
      user = await users.findOne({ _id: req.body.demoRole });
    } else {
      const { email, password, role } = credentials.parse(req.body);
      user = await users.findOne({
        email,
        role,
        passwordHash: { $exists: true },
      });
      const digest = await passwordHash(password, user?.salt || "unknown");
      check(
        user && timingSafeEqual(digest, Buffer.from(user.passwordHash, "hex")),
        "Check your role, email and password",
        401,
      );
      check(
        !user.pending,
        "Staff registration is awaiting campus approval",
        403,
      );
    }
    await new Promise((resolve, reject) =>
      req.session.regenerate((err) => (err ? reject(err) : resolve())),
    );
    req.session.uid = user._id;
    res.json({ ok: true });
  });
  app.post("/api/logout", (req, res, next) =>
    req.session.destroy((err) =>
      err ? next(err) : res.clearCookie(cookieName).json({ ok: true }),
    ),
  );
  app.get("/api/state", async ({ user: u }, res) => {
    if (!u) return res.json({ demo });
    const staff = u.role === "staff",
      student = u.role === "student";
    const feed = await jobs
      .find(staff ? {} : { published: true }, {
        projection: { exceptions: 0, exempt: 0 },
      })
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
      jobs: feed,
      seasons:
        staff || student
          ? (await seasons.find().sort({ _id: -1 }).toArray()).map((s) => ({
              name: s.name,
              year: s._id,
              ...(staff
                ? { count: s.students.length }
                : { enrolled: s.students.includes(u._id) }),
            }))
          : [],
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
  app.post("/api/seasons", allow("staff"), async ({ body }, res) => {
    const data = z.object({ year, name: line }).parse(body);
    await seasons.insertOne({ _id: data.year, name: data.name, students: [] });
    res.status(201).json({ ok: true });
  });
  app.post("/api/enroll", allow("student"), async ({ body, user }, res) => {
    const batch = year.parse(body?.year);
    check(
      user.profile?.year === batch,
      "Complete your portfolio for this graduation year first",
      403,
    );
    const result = await seasons.updateOne(
      { _id: batch },
      { $addToSet: { students: user._id } },
    );
    check(result.matchedCount, "Enrollment not open", 404);
    res.json({ ok: true });
  });
  app.post("/api/profile", allow("student"), async ({ user, body }, res) => {
    const data = profile.parse(body);
    check(
      !user.email || data.email === user.email,
      "Use your registered email address",
    );
    await users.updateOne({ _id: user._id }, { $set: { profile: data } });
    res.json({ ok: true });
  });
  app.post("/api/jobs", allow("staff"), async ({ user, body }, res) => {
    const data = job.parse(body);
    check(
      data.required.length &&
        !data.required.some((t) => contains(data.preferred, t)),
      "Choose required skills and keep preferred skills separate",
    );
    check(accepting(data), "Deadline has passed");

    const id = randomUUID();
    await jobs.insertOne({
      ...data,
      _id: id,
      owner: user.role,
      stage: stages[0],
      published: true,
      prep: "",
      source: "",
    });
    res.status(201).json({ id });
  });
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
    "/api/jobs/:id/apply",
    allow("student"),
    async ({ user, params, body }, res) => {
      const listing = await jobs.findOne({ _id: params.id, published: true });
      check(listing, "Listing not found", 404);
      check(accepting(listing), "Applications closed", 409);
      check(
        user.profile && !gaps(user.profile, listing).length,
        "Check your eligibility",
        403,
      );
      check(
        await seasons.findOne({ _id: listing.year, students: user._id }),
        "Enroll for campus placements first",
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
      return res.status(409).json({
        error:
          req.path === "/api/register"
            ? "Email already registered"
            : req.path === "/api/seasons"
              ? "Enrollment already exists for this year"
              : "Already applied",
      });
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
