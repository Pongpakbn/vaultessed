// What every drive helper shares: where the app is, who signs in, and how.
//
//   VERIFY_BASE_URL=http://localhost:4100 node .claude/skills/verify/helpers/drive.mjs
//
// The address is the first http(s) argument, else VERIFY_BASE_URL, else http://localhost:4000. Two ways in:
//   • local-stack.mjs: the app signs everyone in as its throwaway local user, so there is no form and no password.
//   • a hosted app: the Workspace sign-in page, as verify.bot with VERIFY_PASSWORD from .env.local.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Variables that are already set win over the file.
const envFile = fileURLToPath(new URL("../../../../.env.local", import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

export const BASE = (process.argv.slice(2).find((arg) => /^https?:\/\//.test(arg)) ?? process.env.VERIFY_BASE_URL ?? "http://localhost:4000").replace(/\/+$/, "");

const USERNAME = "verify.bot";
// The password is typed on this host and nowhere else, whatever the app redirects to.
const HUB_HOST = new URL(process.env.WDS_AUTH_HUB_URL || "https://wds-workspace.vercel.app").host;

const signedIn = new WeakSet();

/** Signs `page` in and leaves it on the dashboard. Returns the response of "/", for checks on its headers and HTML. */
export async function signIn(page, base = BASE) {
  await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
  if (new URL(page.url()).origin !== new URL(base).origin) await signInAtHub(page, base);
  const home = await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
  if (!(await hasSession(page))) {
    throw new Error(`${base} shows sample data: it has no sign-in configured. Start local-stack.mjs and use the address it prints`);
  }
  signedIn.add(page);
  return home;
}

async function signInAtHub(page, base) {
  const at = new URL(page.url());
  if (at.protocol !== "https:" || at.host !== HUB_HOST) throw new Error(`sign-in went to ${at.origin}, not the Workspace (${HUB_HOST}); no password was typed`);
  const password = process.env.VERIFY_PASSWORD;
  if (!password) throw new Error("missing VERIFY_PASSWORD in .env.local; set it, then run ensure-user.mjs");
  await page.fill("#signin-identifier", USERNAME);
  await page.fill("#signin-password", password);
  await page.click("form:has(#signin-password) button[type=submit]");
  const back = (url) => url.origin === new URL(base).origin && !url.pathname.startsWith("/auth/");
  await page.waitForURL(back, { timeout: 45_000 }).catch(async () => {
    const shown = await page.locator("[role=alert]").allInnerTexts().catch(() => []);
    throw new Error(`sign-in did not come back to the app; the page says: ${shown.join(" ").trim() || "nothing"}`);
  });
}

/** True when the app hands this browser a token. Without sign-in configured it answers with a page instead. */
const hasSession = (page) => page.evaluate(async () => {
  const res = await fetch("/auth/token", { headers: { "x-wds-auth": "1" } });
  return res.ok && (res.headers.get("content-type") ?? "").includes("json");
});

/** Calls the app's API as the signed-in user of `page`. Returns the parsed body (null when there is none). */
export async function api(page, method, path, body) {
  if (!signedIn.has(page)) throw new Error("not signed in, so there is nothing of ours to reach");
  const res = await page.evaluate(async ({ method, path, body }) => {
    const r = await fetch(`/api/v1${path}`, { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, text: await r.text() };
  }, { method, path, body });
  if (res.status >= 400) throw new Error(`${method} ${path} answered ${res.status}: ${res.text.slice(0, 200)}`);
  return res.text ? JSON.parse(res.text) : null;
}
