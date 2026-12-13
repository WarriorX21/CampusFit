export const stages = [
  "Applications open",
  "Assessment",
  "Interviews",
  "Offers",
  "Closed",
];
export const sections = [
  "Project",
  "Experience",
  "Certification",
  "Research",
  "Patent",
  "Achievement",
  "Leadership",
  "Coding profile",
  "Education",
];
export const key = (s) => s.trim().toLowerCase();
export const unique = (a) =>
  [...new Map(a.map((s) => [key(s), s.trim()])).values()].filter(Boolean);
export const split = (s) => unique(s.split(","));
export const contains = (a, s) => a.some((x) => key(x) === key(s));
export const skills = (p) =>
  unique([...p.skills, ...p.items.flatMap((i) => i.tags)]);
export function gaps(p, j) {
  return [
    p.cgpa < j.cgpa && "Minimum CGPA " + j.cgpa,
    j.branches.length &&
      !contains(j.branches, p.branch) &&
      "Branch: " + j.branches.join(", "),
    j.year && p.year !== j.year && "Batch " + j.year,
    p.backlogs > j.backlogs && "Maximum backlogs " + j.backlogs,
  ].filter(Boolean);
}
export function evidence(p, tag) {
  const points = p.items
    .filter((i) => contains(i.tags, tag))
    .map(
      (i) =>
        40 +
        20 * Number(Boolean(i.text)) +
        20 * Number(Boolean(i.outcome)) +
        20 * Number(Boolean(i.link)),
    );
  return Math.max(contains(p.skills, tag) ? 40 : 0, ...points);
}
export function score(p, j) {
  const average = (a) => a.reduce((n, t) => n + evidence(p, t), 0) / a.length;
  return Math.round(
    j.preferred.length
      ? average(j.required) * 0.8 + average(j.preferred) * 0.2
      : average(j.required),
  );
}
export function accepting({ stage = stages[0], deadline }, now = Date.now()) {
  return (
    stage === stages[0] && Date.parse(deadline + "T23:59:59.999+05:30") >= now
  );
}
export function draft(p, j) {
  const rank = (t) =>
    contains(j.required, t) ? 4 : contains(j.preferred, t) ? 1 : 0;
  const value = (i) =>
    i.tags.reduce((n, t) => n + rank(t), 0) + Number(Boolean(i.link)) * 0.1;
  return {
    ...p,
    skills: skills(p)
      .sort((a, b) => rank(b) - rank(a))
      .filter((t) => rank(t) > 0)
      .slice(0, 12),
    items: p.items
      .filter((i) => i.tags.some(rank))
      .sort((a, b) => value(b) - value(a))
      .slice(0, 6),
    style: "Modern",
  };
}
export function suggestions(text, extra = []) {
  const words = key(text)
    .replace(/[^a-z0-9+#.]+/g, " ")
    .replace(/\.( |$)/g, " ")
    .split(" ");
  return unique([
    ...extra,
    ..."React,Node.js,Express,MongoDB,JavaScript,TypeScript,SQL,Python,Java,Docker,AWS,Git,Figma,C++,C#,Redis,Excel,Tableau,DBMS,DSA,OOP,CSS,HTML,Go,PostgreSQL,TensorFlow,PyTorch,Kubernetes,Linux".split(
      ",",
    ),
  ]).filter((s) => words.includes(key(s)));
}
export function projectGroups(items) {
  const groups = new Map();
  for (const item of items) {
    const id = item.section === "Project" ? key(item.title) : item;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(item);
  }
  return [...groups.values()];
}
