/* The map, driven headless against envelopes captured from live view runs. */
import { expect, test } from "@playwright/test";
import { captured, env, FAILED, openApp } from "./harness.mjs";

const ENTITIES = 'view:LayerEntities:{"system":true}', TIES = 'view:LayerRelationships:{"system":true}', PARTS = "view:LayerParts:{}", STATUS = 'view:RequirementStatus:{"days":7}';
const asked = env(STATUS, captured[STATUS].data.filter((r) => r.realm === "payments-policy"));
const open = (page, { fixtures = {}, ...rest } = {}) => openApp(page, "layer.html", { fixtures: { [STATUS]: asked, ...fixtures }, ...rest });
const box = (page, id) => page.locator(`#map [data-node="${id}"]`);
const line = (page, from, to) => page.locator(`#map g[data-ends="${from}|${to}"]`);
const rule = captured[PARTS].data.find((p) => p.name === "too_large");
const RULE = "p ConfigRule " + rule.id;

test("the whole world is its realms, with what each holds and whose entities each uses", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator("#lede")).toContainText("2 entities joined by 2 relationships");
  await expect(box(page, "payments-policy")).toContainText("2 entities, 2 rules");
  await expect(box(page, "requirements")).toContainText("12 views2 apps");
  await expect(line(page, "requirements", "*")).toHaveCount(1); // these views read the schema, which is built in
  await expect(line(page, "payments-policy", "*")).toHaveCount(0); // every query starts at the user: no news
  expect(errors).toEqual([]);
});

test("from the world to a realm to an entity, and back by the browser's own button", async ({ page }) => {
  const errors = await open(page);
  await box(page, "payments-policy").click();
  await expect(line(page, "Payment", "Account")).toContainText("FROM");
  await expect(page.locator(".kinds").first()).toContainText("too_large");
  await box(page, "Payment").click();
  await expect(box(page, "e Payment")).toHaveClass(/focus/);
  await expect(page.locator("#crumbs")).toHaveText("Whole world › payments-policy › Payment");
  await page.goBack();
  await expect(line(page, "Payment", "Account")).toHaveCount(1);
  await page.goBack();
  await expect(box(page, "requirements")).toBeVisible();
  expect(errors).toEqual([]);
});

test("an entity is traced to what was asked for and to what fetches it", async ({ page }) => {
  const errors = await open(page, { at: "#/entity/Payment" });
  await expect(line(page, "q payments-policy/limit", RULE)).toHaveCount(1);
  await expect(line(page, RULE, "e Payment")).toHaveCount(1);
  await expect(line(page, RULE, "e Account")).toHaveCount(1);
  await expect(line(page, "e Payment", "f payments")).toHaveCount(1);
  await expect(line(page, "e Account", "f accounts")).toHaveCount(1);
  await expect(page.locator("#detail .has tr", { hasText: "amount" })).toContainText("too_large");
  await expect(page.locator("#detail")).toContainText("(AssistantUser)-[:MADE_PAYMENT]->(Payment)");
  await expect(page.locator("#detail")).toContainText("types/bank.yml");
  expect(errors).toEqual([]);
});

test("a rule shows its code, its realm and the requirement it was made for, and leads there", async ({ page }) => {
  await open(page, { at: `#/part/ConfigRule/${encodeURIComponent(rule.id)}` });
  await expect(page.locator("#detail h2")).toContainText("rule of payments-policy");
  await expect(page.locator("#detail pre")).toContainText("X > 0.2 * B");
  await expect(page.locator("#detail")).toContainText("Account.balance");
  await expect(box(page, "q payments-policy/limit").locator(".dot")).toHaveClass(/bad/);
  await box(page, "q payments-policy/limit").click();
  await expect(page.locator("#detail").getByRole("link")).toHaveAttribute("href", "requirements.html?open=payments-policy%2Flimit");
  await expect(line(page, "q payments-policy/limit", RULE)).toHaveCount(1);
});

test("a requirement nothing carries out leads nowhere, and says what it needs", async ({ page }) => {
  await open(page, { at: "#/requirement/payments-policy%2Fapproval" });
  await expect(page.locator("#map g[data-ends]")).toHaveCount(0);
  await expect(page.locator("#detail")).toContainText("Not built");
});

test("the map and what it reads are on the map", async ({ page }) => {
  await open(page, { at: "#/part/ConfigApp/" + encodeURIComponent("/apps/requirements/layer.html") });
  await expect(line(page, "p ConfigApp /apps/requirements/layer.html", "p ConfigView LayerParts")).toHaveCount(1);
  await expect(line(page, "p ConfigView LayerEntities", "e ConfigType")).toHaveCount(1);
  await expect(page.locator('#map [data-node^="f "]')).toHaveText(["The system itselfBuilt in"]);
  await page.locator("#crumbs").getByRole("button", { name: "requirements" }).click();
  await expect(line(page, "ConfigType", "ConfigRelationship")).toHaveCount(1); // it has no entities, and uses these
});

test("what is built in is drawn where it is used, and all of it when asked for", async ({ page }) => {
  await open(page);
  const some = await box(page, "*").innerText();
  await page.getByLabel("Show everything the system has built in").check();
  await expect(box(page, "*")).not.toHaveText(some);
  await box(page, "*").click();
  await expect(line(page, "ConfigType", "ConfigRelationship")).toHaveCount(1);
  expect((await page.evaluate(() => window.__calls)).length).toBe(4);
});

test("anything can be found by name", async ({ page }) => {
  await open(page);
  await page.getByRole("searchbox").fill("too_l");
  await expect(page.locator("#found button")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(box(page, RULE)).toHaveClass(/focus/);
  await page.getByRole("searchbox").fill("no payment may");
  await expect(page.locator("#found button")).toContainText("requirement");
  await page.getByRole("searchbox").fill("zzz");
  await expect(page.locator("#found")).toContainText("Nothing of that name");
});

test("pointing at a box leaves only what it is tied to", async ({ page }) => {
  await open(page, { at: "#/entity/Payment" });
  await box(page, "f payments").hover();
  await expect(box(page, "e Payment")).not.toHaveClass(/dim/);
  await expect(box(page, RULE)).toHaveClass(/dim/);
});

test("no two boxes of a drawing overlap, and none leaves it", async ({ page }) => {
  await open(page);
  await page.getByLabel("Show everything the system has built in").check();
  for (const at of [null, "*"]) {
    if (at) await box(page, at).click();
    const bad = await page.evaluate(() => { const c = document.querySelector(".plane").getBoundingClientRect(), all = [...document.querySelectorAll(".plane .box")].map((b) => [b.dataset.node, b.getBoundingClientRect()]);
      return all.flatMap(([n, a], i) => [...(a.left < c.left || a.right > c.right || a.top < c.top || a.bottom > c.bottom ? [n + " is outside"] : []), ...all.slice(i + 1).filter(([, b]) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).map(([m]) => n + " is over " + m)]); });
    expect(bad).toEqual([]);
  }
});

test("a slow answer about one thing never lands on another", async ({ page }) => {
  await open(page, { at: "#/entity/Payment", delays: { LayerEntity: 5000 } });
  await box(page, RULE).click();
  await expect(page.locator("#detail pre")).toContainText("0.2 * B");
  await page.clock.runFor(6000);
  await expect(page.locator("#detail h2")).toContainText("too_large");
});

test("a name that is not there is said to be missing", async ({ page }) => {
  await open(page, { at: "#/entity/Gone" });
  await expect(page.locator("#map")).toContainText("Nothing of that name is on the map");
});

test("a failure is shown, is not retried in a loop, and can be tried again", async ({ page }) => {
  await open(page, { fixtures: { [PARTS]: FAILED } });
  await expect(page.locator(".state.err")).toContainText("the world could not be read");
  await page.clock.runFor(90000);
  expect((await page.evaluate(() => window.__calls)).length).toBe(4);
  await page.evaluate(([k, e]) => { window.__fx[k] = e; }, [PARTS, captured[PARTS]]);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(box(page, "payments-policy")).toBeVisible();
});

test("a world with no requirements yet is mapped without a word on their state", async ({ page }) => {
  const errors = await open(page, { fixtures: { [STATUS]: env(STATUS, []) } });
  await expect(page.locator("#lede")).toContainText("No requirements yet: bring some in.");
  await expect(page.locator("#lede").getByRole("link")).toHaveAttribute("href", "requirements.html");
  await expect(box(page, "payments-policy")).toContainText("2 entities, 2 rules");
  await expect(page.locator("#map .legend, #map .dot, #map .stack")).toHaveCount(0);
  await box(page, "payments-policy").click();
  await expect(line(page, "Payment", "Account")).toContainText("FROM");
  await expect(page.locator(".legend, .dot")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a world with nothing in it says so", async ({ page }) => {
  await open(page, { fixtures: { [ENTITIES]: env(ENTITIES, []), [TIES]: env(TIES, []), [PARTS]: env(PARTS, []), [STATUS]: env(STATUS, []) } });
  await expect(page.locator("#map")).toContainText("Nothing is installed in this world yet");
});

test("text from a realm is shown and never run", async ({ page }) => {
  const evil = captured[ENTITIES].data.map((e) => (e.name === "Payment" ? { ...e, description: '<img src=x onerror="window.__hit=1">"quoted"' } : e));
  await open(page, { fixtures: { [ENTITIES]: env(ENTITIES, evil) }, at: "#/entity/Payment" });
  await expect(page.locator("#detail")).toContainText("<img src=x");
  expect(await page.evaluate(() => window.__hit)).toBeUndefined();
});

test("How it works and the badge are there", async ({ page }) => {
  await open(page);
  await page.getByRole("link", { name: "How it works" }).click();
  await expect(page.locator("#how-it-works pre")).toHaveCount(5);
  await expect(page.locator("#embabel-badge a")).toHaveAttribute("href", /worlds\.embabel\.com/);
  await expect(page.locator("#embabel-badge")).toBeInViewport();
});
