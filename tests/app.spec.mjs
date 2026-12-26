/* The Requirements page, driven headless against envelopes captured from live view runs (tests/verify.py --capture).
 * A call with no fixture throws: a missing capture must fail, never pass as "no rows". */
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "apps", "requirements.html"), "utf8");
const captured = JSON.parse(readFileSync(join(here, "fixtures", "envelopes.json"), "utf8"));
const STATUS = 'view:RequirementStatus:{"days":7}', LIMIT = '{"key":"payments-policy/limit"}';
const rows = captured[STATUS].data.filter((r) => r.realm === "payments-policy");
const env = (key, data) => ({ ...captured[key], data });
const base = { [STATUS]: env(STATUS, rows) };
const FAILED = { __fail: "the world could not be read" };

const stub = (fixtures, delays) => `window.__calls = [];
  window.__fx = ${JSON.stringify(fixtures)};
  window.embabel = (() => {
    const delays = ${JSON.stringify(delays)};
    const invoke = async (id, args) => {
      const k = 'view:' + id + ':' + JSON.stringify(Object.fromEntries(Object.entries(args || {}).sort()));
      window.__calls.push(k);
      if (delays[id]) await new Promise((r) => setTimeout(r, delays[id]));
      const e = window.__fx[k];
      if (!e) throw new Error('NO FIXTURE for ' + k);
      if (e.__fail) throw new Error(e.__fail);
      return structuredClone(e);
    };
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    return { views: { invoke }, html: { escape: esc }, cache: { invalidate() {}, clear() {} },
      format: { number: (n) => new Intl.NumberFormat('en').format(n), date: (d, o) => new Intl.DateTimeFormat('en', o).format(new Date(d)) } };
  })();`;

async function open(page, { fixtures = {}, delays = {} } = {}) {
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.clock.install();
  await page.route("https://app.test/**", (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path.endsWith("embabel.js")) return r.fulfill({ contentType: "text/javascript", body: stub({ ...captured, ...base, ...fixtures }, delays) });
    if (path.endsWith("theme.css")) return r.fulfill({ contentType: "text/css", body: "" });
    return r.fulfill({ contentType: "text/html", body: html });
  });
  await page.goto("https://app.test/apps/requirements/requirements.html");
  return errors;
}
const card = (page, id) => page.locator(`.req[data-key="payments-policy/${id}"]`);

test("every requirement is listed under its document with its state, worst first", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator(".req")).toHaveCount(rows.length);
  await expect(page.locator("#list h2")).toContainText("Payments policy");
  await expect(page.locator(".req .chip").first()).toHaveText("Failing");
  await expect(card(page, "notice")).toContainText("Still needs: action");
  await expect(card(page, "balance")).toContainText("Reworded since");
  expect(errors).toEqual([]);
});

test("a requirement opens on what broke it, the document's words and what was decided", async ({ page }) => {
  const errors = await open(page);
  await card(page, "limit").getByRole("button").first().click();
  await expect(card(page, "limit").locator("table:not(.examples) tr")).toHaveCount(1 + captured['view:RequirementBreaks:{"days":7,"key":"payments-policy/limit"}'].data.length);
  await expect(card(page, "limit")).toContainText("p1");
  await expect(card(page, "limit").locator("blockquote")).toContainText("20% of the balance");
  await expect(card(page, "limit")).toContainText("Rejected: One fixed amount");
  await card(page, "limit").getByRole("button").first().click();
  await expect(card(page, "limit").locator(".detail")).toHaveCount(0);
  expect(errors).toEqual([]);
});

for (const [id, says] of [["approval", /^Build requirement payments-policy\/approval/], ["notice", /^Finish .*It still needs: action/], ["balance", /^Check .*reworded after PolicyBalances/],
  ["limit", /^Find out why records break .*before you change anything/], ["least", /^Find out why the rule .*disagrees with its examples.*which is wrong/], ["weekend", /^Help me settle this open question/]]) {
  test(`the prompt for a coding agent fits the state: ${id}`, async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "https://app.test" });
    await open(page);
    await card(page, id).getByRole("button").first().click();
    await card(page, id).getByRole("button", { name: "Copy" }).first().click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toMatch(says);
    expect(copied).toContain("build-a-requirement skill");
  });
}

test("a built requirement offers nothing to build, and a tap on a state shows only that state", async ({ page }) => {
  await open(page);
  await card(page, "listed").getByRole("button").first().click();
  await expect(card(page, "listed").locator("blockquote")).toBeVisible();
  await expect(card(page, "listed").locator(".prompt")).toHaveCount(0);
  await page.locator('[data-filter="missing"]').click();
  await expect(page.locator(".req")).toHaveCount(1);
  await page.locator('[data-filter="missing"]').click();
  await expect(page.locator(".req")).toHaveCount(rows.length);
});

test("what a coding agent builds shows by itself, and an open requirement stays open", async ({ page }) => {
  await open(page);
  await card(page, "approval").getByRole("button").first().click();
  await expect(card(page, "approval").locator(".prompt")).toBeVisible();
  const next = rows.map((r) => (r.id === "approval" ? { ...r, state: "built", implementedBy: ["action hold-payment"] } : r));
  await page.evaluate(([k, e]) => { window.__fx[k] = e; }, [STATUS, env(STATUS, next)]);
  await page.clock.runFor(21000);
  await expect(card(page, "approval").locator(".chip").first()).toHaveText("Built");
  await expect(card(page, "approval").locator(".detail")).toBeVisible();
});

test("the page answers at once while a requirement is still being read", async ({ page }) => {
  await open(page, { delays: { RequirementSource: 5000 } });
  await card(page, "limit").getByRole("button").first().click();
  await expect(card(page, "limit")).toContainText("Reading…");
  await card(page, "approval").getByRole("button").first().click();
  await expect(card(page, "approval").locator(".detail")).toBeVisible();
  await page.clock.runFor(6000);
  await expect(card(page, "limit")).toContainText("p1");
  await expect(card(page, "approval")).toContainText("acme/bank#12");
});

test("what carries a requirement out is shown with its code and where it is written", async ({ page }) => {
  const key = (id) => `view:RequirementParts:{"key":"payments-policy/${id}"}`;
  const app = { kind: "ConfigApp", name: "pay.html", realm: "payments-policy", file: "apps/pay.html", line: 1, code: null, url: "/apps/payments-policy/pay.html", language: null, outdated: false };
  await open(page, { fixtures: { [key("balance")]: env(key("balance"), [...captured[key("balance")].data, app, { ...app, kind: "ConfigAction", name: "tell", url: null, file: null, line: null }]) } });
  await card(page, "limit").getByRole("button").first().click();
  await expect(card(page, "limit").locator(".part summary")).toContainText("rule too_large Prolog · functions/checks.pl, line 1");
  await expect(card(page, "limit").locator(".part pre")).toContainText("X > 0.2 * B");
  await card(page, "balance").getByRole("button").first().click();
  await expect(card(page, "balance").locator(".part", { hasText: "app pay.html" })).toHaveCount(1);
  await expect(card(page, "balance").getByRole("link", { name: "Open it" })).toHaveAttribute("href", app.url);
  await expect(card(page, "balance")).toContainText("action tell Its code cannot be shown");
  await expect(card(page, "balance").locator("summary")).toContainText("made for the earlier words");
});

test("the examples a requirement is tested on are shown with what each decides, and nobody's agreement is made up", async ({ page }) => {
  const next = rows.map((r) => (r.id === "limit" ? { ...r, state: "tested", breaks: 0 } : r));
  await open(page, { fixtures: { [STATUS]: env(STATUS, next) } });
  await expect(card(page, "positive").locator(".chip")).toHaveText("Tested");
  await expect(card(page, "limit").locator(".chip")).toHaveText("Tested, not agreed");
  await expect(card(page, "limit")).toContainText("Every example passes. 2 examples nobody has agreed to yet");
  await card(page, "limit").getByRole("button").first().click();
  const shown = card(page, "limit").locator(".examples");
  await expect(shown.locator("tr", { hasText: "just over" })).toContainText(/Account a1: balance 1000Payment p1: account a1, amount 201p1PassNobody yet/);
  await expect(shown.locator("tr", { hasText: "exactly 20%" })).toContainText(/nonePass/);
  await expect(card(page, "limit").locator(".prompt span").last()).toContainText(/I have read and agree with these examples .*"exactly 20%" \([0-9a-f]{8}\), "just over"/);
  await card(page, "positive").getByRole("button").first().click();
  await expect(card(page, "positive").locator(".examples")).toContainText("the finance lead2026-06-01");
  await expect(card(page, "positive").locator(".prompt")).toHaveCount(0);
  await card(page, "least").getByRole("button").first().click();
  await expect(card(page, "least").locator(".examples")).toContainText("FailP1 should be found against it, and no rule finds that");
  await expect(card(page, "least").locator(".prompt")).toHaveCount(1);
});

test("with no requirements it says so and how to bring some in", async ({ page }) => {
  await open(page, { fixtures: { [STATUS]: env(STATUS, []) } });
  await expect(page.locator("#list")).toContainText("No realm in this world has any requirements yet");
  await expect(page.locator(".prompt")).toContainText("Import the specification");
});

test("a failure is shown, is not retried in a loop, and can be tried again", async ({ page }) => {
  await open(page, { fixtures: { [STATUS]: FAILED } });
  await expect(page.locator(".state.err")).toContainText("the world could not be read");
  await page.clock.runFor(90000);
  expect((await page.evaluate(() => window.__calls)).length).toBe(1);
  await page.evaluate(([k, e]) => { window.__fx[k] = e; }, [STATUS, env(STATUS, rows)]);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".req")).toHaveCount(rows.length);
});

test("one requirement that cannot be read leaves the rest", async ({ page }) => {
  await open(page, { fixtures: { [`view:RequirementSource:${LIMIT}`]: FAILED } });
  await card(page, "limit").getByRole("button").first().click();
  await expect(card(page, "limit")).toContainText("Could not be read");
  await expect(page.locator(".req")).toHaveCount(rows.length);
});

test("text from a realm is shown and never run", async ({ page }) => {
  const evil = rows.map((r, i) => (i ? r : { ...r, text: '<img src=x onerror="window.__hit=1">"quoted"' }));
  await open(page, { fixtures: { [STATUS]: env(STATUS, evil) } });
  await expect(page.locator("#list")).toContainText("<img src=x");
  expect(await page.evaluate(() => window.__hit)).toBeUndefined();
});

test("How it works and the badge are there", async ({ page }) => {
  await open(page);
  await expect(page.locator("#how-it-works")).toBeHidden();
  await page.getByRole("link", { name: "How it works" }).click();
  await expect(page.locator("#how-it-works pre")).toHaveCount(7);
  await expect(page.locator("#embabel-badge a")).toHaveAttribute("href", /worlds\.embabel\.com/);
  await expect(page.locator("#embabel-badge")).toBeInViewport();
});
