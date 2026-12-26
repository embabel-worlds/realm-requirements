/* The page as the world serves it, over a stand-in for the runtime that answers from envelopes captured by verify.py --capture.
 * A call with no fixture throws: a missing capture must fail, never pass as "no rows". */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const captured = JSON.parse(readFileSync(join(here, "fixtures", "envelopes.json"), "utf8"));
export const env = (key, data) => ({ ...captured[key], data });
export const FAILED = { __fail: "the world could not be read" };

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

export async function openApp(page, name, { fixtures = {}, delays = {}, at = "" } = {}) {
  const html = readFileSync(join(here, "..", "apps", name), "utf8");
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.clock.install();
  await page.route("https://app.test/**", (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path.endsWith("embabel.js")) return r.fulfill({ contentType: "text/javascript", body: stub({ ...captured, ...fixtures }, delays) });
    if (path.endsWith("theme.css")) return r.fulfill({ contentType: "text/css", body: "" });
    return r.fulfill({ contentType: "text/html", body: html });
  });
  await page.goto(`https://app.test/apps/requirements/${name}${at}`);
  return errors;
}
