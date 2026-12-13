import { key, split, suggestions, unique } from "./domain.js";

const headings = [
  [
    /^(?:academic )?(education|qualifications?|academic details)$/i,
    "Education",
  ],
  [
    /^(?:(technical|core|professional) )?(skills|technologies|tech stack)$/i,
    "Skills",
  ],
  [
    /^(?:(personal|academic|selected|technical|relevant|key) )?projects?$/i,
    "Project",
  ],
  [
    /^(?:(work|professional|industry|internship) )?(experience|internships?)$/i,
    "Experience",
  ],
  [/^(certifications?|certificates?|courses)$/i, "Certification"],
  [/^(research|publications?|research papers?)$/i, "Research"],
  [/^patents?$/i, "Patent"],
  [/^(achievements?|awards?|honors)$/i, "Achievement"],
  [/^(leadership|positions of responsibility)$/i, "Leadership"],
  [
    /^(summary|objective|interests|languages|hobbies|references|contact|profile|activities)$/i,
    "Other",
  ],
];
const fields = {
  name: "Name",
  college: "College",
  branch: "Branch",
  year: "Graduation year",
  cgpa: "CGPA",
  backlogs: "Active backlogs",
};
export function missingFields(p) {
  return Object.keys(fields)
    .filter((k) => p[k] == null || p[k] === "")
    .map((k) => fields[k]);
}
function parseEducation(lines) {
  const text = lines.join("\n");
  const campus = lines.find((l) =>
    /\b(university|college|institute|iit|nit|iiit|bits)\b/i.test(l),
  );
  const college = campus
    ?.replace(/^(?:college|institution|university)\s*:\s*/i, "")
    .split(/\s*[|·•]\s*|\s+(?:[-–—]\s+|(?:19|20)\d\d\b|B\.?Tech\b|CGPA\b)/i)[0];
  const major = text
    .match(/\b(?:branch|specialization|major)\s*:\s*([A-Za-z &]+)/i)?.[1]
    ?.split(/\s+(?:CGPA|graduation|year|backlogs)\b/i)[0];
  const branches = [
    ["CSE", /computer science|computer engineering|\bCSE\b/i],
    ["IT", /[Ii]nformation [Tt]echnology|INFORMATION TECHNOLOGY|\bIT\b/],
    ["ECE", /electronics and communication|\bECE\b/i],
    ["EEE", /electrical and electronics|\bEEE\b/i],
    ["ME", /mechanical engineering|\bME\b/i],
    ["CE", /civil engineering|\bCE\b/i],
  ];
  const branch =
    branches.find(([, pattern]) => pattern.test(major || text))?.[0] ||
    major?.trim();
  const year =
    text.match(
      /(?:graduation(?: year)?|class of|expected|passing year|year of passing)\s*[:\-]?\s*(?:[A-Za-z]+\.? )?(20\d\d)\b/i,
    )?.[1] ||
    text.match(
      /\b20\d\d\s*(?:[-–—]|to)\s*(?:[A-Za-z]+\.? )?(20\d\d)\b/i,
    )?.[1] ||
    text.match(/\b20\d\d\b/)?.[0];
  const grade =
    text.match(
      /\bCGPA\s*(?:[:=\-]|of)?\s*(\d{1,2}(?:\.\d+)?)(?:\s*\/\s*(\d+))?/i,
    ) || text.match(/\b(\d{1,2}(?:\.\d+)?)\s*\/\s*(10)\b/);
  const result = {};
  if (college && college.length <= 120) result.college = college;
  if (branch && branch.length <= 120) result.branch = branch;
  if (year) result.year = Number(year);
  if (grade && (!grade[2] || grade[2] === "10") && Number(grade[1]) <= 10)
    result.cgpa = Number(grade[1]);
  return result;
}
export function importResume(text, current) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const blocks = { Header: [] };
  let section = "Header";
  for (const line of lines) {
    const label = line.replace(/:$/, "");
    const heading = headings.find(([pattern]) => pattern.test(label));
    if (heading) section = heading[1];
    else if (/^(?:technical )?skills\s*:/i.test(line)) {
      section = "Skills";
      (blocks.Skills ??= []).push(line.split(":").slice(1).join(":"));
    } else (blocks[section] ??= []).push(line);
  }
  const found = parseEducation(blocks.Education || blocks.Header);
  const first = blocks.Header[0]
    ?.replace(/^(?:name|full name)\s*:\s*/i, "")
    .split(/[|·]/)[0]
    .trim();
  if (
    first &&
    /^[\p{L}.'’-]+(?: [\p{L}.'’-]+){1,4}$/u.test(first) &&
    !/(resume|curriculum|university|college|engineer|developer)/i.test(first)
  )
    found.name = first;
  const email = text.match(/[\w.+-]+@[\w.-]+\.[a-z]+/i)?.[0];
  if (email) found.email = email;
  const backlog = text.match(
    /\b(?:active )?backlogs?\s*[:=-]\s*(none|nil|\d{1,2})\b/i,
  );
  if (backlog && (Number(backlog[1]) || 0) <= 50)
    found.backlogs = Number(backlog[1]) || 0;
  else if (/\bno (?:active )?backlogs?\b/i.test(text)) found.backlogs = 0;
  const p = { ...current, items: [...current.items] };
  for (const [k, v] of Object.entries(found))
    if (p[k] == null || p[k] === "") p[k] = v;
  const listed = (blocks.Skills || [])
    .flatMap((l) => l.replace(/^[^:]*:/, "").split(/[,;|·•]/))
    .map((s) => s.trim())
    .filter((s) => s.length <= 45 && s.split(" ").length <= 4);
  const existing = split(current.skills);
  const tags = unique([...existing, ...listed, ...suggestions(text)]).slice(
    0,
    Math.max(existing.length, 60),
  );
  p.skills = tags.join(", ");
  for (const [section, rows] of Object.entries(blocks)) {
    if (["Header", "Skills", "Education", "Other"].includes(section)) continue;
    let title = "",
      body = "";
    function flush() {
      const contribution = body.replace(/\s*Evidence\s*↗?$/i, "").trim();
      body = "";
      if (
        !title ||
        !contribution ||
        title.length > 120 ||
        contribution.length > 480 ||
        p.items.length >= 100
      )
        return;
      if (
        p.items.some(
          (i) =>
            i.section === section &&
            key(i.title) === key(title) &&
            [i.text, i.text + " " + i.outcome].some(
              (t) => key(t) === key(contribution),
            ),
        )
      )
        return;
      const link = contribution
        .match(/https?:\/\/[^\s]+/i)?.[0]
        ?.replace(/[.,;)]+$/, "");
      p.items.push({
        section,
        title,
        text: contribution,
        tags: suggestions(contribution, tags).slice(0, 60).join(", "),
        outcome: "",
        link: link && link.length <= 300 && URL.canParse(link) ? link : "",
      });
    }
    const bullet = /^[•●▪◦‣*-]\s*/;
    for (const [index, row] of rows.entries()) {
      if (
        ["Certification", "Achievement", "Patent", "Research"].includes(
          section,
        ) &&
        !bullet.test(rows[index + 1] || "") &&
        !title
      ) {
        const [label, ...rest] = row
          .replace(bullet, "")
          .split(/\s+[–—-]\s+|:\s+/);
        title = rest.length ? label : section;
        body = rest.length ? rest.join(" ") : row;
        flush();
        title = "";
        continue;
      }
      if (bullet.test(row) && title) {
        flush();
        body = row.replace(bullet, "");
        continue;
      }
      if (
        !title ||
        (bullet.test(rows[index + 1] || "") &&
          !bullet.test(row) &&
          row.length < 100 &&
          !/[.!?↗]$/.test(row) &&
          (!body || /^[\p{Lu}\d]/u.test(row) || /[.!?]$/.test(body)))
      ) {
        flush();
        const pair = row.replace(bullet, "").split(/\s+[–—-]\s+|:\s+/);
        title = pair.shift();
        body = pair.join(" ");
      } else body += (body ? " " : "") + row;
    }
    flush();
  }
  return p;
}
