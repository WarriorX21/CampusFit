import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  BriefcaseBusiness,
  BookOpen,
  Orbit,
  Triangle,
  Component,
  Activity,
  Building2,
  X,
  ArrowLeft,
  LockKeyhole,
  Search,
  MapPin,
  CalendarDays,
  ChevronDown,
  ArrowRight,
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
import {
  Portfolio,
  Listing,
  Manage,
  Auth,
  Enrollment,
  Prep,
} from "./forms.jsx";
import { Builder, Document } from "./resume.jsx";
import { createDemo } from "./demo.js";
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
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw Error("The server didn't respond. Try again.");
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}
const roles = {
  student: "Student",
  staff: "Staff",
};
function App() {
  const [data, set] = useState({}),
    [page, go] = useState("Opportunities"),
    [selected, select] = useState(""),
    [message, say] = useState(""),
    [busy, setBusy] = useState(false),
    [menu, toggle] = useState(false),
    [external, setExternal] = useState();
  const account = useRef(null);
  const sandbox = useRef(null);
  useEffect(() => {
    if (!menu) return;
    function close(e) {
      if (e.key === "Escape") {
        toggle(false);
        account.current?.querySelector("button")?.focus();
      }
      if (e.type === "pointerdown" && !account.current?.contains(e.target))
        toggle(false);
    }
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", close);
    };
  }, [menu]);
  async function run(task) {
    if (busy) return;
    setBusy(true);
    say("");
    try {
      await task();
    } catch (e) {
      say(
        e.message === "Failed to fetch"
          ? "Connection lost. Check your network and try again."
          : e.message,
      );
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    set(await (sandbox.current || api)("state"));
  }
  useEffect(() => {
    run(refresh);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page]);
  const { role, profile, jobs = [], apps = [] } = data;
  const student = role === "student";
  function navigate(page) {
    go(page);
    toggle(false);
    say("");
  }
  async function save(path, body, msg, next) {
    return run(async () => {
      if (sandbox.current && path === "logout") {
        sandbox.current = null;
        set({ demo: false });
        navigate("Login");
        return;
      }
      const result = await (sandbox.current || api)(path, body);
      await refresh();
      if (next) navigate(next);
      say(msg);
      return result;
    });
  }
  const login = (credentials) => {
    if (credentials.demoRole && !data.demo) sandbox.current = createDemo();
    select("");
    setExternal(null);
    save("login", credentials, "", "Opportunities");
  };
  const j =
    selected === "external"
      ? external
      : jobs.find((i) => i._id === selected) || jobs[0];
  const tabs = student
    ? profile
      ? ["Opportunities", "Portfolio", "Applications", "Enrollment"]
      : ["Portfolio"]
    : ["Opportunities", "Post role", "Enrollment"];
  const props = { data, save, api, run, say, navigate, j, profile, select };
  return (
    <>
      <header>
        <div className="bar">
          <button className="brand" onClick={() => navigate("Opportunities")}>
            <BookOpen />
            CampusFit
          </button>
          {role && (
            <>
              <nav aria-label="Main">
                {tabs.map((title) => (
                  <button
                    key={title}
                    aria-current={
                      (student && !profile ? "Portfolio" : page) === title
                        ? "page"
                        : undefined
                    }
                    onClick={() => navigate(title)}
                  >
                    {title}
                  </button>
                ))}
              </nav>
              <div className="account" ref={account}>
                <button
                  aria-label={"Account · " + (profile?.name || data.name)}
                  onClick={() => toggle(!menu)}
                  aria-expanded={menu}
                >
                  <b>
                    {(profile?.name || data.name)
                      .split(" ")
                      .map((n) => n[0])
                      .slice(0, 2)
                      .join("")
                      .toUpperCase()}
                  </b>
                  <span>
                    {profile?.name || data.name}
                    <small>
                      {data.name === roles[role]
                        ? data.demo
                          ? "Demo"
                          : "Staff"
                        : roles[role] + (data.demo ? " · Demo" : "")}
                    </small>
                  </span>
                  <ChevronDown />
                </button>
                {menu && (
                  <aside className="panel">
                    {data.demo &&
                      Object.entries(roles).map(([k, v]) => (
                        <button key={k} onClick={() => login({ demoRole: k })}>
                          {v} demo
                        </button>
                      ))}
                    <button onClick={() => save("logout", {}, "", "Login")}>
                      {sandbox.current ? "Exit demo" : "Sign out"}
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
          <div className="alert" role="alert">
            {message}
            <button aria-label="Dismiss" onClick={() => say("")}>
              <X />
            </button>
          </div>
        )}
        {busy && (
          <div className="loading" role="status">
            Working…
          </div>
        )}
        {data.demo === undefined ? (
          busy ? (
            <p>Connecting to campus…</p>
          ) : (
            <button onClick={() => run(refresh)}>Retry connection</button>
          )
        ) : !role || page === "Login" ? (
          <Auth {...props} login={login} busy={busy} />
        ) : page === "Portfolio" || (student && !profile) ? (
          <Portfolio {...props} />
        ) : page === "Enrollment" ? (
          <Enrollment {...props} />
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
          <section className="applications">
            <h1>Applications</h1>
            {!apps.length && (
              <>
                <p>
                  You haven’t applied yet. Pick a role and build your resume to
                  get started.
                </p>
                <button
                  className="primary"
                  onClick={() => navigate("Opportunities")}
                >
                  Browse roles <ArrowRight />
                </button>
              </>
            )}
            {apps.map((a) => {
              const job = jobs.find((j) => j._id === a.job);
              return (
                <details key={a._id}>
                  <summary>
                    <span>
                      <strong>{job?.title}</strong> · {job?.company}
                    </span>
                    <span>{job?.stage}</span>
                    <span>
                      Applied{" "}
                      {new Date(a.date).toLocaleDateString("en-IN", {
                        dateStyle: "medium",
                      })}
                    </span>
                  </summary>
                  <Document p={a.resume} />
                </details>
              );
            })}
          </section>
        ) : (
          <Board {...props} key={role} />
        )}
      </main>
    </>
  );
}
function Mark({ name }) {
  const Icon =
    [Orbit, Layers, Triangle, Component, Activity][
      ["Orbit", "Layers", "Vertex", "Forma", "Pulse"].indexOf(name)
    ] || Building2;
  return <Icon className="mark" aria-hidden="true" />;
}
function Board({ data, navigate, select, j, ...rest }) {
  const { role, jobs, profile, apps } = data;
  const student = role === "student";
  const [q, search] = useState(""),
    [filter, setFilter] = useState("All roles");
  const list = jobs.filter(
    (i) =>
      [i.company, i.title, i.location, ...i.required, ...i.preferred]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()) &&
      (filter === "All roles" ||
        (filter === "Eligible" ? !gaps(profile, i).length : i.type === filter)),
  );
  const current = list.find((i) => i._id === j?._id) || list[0];
  const choose = (id) => {
    select(id);
    if (innerWidth <= 850)
      requestAnimationFrame(() => {
        const detail = document.getElementById("detail");
        detail.focus({ preventScroll: true });
        detail.scrollIntoView();
      });
  };
  return (
    <>
      <section className="page-title">
        <h1>Opportunities</h1>
        {profile && <span>Class of {profile.year}</span>}
        <button onClick={() => navigate(student ? "External JD" : "Post role")}>
          <Plus />
          {student ? "Match external JD" : "Post role"}
        </button>
      </section>
      <div className="board">
        <section className="results" id="results" aria-label="Job listings">
          <div className="filters">
            <label>
              <Search />
              <input
                type="search"
                aria-label="Search jobs"
                placeholder="Search roles or skills"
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
          <div className="count" aria-live="polite">
            {list.length} {list.length === 1 ? "opportunity" : "opportunities"}
          </div>
          {list.map((i) => (
            <button
              key={i._id}
              className="card"
              aria-pressed={current === i}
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
        <section
          id="detail"
          className="detail"
          tabIndex={-1}
          aria-label="Role details"
        >
          {!current ? (
            jobs.length ? (
              <>
                <h2>No matching roles</h2>
                <p>Try another search or choose a different filter.</p>
              </>
            ) : (
              <>
                <h2>No roles yet</h2>
                <p>
                  {student
                    ? "Published opportunities will appear here. You can still match an external JD."
                    : "Post a role to start reviewing applications."}
                </p>
              </>
            )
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
      <a className="back" href="#results">
        <ArrowLeft />
        All roles
      </a>
      <div className="lead">
        <h2>{j.title}</h2>
        <span>
          <Mark name={j.company} />
          {j.company}
        </span>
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
          <div>
            <strong>{score(p, j)}% portfolio match</strong>
            <small>
              {applied.length
                ? "Applied"
                : !accepting(j)
                  ? "Applications closed"
                  : missing.length
                    ? "Check eligibility"
                    : data.seasons.some((s) => s.year === j.year && s.enrolled)
                      ? "Eligible to apply"
                      : "Enrollment required"}
              <span>
                <LockKeyhole />
                Private to you
              </span>
            </small>
          </div>
          <button className="primary" onClick={build}>
            {applied.length ? "Build again" : "Build resume"}
            <ArrowRight />
          </button>
        </div>
      )}
      <nav aria-label="Role information">
        {[
          "Overview",
          "Preparation",
          ...(student ? ["My match"] : ["Applications"]),
        ].map((t) => (
          <button
            aria-current={tab === t ? "page" : undefined}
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
            <div className="evidence" key={t}>
              <strong>{t}</strong>
              <span>
                {p.items.find((i) => contains(i.tags, t))?.title ||
                  "No supporting work"}
              </span>
              <b>{evidence(p, t)}/100</b>
            </div>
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
