import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  BriefcaseBusiness,
  UserRound,
  Files,
  Search,
  MapPin,
  CalendarDays,
  ChevronDown,
  ArrowUpRight,
  Check,
  Plus,
  IndianRupee,
} from "lucide-react";
import {
  score,
  skills,
  gaps,
  contains,
  evidence,
  accepting,
  stages,
} from "./domain.js";
import { Portfolio, Listing, Manage, Invite, Prep } from "./forms.jsx";
import { Builder, Document } from "./resume.jsx";
import "./style.css";

async function api(path, body) {
  const response = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}
const roles = {
  student: "Student",
  staff: "Placement cell",
  company: "Company",
};
function App() {
  const [data, set] = useState({}),
    [page, go] = useState("Opportunities"),
    [selected, select] = useState(""),
    [message, say] = useState(""),
    [menu, toggle] = useState(false),
    [external, setExternal] = useState();
  async function run(task) {
    say("");
    try {
      await task();
    } catch (e) {
      say(e.message);
    }
  }
  async function refresh() {
    set(await api("state"));
  }
  useEffect(() => {
    run(refresh);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page]);
  const { role, profile, jobs = [], apps = [], notes = [] } = data;
  const student = role === "student";
  function navigate(page) {
    go(page);
    toggle(false);
    say("");
  }
  async function save(path, body, msg, next) {
    return run(async () => {
      const result = await api(path, body);
      await refresh();
      if (next) navigate(next);
      say(msg);
      return result;
    });
  }
  const login = (key) => {
    select("");
    setExternal(null);
    save("login", { key }, "", "Opportunities");
  };
  const j =
    selected === "external"
      ? external
      : jobs.find((i) => i._id === selected) || jobs[0];
  const tabs = student
    ? [
        [BriefcaseBusiness, "Opportunities"],
        [UserRound, "Portfolio"],
        [Files, "Applications"],
      ]
    : [
        [BriefcaseBusiness, "Opportunities"],
        [Plus, "Post role"],
        ...(role === "staff" ? [[UserRound, "Invite"]] : []),
      ];
  const props = { data, save, api, run, say, navigate, j, profile, select };
  return (
    <>
      <header>
        <div className="bar">
          <button className="brand" onClick={() => navigate("Opportunities")}>
            <i>
              <Layers />
            </i>
            CampusFit
          </button>
          {role && (
            <>
              <nav>
                {tabs.map(([Icon, title]) => (
                  <button
                    key={title}
                    className={page === title ? "active" : ""}
                    onClick={() => navigate(title)}
                  >
                    <Icon />
                    {title}
                  </button>
                ))}
              </nav>
              <div className="account">
                <button onClick={() => toggle(!menu)} aria-expanded={menu}>
                  <b>
                    {(profile?.name || data.name)
                      .split(" ")
                      .map((n) => n[0])
                      .slice(0, 2)}
                  </b>
                  <span>
                    {profile?.name || data.name}
                    <small>
                      {roles[role]}
                      {data.demo ? " · Demo" : ""}
                    </small>
                  </span>
                  <ChevronDown />
                </button>
                {menu && (
                  <aside className="panel">
                    {data.demo &&
                      Object.entries(roles).map(([k, v]) => (
                        <button key={k} onClick={() => login(k)}>
                          {v} demo
                        </button>
                      ))}
                    <button onClick={() => save("logout", {}, "", "Login")}>
                      {data.demo ? "Use access key" : "Sign out"}
                    </button>
                  </aside>
                )}
              </div>
            </>
          )}
        </div>
      </header>
      <main>
        {message && (
          <button role="alert" className="alert" onClick={() => say("")}>
            {message} ×
          </button>
        )}
        {data.demo === undefined ? (
          <p>Connecting to campus…</p>
        ) : !role || page === "Login" ? (
          <form
            className="panel narrow"
            onSubmit={(e) => {
              e.preventDefault();
              login(e.target.key.value);
            }}
          >
            <h2>Campus access</h2>
            <label>
              Access key
              <input name="key" type="password" required />
            </label>
            <button className="primary">Sign in</button>
          </form>
        ) : page === "Portfolio" || (student && !profile) ? (
          <Portfolio {...props} />
        ) : page === "Invite" ? (
          <Invite {...props} />
        ) : page === "Post role" || page === "External JD" ? (
          <Listing
            {...props}
            external={student}
            preview={(job) => {
              setExternal({ ...job, _id: "external" });
              select("external");
              navigate("Builder");
            }}
          />
        ) : page === "Builder" && j ? (
          <Builder {...props} />
        ) : page === "Applications" ? (
          <>
            <h1>Applications</h1>
            {!apps.length && (
              <p>
                No applications yet. Build a resume from an opportunity to
                apply.
              </p>
            )}
            {apps.map((a) => {
              const job = jobs.find((j) => j._id === a.job);
              return (
                <details className="panel" key={a._id}>
                  <summary>
                    {job?.company} · {job?.title} — {job?.stage} · Applied{" "}
                    {new Date(a.date).toLocaleDateString()}
                  </summary>
                  <Document p={a.resume} />
                </details>
              );
            })}
          </>
        ) : (
          <Board {...props} external={external} key={role} />
        )}
      </main>
    </>
  );
}
function Mark({ name }) {
  const n = ["Orbit", "Layers", "Vertex", "Forma", "Pulse"].indexOf(name);
  return (
    <i className={"mark m" + n}>{["◒", "◈", "▲", "✳", "∿"][n] || name[0]}</i>
  );
}
function Board({ data, navigate, select, j, external, ...rest }) {
  const { role, jobs, profile, apps } = data;
  const student = role === "student";
  const [q, search] = useState(""),
    [filter, setFilter] = useState("All roles");
  const list = jobs.filter(
    (i) =>
      [i.company, i.title, i.location, ...i.required, ...i.preferred]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()) &&
      (filter === "All roles" ||
        (filter === "Eligible" ? !gaps(profile, i).length : i.type === filter)),
  );
  const current = list.find((i) => i._id === j?._id) || list[0];
  const choose = (id) => {
    select(id);
    if (innerWidth < 850)
      document.getElementById("detail")?.scrollIntoView({ behavior: "smooth" });
  };
  return (
    <>
      <section className="hero">
        <div>
          <small>PLACEMENT SEASON · {profile?.year || "CAMPUS"}</small>
          <h1>Opportunities</h1>
          <p>
            {student
              ? "Find your fit, prepare for interviews and tailor your resume."
              : "Manage campus listings and review applications."}
          </p>
        </div>
        <button onClick={() => navigate(student ? "External JD" : "Post role")}>
          <Plus />
          {student ? "Match external JD" : "Post role"}
        </button>
      </section>
      <div className="board">
        <section>
          <div className="filters">
            <label>
              <Search />
              <input
                type="search"
                aria-label="Search jobs"
                placeholder="Search roles, skills…"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <select
              aria-label="Filter roles"
              onChange={(e) => setFilter(e.target.value)}
            >
              {[
                "All roles",
                ...(student ? ["Eligible"] : []),
                ...new Set(jobs.map((i) => i.type)),
              ].map((i) => (
                <option key={i}>{i}</option>
              ))}
            </select>
          </div>
          <div className="count">
            {list.length} {list.length === 1 ? "opportunity" : "opportunities"}
          </div>
          {list.map((i) => (
            <button
              key={i._id}
              className={"card panel " + (current === i ? "chosen" : "")}
              onClick={() => choose(i._id)}
            >
              <div className="row">
                <Mark name={i.company} />
                <div>
                  <strong>{i.title}</strong>
                  <span>
                    {i.company} · {i.location}
                  </span>
                </div>
                {student ? (
                  <b className="match">{score(profile, i)}% fit</b>
                ) : (
                  <small>{i.published ? "Live" : "Pending"}</small>
                )}
              </div>
              <div className="row foot">
                <span>{i.type}</span>
                <span>₹{i.pay}</span>
                <small>
                  {apps.some((a) => a.job === i._id) && student
                    ? "Applied"
                    : accepting(i)
                      ? "By " + date(i.deadline)
                      : i.stage === stages[0]
                        ? "Closed"
                        : i.stage}
                </small>
              </div>
            </button>
          ))}
        </section>
        <section id="detail" className="panel detail">
          {!current ? (
            <p>No opportunities match. Try a different search or filter.</p>
          ) : (
            <Detail
              {...rest}
              data={data}
              navigate={navigate}
              key={current._id}
              j={current}
              build={() => {
                select(current._id);
                navigate("Builder");
              }}
            />
          )}
        </section>
      </div>
    </>
  );
}
const date = (s) =>
  new Date(s).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
function Detail(props) {
  const { j, data, build } = props;
  const [tab, set] = useState("Overview");
  const p = data.profile,
    student = data.role === "student",
    missing = student ? gaps(p, j) : [];
  const applied = data.apps.filter((a) => a.job === j._id);
  return (
    <>
      <div className="row lead">
        <Mark name={j.company} />
        <div>
          <span>{j.company}</span>
          <h2>{j.title}</h2>
        </div>
      </div>
      <div className="meta">
        <span>
          <MapPin />
          {j.location}
        </span>
        <span>
          <BriefcaseBusiness />
          {j.type}
        </span>
        <span>
          <IndianRupee />
          {j.pay}
        </span>
        <span>
          <CalendarDays />
          Apply by {date(j.deadline)}
        </span>
      </div>
      {student && (
        <div className="fit">
          <div className="ring" style={{ "--percent": score(p, j) + "%" }}>
            <b>{score(p, j)}%</b>
          </div>
          <div>
            <strong>Portfolio match</strong>
            <small>
              {applied.length
                ? "Applied"
                : !accepting(j)
                  ? "Applications closed"
                  : missing.length
                    ? "Check eligibility below"
                    : "Eligible to apply"}{" "}
              · Private to you
            </small>
          </div>
          <button className="primary" onClick={build}>
            {applied.length ? "Build again" : "Build resume"}
            <ArrowUpRight />
          </button>
        </div>
      )}
      <nav>
        {[
          "Overview",
          "Preparation",
          ...(student ? ["My match"] : ["Applications"]),
        ].map((t) => (
          <button
            className={tab === t ? "active" : ""}
            key={t}
            onClick={() => set(t)}
          >
            {t}
          </button>
        ))}
      </nav>
      {tab === "Overview" ? (
        <>
          <h3>About the role</h3>
          <p>{j.description}</p>
          {["required", "preferred"].map(
            (k) =>
              j[k].length > 0 && (
                <React.Fragment key={k}>
                  <h3>{k === "required" ? "Required" : "Preferred"} skills</h3>
                  <div className="tags">
                    {j[k].map((s) => {
                      const has = student && contains(skills(p), s);
                      return (
                        <span className={has ? "good" : ""} key={s}>
                          {has && <Check />}
                          {s}
                        </span>
                      );
                    })}
                  </div>
                </React.Fragment>
              ),
          )}
          <h3>Eligibility</h3>
          <p>
            {j.cgpa}+ CGPA · {j.branches.join(", ") || "All branches"} · Class
            of {j.year} · {j.backlogs} backlogs allowed
          </p>
          {missing.length > 0 && <p className="warn">{missing.join(" · ")}</p>}
          <small>
            {j.stage} · Posted by{" "}
            {j.owner === "staff" ? "placement cell" : "company"}
          </small>
        </>
      ) : tab === "Preparation" ? (
        <Prep {...props} />
      ) : student ? (
        <>
          <p>
            40 points for a skill, 20 each for a contribution, an outcome and a
            supporting link. Required skills carry 80% when preferences exist.
          </p>
          {[...j.required, ...j.preferred].map((t) => (
            <p key={t}>
              {t} · {evidence(p, t)}/100 —{" "}
              {p.items.find((i) => contains(i.tags, t))?.title ||
                "No supporting work"}
            </p>
          ))}
        </>
      ) : (
        <>
          {!applied.length && <p>No applications yet.</p>}
          {applied.map((a) => (
            <details key={a._id}>
              <summary>{a.resume.name}</summary>
              <Document p={a.resume} />
            </details>
          ))}
        </>
      )}
      {data.role === "staff" && <Manage {...props} />}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
