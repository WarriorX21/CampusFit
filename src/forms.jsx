import React, { useState } from "react";
import { sections, split, stages, suggestions, unique } from "./domain.js";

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
          year: 2027,
          backlogs: 0,
          items: [],
          skills: "",
        },
  );
  const [repo, url] = useState(""),
    [raw, show] = useState("");
  function add(i) {
    set({ ...p, items: [...p.items, i] });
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
      const doc = await task.promise;
      text = "";
      for (let n = 1; n <= Math.min(doc.numPages, 5); n++) {
        const page = await doc.getPage(n);
        text +=
          (await page.getTextContent()).items.map((i) => i.str).join(" ") +
          "\n";
      }
      await task.destroy();
    } else text = await file.text();
    if (!text.trim()) throw Error("No readable text found");
    show(text);
    set({
      ...p,
      email: p.email || text.match(/[\w.+-]+@[\w.-]+\.[a-z]+/i)?.[0],
      skills: unique([...split(p.skills), ...suggestions(text)]).join(", "),
    });
  }
  return (
    <form
      className="panel narrow"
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
      <label>
        Import resume · PDF or text
        <input
          type="file"
          accept=".pdf,.txt"
          onChange={(e) => run(() => read(e.target.files[0]))}
        />
      </label>
      {raw && (
        <label>
          Review detected skills and email. Copy relevant details below.
          <textarea readOnly value={raw} />
        </label>
      )}
      <div className="grid">
        {fields(p, set, [
          ["name", "Name"],
          ["email", "College email", "email"],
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
      <div className="actions">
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
    company: data.role === "company" ? data.name : "",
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
    if (external) preview(job);
    else
      save(
        "jobs",
        job,
        data.role === "staff"
          ? "Role published"
          : "Sent to placement cell for approval",
        "Opportunities",
      );
  }
  return (
    <form className="panel narrow" onSubmit={submit}>
      <h1>{external ? "Match external JD" : "Post a role"}</h1>
      <div className="grid">
        {fields(j, set, [
          ["company", "Company", "text", false, null, data.role === "company"],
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
                ["cgpa", "Minimum CGPA", "number"],
                [
                  "branches",
                  "Branches (comma separated, blank for all)",
                  "text",
                  true,
                ],
                ["year", "Graduation year", "number"],
                ["backlogs", "Allowed backlogs", "number"],
              ]),
        ])}
      </div>
      {fields(j, set, [["description", "Paste job description", "area"]])}
      <div className="actions">
        {suggestions(j.description || "", data.profile?.skills).map((t) => (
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
      <button className="primary">
        {external
          ? "Tailor resume"
          : data.role === "staff"
            ? "Publish role"
            : "Request approval"}
      </button>
    </form>
  );
}
export function Manage({ j, save }) {
  const [v, set] = useState(j);
  const [exception, edit] = useState({});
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
      <details>
        <summary>Eligibility exceptions</summary>
        {j.exceptions?.map((e, k) => (
          <p key={k}>
            {e.email} · {e.reason}
          </p>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save(
              "jobs/" + j._id + "/exception",
              exception,
              "Eligibility exception recorded",
            );
          }}
        >
          {fields(exception, edit, [
            ["email", "Invited student email", "email"],
            ["reason", "Company authorization and reason"],
          ])}
          <button>Grant exception</button>
        </form>
      </details>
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
export function Invite({ api, run }) {
  const [v, set] = useState({ role: "student" }),
    [key, show] = useState("");
  return (
    <form
      className="panel narrow"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => show((await api("invite", v)).key));
      }}
    >
      <h1>Invite to campus</h1>
      {fields(v, set, [
        ["role", "Account", "text", false, ["student", "company"]],
        ["name", "Student or company name"],
        ["email", "Verified email", "email"],
      ])}
      <button className="primary">Create access key</button>
      {key && (
        <p>
          Share privately with the verified recipient. This key grants account
          access.
          <br />
          <code>{key}</code>
        </p>
      )}
    </form>
  );
}
