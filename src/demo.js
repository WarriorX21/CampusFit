import { student, listings } from "../server/seed.js";
import { accepting, stages, draft } from "./domain.js";

// One page-local workspace lets visitors switch roles without a server session.
export function createDemo() {
  const jobs = listings().map((j) => ({ ...j, _id: j.company }));
  const seasons = [
    { name: "Campus placements", year: student.year, enrolled: true },
  ];
  let profile = structuredClone(student);
  const apps = [
    {
      _id: "example",
      job: jobs[1]._id,
      date: new Date(),
      resume: draft(profile, jobs[1]),
    },
  ];
  const notes = [
    {
      _id: "example",
      job: jobs[0]._id,
      year: student.year - 1,
      text: "Practice explaining how you indexed a slow query.",
      approved: false,
    },
  ];
  let role;
  return (path, body) => {
    const [, id, action] = path.split("/");
    const job = jobs.find((j) => j._id === id);
    if (path === "login") role = body.demoRole;
    else if (path === "state") {
      const staff = role === "staff";
      return structuredClone({
        demo: true,
        role,
        name: staff ? "Placement cell" : profile.name,
        profile: staff ? undefined : profile,
        jobs,
        apps,
        seasons: seasons.map((s) => ({ ...s, count: Number(s.enrolled) })),
        notes: notes.filter((n) => staff || n.approved),
      });
    } else if (path === "profile") profile = body;
    else if (path === "jobs") {
      if (!accepting(body)) throw Error("Deadline has passed");
      jobs.unshift({
        ...body,
        _id: crypto.randomUUID(),
        stage: stages[0],
        published: true,
        owner: "staff",
        prep: "",
        source: "",
      });
    } else if (path === "seasons") {
      if (seasons.some((s) => s.year === body.year))
        throw Error("Enrollment already exists for this year");
      seasons.unshift({ ...body, enrolled: false });
    } else if (path === "enroll")
      seasons.find((s) => s.year === body.year).enrolled = true;
    else if (job && action === "apply") {
      if (apps.some((a) => a.job === id)) throw Error("Already applied");
      apps.unshift({
        _id: crypto.randomUUID(),
        job: id,
        date: new Date(),
        resume: structuredClone(body),
      });
    } else if (job && action === "manage") {
      if (body.prep && !body.source) throw Error("Add a preparation source");
      Object.assign(job, body);
    } else if (job && action === "notes")
      notes.push({
        ...body,
        _id: crypto.randomUUID(),
        job: id,
        approved: false,
      });
    else if (path.startsWith("notes/")) {
      const index = notes.findIndex((n) => n._id === id);
      if (index < 0) throw Error("Note not found");
      if (action === "approve") notes[index].approved = true;
      else notes.splice(index, 1);
    } else throw Error("This action is unavailable in the demo.");
  };
}
