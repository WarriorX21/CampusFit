import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { testDatabase } from "./database.js";
import { createApp } from "../server/app.js";
const { db, close } = await testDatabase();
const app = await createApp(db);
const server = app.listen(0, "127.0.0.1");
let b;
try {
  b = await chromium.launch({ channel: "chrome" });
  const p = await b.newPage({
    baseURL: "http://127.0.0.1:" + server.address().port,
    viewport: { width: 1440, height: 1000 },
  });
  p.setDefaultTimeout(4500);
  p.on("console", (m) => console.log(m.text()));
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  async function checkLayout(name) {
    const size = p.viewportSize();
    for (const width of [360, 768, 1024, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      await p.evaluate(() => document.fonts.ready);
      assert.equal(
        await p.evaluate(() => document.body.scrollWidth),
        width,
        name + " overflow at " + width,
      );
      if (width === 360 || width === 1440)
        await p.screenshot({
          path: ".local/" + name + width + ".png",
          fullPage: true,
          animations: "disabled",
        });
    }
    await p.setViewportSize(size);
  }
  await p.goto("http://127.0.0.1:" + server.address().port);
  const live = await b.newPage({ viewport: { width: 390, height: 844 } });
  live.setDefaultTimeout(5000);
  const calls = [];
  await live.route("**/api/**", (route) => {
    calls.push(route.request().url());
    return route.fulfill({ json: { demo: false } });
  });
  await live.goto(p.url());
  const demoClick = (name) =>
    live.getByRole("button", { name, exact: true }).click();
  await demoClick("Student demo");
  await demoClick("Build resume");
  await demoClick("Apply now");
  await live.getByText("Application submitted").waitFor();
  await live.locator(".account button").first().click();
  await demoClick("Staff demo");
  await live.locator("#detail nav").getByText("Applications").click();
  await live.getByText("Aarav Shah", { exact: true }).first().waitFor();
  await live.locator(".account button").first().click();
  await demoClick("Exit demo");
  await demoClick("Staff demo");
  await live.locator("#detail nav").getByText("Applications").click();
  await live.getByText("No applications yet.").waitFor();
  assert.equal(calls.length, 1);
  await live.close();
  console.log(
    "Public demos share a tab, reset on exit and make no extra API calls",
  );
  await checkLayout("login");
  assert.equal(await p.getByRole("button", { name: /company/i }).count(), 0);
  await click("Create account");
  await p.getByLabel("Full name").fill("Example Student");
  await p.getByLabel("Email", { exact: true }).fill("test.student@example.com");
  await p.getByLabel("Password").fill("student-example");
  await click("Register");
  await p.getByText(/Account created/).waitFor();
  await p.getByLabel("Email", { exact: true }).fill("test.student@example.com");
  await p.getByLabel("Password").fill("student-example");
  await click("Sign in");
  await p.locator("input[type=file]").setInputFiles({
    name: "profile.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "Test Name\nEducation\nExample College\nB.Tech in Information Technology\n2023 - 2027\nCGPA: 8.4\nProjects\nStore\n• Built React storefronts.",
    ),
  });
  await p.getByText(/Still needed/).waitFor();
  assert.equal(await p.inputValue("input[name=college]"), "Example College");
  assert.equal(await p.inputValue("input[name=branch]"), "IT");
  assert.equal(await p.inputValue("input[name=year]"), "2027");
  assert.equal(await p.inputValue("input[name=cgpa]"), "8.4");
  assert.equal(await p.inputValue("input[name=title]"), "Store");
  await p.getByLabel("Active backlogs").fill("0");
  await click("Save portfolio");
  await click("Enrollment");
  await click("Enroll now");
  await p.getByText("Enrolled", { exact: true }).waitFor();
  await p.locator(".account button").first().click();
  await click("Sign out");
  await click("Student demo");
  await p.waitForSelector(".card");
  await checkLayout("board");
  await p.screenshot({
    path: "docs/opportunities.png",
    animations: "disabled",
  });
  await p.getByLabel("Search jobs").fill("nonexistent");
  await p.getByText("No matching roles").waitFor();
  await p.getByLabel("Search jobs").fill("");
  await p.getByLabel("Filter roles").selectOption("Eligible");
  assert.equal(await p.locator(".card").count(), 4);
  await p.getByLabel("Filter roles").selectOption("All roles");
  await click("My match");
  await checkLayout("evidence");
  await click("Preparation");
  await p.waitForSelector("textarea");
  await checkLayout("prep");
  await p.getByLabel(/Anonymous advice/).fill("Practice joins");
  await click("Send for review");
  await p.getByText("Sent for moderation").waitFor();
  await click("Build resume");
  await p.waitForSelector(".sheet");
  await checkLayout("builder");
  await p.screenshot({ path: "docs/resume.png" });
  const pdf = await p.pdf({
    preferCSSPageSize: true,
    path: ".local/resume.pdf",
  });
  assert.equal(pdf.toString("latin1").match(/\/Type \/Page\b/g).length, 1);
  await p.locator(".controls select").selectOption("Classic");
  const project = p.locator(".project").first();
  assert.match(await project.locator("summary").innerText(), /2 of 2/);
  await project.locator("summary").click();
  await project.locator("input").first().uncheck();
  assert.match(await project.locator("summary").innerText(), /1 of 2/);
  await click("Apply now");
  await p.getByText("Application submitted", { exact: false }).waitFor();
  await p.locator("summary").click();
  assert.ok(await p.locator(".Classic").isVisible());
  await checkLayout("applications");
  await click("Portfolio");
  await checkLayout("portfolio");
  await p.locator("input[name=college]").clear();
  await p.locator("input[type=file]").setInputFiles(".local/resume.pdf");
  await p.getByText(/Resume imported/).waitFor();
  assert.equal(
    await p.inputValue("input[name=college]"),
    "Lakeview Institute of Technology",
  );
  assert.equal(await p.locator("input[name=title]").count(), 5);
  console.log("PDF import and export OK");
  await click("Opportunities");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.screenshot({ path: ".local/mobile.png" });
  assert.equal(await p.evaluate(() => document.body.scrollWidth), 390);
  await p.locator(".account button").first().click();
  await click("Staff demo");
  await p.locator("#detail nav").getByText("Applications").click();
  await p.locator("summary").click();
  await p.getByText("aarav@example.com", { exact: false }).first().waitFor();
  await click("Post role");
  await p.waitForSelector("textarea");
  await checkLayout("post");
  await p.getByLabel("Company").fill("Orbit");
  await p.getByLabel("Job title").fill("Test engineer");
  await p.getByLabel("Location").fill("Remote");
  await p.getByLabel("Compensation").fill("12 LPA");
  await p.getByLabel("Apply by").fill("2099-01-01");
  await p.getByLabel("Paste job description").fill("Write JavaScript tests");
  await click("+ JavaScript");
  await click("Publish role");
  await p.getByText("Role published").waitFor();
  await checkLayout("staff");
  await click("Preparation");
  await click("approve");
  await p.getByText("Review saved").waitFor();
  await p.getByText("Test engineer", { exact: true }).first().click();
  await click("Save changes");
  await p.getByText("Listing updated").waitFor();
  await click("Enrollment");
  await checkLayout("enrollment");
  await p.getByLabel("Graduation year").fill("2028");
  await click("Create enrollment");
  await p.getByText("Campus placements · 2028").waitFor();
  await p.getByText("2 enrolled", { exact: true }).waitFor();
  console.log("Staff OK");
  await p.locator(".account button").first().click();
  await click("Student demo");
  await p.getByText("Test engineer", { exact: true }).first().waitFor();
  await click("Match external JD");
  await checkLayout("external");
  await p.getByLabel("Company").fill("Example");
  await p.getByLabel("Job title").fill("Data Engineer");
  await p.getByLabel("Paste job description").fill("Python, SQL");
  await click("+ Python");
  await click("Tailor resume");
  await p.getByText("Transit Atlas", { exact: true }).last().waitFor();
  assert.equal(await p.getByText("Apply now").count(), 0);
  console.log("External JD OK");
  await click("Portfolio");
  await p.route("https://api.github.com/repos/demo/test", (route) =>
    route.fulfill({
      json: {
        name: "Test project",
        description: "Built a dashboard",
        topics: ["react"],
        language: "JavaScript",
        html_url: "https://github.com/demo/test",
      },
    }),
  );
  await p.getByLabel("Public GitHub repository").fill("demo/test");
  await click("Import GitHub");
  await p.getByText("Project · Test project").waitFor();
  await click("Save portfolio");
  await p.waitForSelector(".card");
  const profile = (await (await p.request.get("/api/state")).json()).profile;
  assert.equal(profile.items.at(-1).title, "Test project");
  profile.items = Array.from({ length: 6 }, (_, i) => ({
    ...profile.items[0],
    title: "Project " + i,
    text: "Designed an accessible website. ".repeat(15),
    outcome: "Impact ".repeat(25),
  }));
  assert.ok((await p.request.post("/api/profile", { data: profile })).ok());
  await p.reload();
  await click("Build again");
  await p.getByText("Remove content to fit one page").waitFor();
  assert.ok(await p.getByRole("button", { name: "Print / PDF" }).isDisabled());
  assert.deepEqual(errors, []);
  console.log("Mock GitHub import and overflow OK");
} finally {
  await b?.close();
  server.close();
  await close();
}
