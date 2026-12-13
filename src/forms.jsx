import { importResume, missingFields } from "./importResume.js";
import React, { useState } from "react";
import {
  sections,
  split,
  stages,
  suggestions,
  unique,
  contains,
} from "./domain.js";

function Field({
  label,
  name,
  obj,
  set,
  type = "text",
  optional = false,
  values,
  locked = false,
}) {
  const props = {
    name,
    value: obj[name] ?? "",
    required: !optional,
    disabled: locked,
    onChange: (e) =>
      set({
        ...obj,
        [name]:
          type === "number" && e.target.value !== ""
            ? Number(e.target.value)
            : e.target.value,
      }),
  };
  return (
    <label>
      {label}
      {values ? (
        <select {...props}>
          {values.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      ) : type === "area" ? (
        <textarea {...props} />
      ) : (
        <input
          {...props}
          type={type}
          step={name === "cgpa" ? ".01" : undefined}
        />
      )}
    </label>
  );
}
function fields(obj, set, rows) {
  return rows.map(([name, label, type, optional, values, locked]) => (
    <Field
      key={name}
      {...{ name, label, obj, set, type, optional, values, locked }}
    />
  ));
}
const blank = {
  section: "Project",
  title: "",
  text: "",
  tags: "",
  outcome: "",
  link: "",
};
export function Portfolio({ profile, save, run, say, data }) {
  const [p, set] = useState(
    profile
      ? {
          ...profile,
          skills: profile.skills.join(", "),
          items: profile.items.map((i) => ({ ...i, tags: i.tags.join(", ") })),
        }
      : {
          name: data.name,
          email: data.email,

          items: [],
          skills: "",
        },
  );
  const [repo, url] = useState(""),
    [raw, show] = useState("");
  function add(i) {
    set((current) => ({ ...current, items: [...current.items, i] }));
  }
  async function github() {
    const match = repo
      .trim()
      .match(/^(?:https:\/\/github\.com\/)?([\w.-]+)\/([\w.-]+)\/?$/);
    if (!match) throw Error("Enter a public github.com/owner/repository URL");
    const res = await fetch(
      "https://api.github.com/repos/" + match[1] + "/" + match[2],
    );
    if (!res.ok)
      throw Error(
        "Repository unavailable. Check the address or GitHub rate limit.",
      );
    const r = await res.json();
    add({
      ...blank,
      title: r.name,
      text: r.description || "",
      tags: [r.language, ...r.topics].filter(Boolean).join(", "),
      link: r.html_url,
    });
    url("");
    say(
      "Review imported details and describe your own contribution before saving.",
    );
  }
  async function read(file) {
    if (!file) return;
    if (file.size > 5000000)
      throw Error("Choose a PDF or text file up to 5 MB");
    let text;
    if (file.name.toLowerCase().endsWith(".pdf")) {
      const pdf = await import("pdfjs-dist");
      pdf.GlobalWorkerOptions.workerSrc = (
        await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
      ).default;
      const task = pdf.getDocument({ data: await file.arrayBuffer() });
      try {
        const doc = await task.promise;
        text = "";
        for (let n = 1; n <= Math.min(doc.numPages, 5); n++) {
          const page = await doc.getPage(n);
          text +=
            (await page.getTextContent()).items
              .map((i) => (i.str || "") + (i.hasEOL ? "\n" : " "))
              .join("") + "\n";
        }
      } finally {
        await task.destroy();
      }
    } else text = await file.text();
    if (!text.trim()) throw Error("No readable text found");
    show(text);
    set((current) => importResume(text, current));
  }
  return (
    <form
      className="narrow portfolio"
      onSubmit={(e) => {
        e.preventDefault();
        save(
          "profile",
          {
            ...p,
            skills: split(p.skills),
            items: p.items.map((i) => ({ ...i, tags: split(i.tags) })),
          },
          "Portfolio saved",
          "Opportunities",
        );
      }}
    >
      <h1>Portfolio</h1>
      <p>
        Save your experience once. Each accomplishment can be selected
        independently.
      </p>
      <label className="import">
        Import resume · PDF or text
        <input
          type="file"
          accept=".pdf,.txt"
          onChange={(e) => run(() => read(e.target.files[0]))}
        />
      </label>
      {raw && (
        <>
          <p role="status">
            Resume imported. Review the details and accomplishments before
            saving. Existing values were kept.
          </p>
          {missingFields(p).length > 0 && (
            <p className="warn">Still needed — {missingFields(p).join(", ")}</p>
          )}
          <details>
            <summary>View extracted resume text</summary>
            <textarea aria-label="Extracted resume text" readOnly value={raw} />
          </details>
        </>
      )}
      <h2>Personal details</h2>
      <div className="grid">
        {fields(p, set, [
          ["name", "Name"],
          ["email", "Email", "email", false, null, !!data.email],
          ["college", "College"],
          ["branch", "Branch"],
          ["year", "Graduation year", "number"],
          ["cgpa", "CGPA out of 10", "number"],
          ["backlogs", "Active backlogs", "number"],
        ])}
      </div>
      {fields(p, set, [
        ["skills", "Technical skills (comma separated)", "area", true],
      ])}
      <h2>Accomplishments</h2>
      <p>
        Use the same title for related bullets. Each can appear on its own in a
        resume.
      </p>
      <div className="row">
        <input
          aria-label="Public GitHub repository"
          placeholder="github.com/owner/repository"
          value={repo}
          onChange={(e) => url(e.target.value)}
        />
        <button type="button" onClick={() => run(github)}>
          Import GitHub
        </button>
      </div>
      {p.items.map((i, k) => (
        <details
          key={k}
          open={k >= (profile?.items.length || 0) ? true : undefined}
          className="block"
        >
          <summary>
            {i.section} · {i.title || "New accomplishment"}
          </summary>
          {fields(i, (v) => set({ ...p, items: p.items.with(k, v) }), [
            ["section", "Category", "text", false, sections],
            ["title", "Title"],
            ["text", "Your contribution", "area"],
            ["tags", "Skills demonstrated (comma separated)", "text", true],
            ["outcome", "Outcome or measurable impact", "text", true],
            ["link", "Supporting URL", "url", true],
          ])}
          <button
            type="button"
            onClick={() =>
              set({ ...p, items: p.items.filter((_, n) => n !== k) })
            }
          >
            Remove
          </button>
        </details>
      ))}
      <div className="actions form-end">
        <button type="button" onClick={() => add({ ...blank })}>
          + Add accomplishment
        </button>
        <button className="primary">Save portfolio</button>
      </div>
    </form>
  );
}
export function Listing({ data, external, preview, save, say }) {
  const [j, set] = useState({
    company: "",
    type: "Full-time",
    year: 2027,
    cgpa: 0,
    backlogs: 0,
    branches: "",
    required: "",
    preferred: "",
  });
  function submit(e) {
    e.preventDefault();
    const job = {
      ...j,
      required: split(j.required),
      preferred: split(j.preferred),
      branches: split(j.branches),
    };
    if (!job.required.length) return say("Add at least one required skill");
    if (job.required.some((t) => contains(job.preferred, t)))
      return say("Keep required skills separate from preferred skills.");
    if (external) preview(job);
    else save("jobs", job, "Role published", "Opportunities");
  }
  return (
    <form className="narrow" onSubmit={submit}>
      <h1>{external ? "Match external JD" : "Post a role"}</h1>
      <p>
        {external
          ? "Paste a job description to tailor a private resume. This role won’t appear on the campus board."
          : "Published roles appear on the student board immediately."}
      </p>
      <div className="grid">
        {fields(j, set, [
          ["company", "Company"],
          ["title", "Job title"],
          ...(external
            ? []
            : [
                ["location", "Location"],
                ["pay", "Compensation (₹)"],
                [
                  "type",
                  "Type",
                  "text",
                  false,
                  ["Full-time", "Internship", "Internship + PPO"],
                ],
                ["deadline", "Apply by (IST)", "date"],
              ]),
        ])}
      </div>
      {!external && (
        <>
          <h2>Eligibility</h2>
          <div className="grid">
            {fields(j, set, [
              ["cgpa", "Minimum CGPA", "number"],
              ["branches", "Branches (blank for all)", "text", true],
              ["year", "Graduation year", "number"],
              ["backlogs", "Allowed backlogs", "number"],
            ])}
          </div>
        </>
      )}
      <h2>Role requirements</h2>
      {fields(j, set, [["description", "Paste job description", "area"]])}
      <div className="actions">
        {suggestions(j.description || "", data.profile?.skills)
          .filter((t) => !contains(split(j.required + "," + j.preferred), t))
          .map((t) => (
            <button
              type="button"
              key={t}
              onClick={() =>
                set({
                  ...j,
                  required: unique([...split(j.required), t]).join(", "),
                })
              }
            >
              + {t}
            </button>
          ))}
      </div>
      {fields(j, set, [
        ["required", "Required skills (comma separated)"],
        ["preferred", "Preferred skills (comma separated)", "text", true],
      ])}
      <button className="primary form-end">
        {external ? "Tailor resume" : "Publish role"}
      </button>
    </form>
  );
}
export function Manage({ j, save }) {
  const [v, set] = useState(j);

  return (
    <>
      <form
        className="block"
        onSubmit={(e) => {
          e.preventDefault();
          save("jobs/" + j._id + "/manage", v, "Listing updated");
        }}
      >
        <h3>Placement controls</h3>
        {fields(v, set, [
          ["stage", "Recruitment stage", "text", false, stages],
          ["prep", "Preparation guide", "area", true],
          ["source", "Source and year", "text", true],
        ])}
        <button className="primary">
          {j.published ? "Save changes" : "Approve and publish"}
        </button>
      </form>
    </>
  );
}
export function Prep({ data, j, save }) {
  const [v, set] = useState({ year: new Date().getFullYear(), text: "" });
  const ids = data.jobs
    .filter((i) => i.company === j.company && i.title === j.title)
    .map((i) => i._id);
  return (
    <>
      <h3>Placement cell guide</h3>
      <p>{j.prep || "No guide yet."}</p>
      <small>{j.source}</small>
      {data.jobs
        .filter((i) => i._id !== j._id && ids.includes(i._id) && i.prep)
        .map((i) => (
          <details key={i._id}>
            <summary>
              Batch {i.year} · {i.source}
            </summary>
            <p>{i.prep}</p>
          </details>
        ))}
      <h3>Interview experiences</h3>
      {!data.notes.some((n) => ids.includes(n.job)) && (
        <p>No experiences shared yet.</p>
      )}
      {data.notes
        .filter((n) => ids.includes(n.job))
        .map((n) => (
          <div key={n._id} className="block">
            <strong>{n.year}</strong>
            <p>{n.text}</p>
            {!n.approved &&
              ["approve", "reject"].map((d) => (
                <button
                  key={d}
                  onClick={() =>
                    save("notes/" + n._id + "/" + d, {}, "Review saved")
                  }
                >
                  {d}
                </button>
              ))}
          </div>
        ))}
      {data.role === "student" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save("jobs/" + j._id + "/notes", v, "Sent for moderation");
          }}
        >
          {fields(v, set, [
            ["year", "Interview year", "number"],
            ["text", "Anonymous advice · omit confidential material", "area"],
          ])}
          <button>Send for review</button>
        </form>
      )}
    </>
  );
}

export function Auth({ data, login, run, api, say, busy }) {
  const [role, choose] = useState("student"),
    [register, mode] = useState(false);
  return (
    <section className="narrow compact">
      <h1>{register ? "Create account" : "Sign in"}</h1>
      <nav aria-label="Account type">
        {["student", "staff"].map((r) => (
          <button
            key={r}
            aria-current={role === r ? "page" : undefined}
            onClick={() => {
              choose(r);
              mode(false);
              say("");
            }}
          >
            {r === "student" ? "Student" : "Staff"}
          </button>
        ))}
      </nav>
      <form
        key={role + register}
        onSubmit={(e) => {
          e.preventDefault();
          const body = {
            role,
            ...Object.fromEntries(new FormData(e.currentTarget)),
          };
          if (!register) return login(body);
          run(async () => {
            const result = await api("register", body);
            mode(false);
            say(
              result.pending
                ? "Registration saved. Campus staff approval is required before sign-in."
                : "Account created. Sign in with your email and password.",
            );
          });
        }}
      >
        {register && (
          <label>
            Full name
            <input required name="name" autoComplete="name" maxLength={120} />
          </label>
        )}
        <label>
          {role === "staff" ? "Campus email" : "Email"}
          <input required type="email" name="email" autoComplete="username" />
        </label>
        <label>
          Password
          <input
            required
            type="password"
            name="password"
            autoComplete={register ? "new-password" : "current-password"}
            minLength={10}
            maxLength={128}
          />
        </label>
        {register && <p>Use at least 10 characters.</p>}
        <button disabled={busy} className="primary">
          {register ? "Register" : "Sign in"}
        </button>
      </form>

      <button
        className="return"
        onClick={() => {
          mode(!register);
          say("");
        }}
      >
        {register ? "Already registered? Sign in" : "Create account"}
      </button>
      {!register && (
        <section className="block">
          <h3>Try CampusFit</h3>
          <p>
            {data.demo
              ? "Explore sample accounts."
              : "No sign-in needed. Switch roles from the account menu. Refresh or exit to reset."}
          </p>
          <div className="actions">
            {["student", "staff"].map((demoRole) => (
              <button
                disabled={busy}
                key={demoRole}
                onClick={() => login({ demoRole })}
              >
                {demoRole === "student" ? "Student" : "Staff"} demo
              </button>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
export function Enrollment({ data, save }) {
  const staff = data.role === "staff";
  const [v, set] = useState({
    year: new Date().getFullYear() + 1,
    name: "Campus placements",
  });
  const seasons = data.seasons.filter(
    (s) => staff || s.year === data.profile.year,
  );
  return (
    <section className="narrow">
      <h1>Campus placement enrollment</h1>
      {staff ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save("seasons", v, "Enrollment opened");
          }}
        >
          <div className="grid">
            {fields(v, set, [
              ["name", "Season name"],
              ["year", "Graduation year", "number"],
            ])}
          </div>
          <button className="primary">Create enrollment</button>
        </form>
      ) : (
        <p>
          Enroll to apply for campus roles. You can still explore roles and
          build resumes without enrolling.
        </p>
      )}
      {!seasons.length && (
        <p className="block">
          {staff
            ? "No seasons open yet."
            : "Enrollment is not open for the class of " +
              data.profile.year +
              " yet."}
        </p>
      )}
      {seasons.map((s) => (
        <div key={s.year} className="block">
          <h2>
            {s.name} · {s.year}
          </h2>
          {staff ? (
            <p>{s.count} enrolled</p>
          ) : s.enrolled ? (
            <strong>Enrolled</strong>
          ) : (
            <button
              className="primary"
              onClick={() =>
                save("enroll", { year: s.year }, "Enrolled for " + s.year)
              }
            >
              Enroll now
            </button>
          )}
        </div>
      ))}
    </section>
  );
}
