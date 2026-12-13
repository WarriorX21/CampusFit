import React, { useLayoutEffect, useRef, useState } from "react";
import {
  draft,
  skills,
  score,
  gaps,
  stages,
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
  const blocked = data.apps.some((a) => a.job === j._id)
    ? "Already applied"
    : j.stage !== stages[0] ||
        Date.parse(j.deadline + "T23:59:59.999+05:30") < Date.now()
      ? "Applications closed"
      : gaps(p, j).join(" · ");
  function toggle(k, x) {
    set({
      ...r,
      [k]: r[k].includes(x) ? r[k].filter((i) => i !== x) : [...r[k], x],
    });
  }
  return (
    <>
      <button onClick={() => navigate("Opportunities")}>← Opportunities</button>
      <h1>
        {j.title} · {j.company}
      </h1>
      <div className="builder">
        <section className="panel controls">
          <strong>
            Portfolio {score(p, j)}% · Resume {score(r, j)}%
          </strong>
          <p>Page capacity · {usage}%</p>
          <progress value={usage} max="100" />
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
              Print / PDF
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
          <h3>Technical skills</h3>
          <div className="actions">
            {skills(p).map((s) => (
              <button
                key={s}
                aria-pressed={contains(r.skills, s)}
                onClick={() => toggle("skills", s)}
              >
                {s}
              </button>
            ))}
          </div>
          <h3>Accomplishments</h3>
          {p.items.map((i, k) => (
            <label className="choice" key={k}>
              <input
                type="checkbox"
                checked={r.items.includes(i)}
                onChange={() => toggle("items", i)}
              />
              <span>
                <strong>{i.title}</strong>
                <p>{i.text}</p>
              </span>
            </label>
          ))}
          <button onClick={() => navigate("Portfolio")}>Edit portfolio</button>
        </section>
        <Document p={r} inner={ref} />
      </div>
    </>
  );
}
