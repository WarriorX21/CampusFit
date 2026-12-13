import React, { useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Printer, Check } from "lucide-react";
import {
  draft,
  projectGroups,
  skills,
  score,
  gaps,
  accepting,
  contains,
  sections,
} from "./domain.js";
export function Document({ p, inner }) {
  return (
    <div className="preview">
      <article ref={inner} className={"sheet " + p.style}>
        <h1>{p.name}</h1>
        {p.email}
        <h2>Education</h2>
        <strong>{p.college}</strong> · {p.branch} · {p.year} · {p.cgpa}/10 CGPA
        {p.skills.length > 0 && (
          <>
            <h2>Technical skills</h2>
            {p.skills.join("  ·  ")}
          </>
        )}
        {sections.map((section) => {
          const items = p.items.filter((i) => i.section === section);
          return (
            items.length > 0 && (
              <React.Fragment key={section}>
                <h2>{section}</h2>
                {Object.entries(Object.groupBy(items, (i) => i.title)).map(
                  ([title, group]) => (
                    <div key={title}>
                      <strong>{title}</strong>
                      {group.map((i, k) => (
                        <div key={k} className="bullet">
                          • {i.text} {i.outcome}{" "}
                          {i.link && (
                            <a href={i.link} target="_blank" rel="noreferrer">
                              Evidence ↗
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  ),
                )}
              </React.Fragment>
            )
          );
        })}
      </article>
    </div>
  );
}
export function Builder({ j, profile: p, navigate, save, data }) {
  const [r, set] = useState(() => draft(p, j)),
    [usage, measure] = useState(0);
  const ref = useRef();
  useLayoutEffect(() => {
    const el = ref.current;
    const page = (297 * 96) / 25.4;
    el.classList.remove("tight");
    if (el.offsetHeight > page) el.classList.add("tight");
    measure(Math.ceil((el.offsetHeight / page) * 100));
  }, [r]);
  const external = j._id === "external";
  const issue = !r.items.length
    ? "Select an accomplishment"
    : usage > 100
      ? "Remove content to fit one page"
      : null;
  const enrolled = data.seasons.some((s) => s.year === j.year && s.enrolled);
  const blocked = data.apps.some((a) => a.job === j._id)
    ? "Already applied"
    : !accepting(j)
      ? "Applications closed"
      : gaps(p, j).join(" · ") ||
        (!enrolled ? "Enrollment required for " + j.year : "");
  function toggle(k, x) {
    set({
      ...r,
      [k]: r[k].includes(x) ? r[k].filter((i) => i !== x) : [...r[k], x],
    });
  }
  return (
    <>
      <button className="return" onClick={() => navigate("Opportunities")}>
        <ArrowLeft /> Opportunities
      </button>
      <div className="page-title">
        <h1>{j.title}</h1>
        <span>{j.company}</span>
      </div>
      <div className="builder">
        <section className="controls">
          <h2>Resume settings</h2>
          <div className="metrics">
            <span>
              Portfolio match <b>{score(p, j)}%</b>
            </span>
            <span>
              Resume match <b>{score(r, j)}%</b>
            </span>
            <span>
              Page capacity <b>{usage}%</b>
            </span>
          </div>
          <progress aria-label="Page capacity" value={usage} max="100" />
          {issue && <p className="warn">{issue}</p>}
          <label>
            Layout
            <select
              value={r.style}
              onChange={(e) => set({ ...r, style: e.target.value })}
            >
              <option>Modern</option>
              <option>Classic</option>
            </select>
          </label>
          <div className="actions">
            <button disabled={!!issue} onClick={() => window.print()}>
              <Printer /> Print / PDF
            </button>
            {!external && (
              <button
                disabled={!!issue || !!blocked}
                className="primary"
                onClick={() =>
                  save(
                    "jobs/" + j._id + "/apply",
                    r,
                    "Application submitted",
                    "Applications",
                  )
                }
              >
                Apply now
              </button>
            )}
          </div>
          {!external && blocked && <p>{blocked}</p>}
          {!external && !enrolled && (
            <button onClick={() => navigate("Enrollment")}>
              View enrollment
            </button>
          )}
          <h3>Technical skills</h3>
          <div className="actions skill-picker">
            {skills(p).map((s) => (
              <button
                key={s}
                aria-pressed={contains(r.skills, s)}
                onClick={() => toggle("skills", s)}
              >
                {contains(r.skills, s) && <Check />}
                {s}
              </button>
            ))}
          </div>
          <h3>Accomplishments</h3>
          {projectGroups(p.items).map((group, k) => {
            const project = group[0].section === "Project";
            const choices = group.map((i, n) => (
              <label className="choice" key={n}>
                <input
                  type="checkbox"
                  checked={r.items.includes(i)}
                  onChange={() => toggle("items", i)}
                />
                <span>
                  {!project && <strong>{i.title}</strong>}
                  <p>
                    {i.text} {i.outcome}
                  </p>
                </span>
              </label>
            ));
            return project ? (
              <details key={k} className="project">
                <summary>
                  {group[0].title}{" "}
                  <small>
                    {group.filter((i) => r.items.includes(i)).length} of{" "}
                    {group.length} selected
                  </small>
                </summary>
                {choices}
              </details>
            ) : (
              <React.Fragment key={k}>{choices}</React.Fragment>
            );
          })}
          <button onClick={() => navigate("Portfolio")}>Edit portfolio</button>
        </section>
        <Document p={r} inner={ref} />
      </div>
    </>
  );
}
