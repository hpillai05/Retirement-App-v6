import { createServer } from "node:http";
import { readFile, writeFile, mkdir, rename, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
try {
  const envText = await readFile(resolve(root, ".env"), "utf8");
  for (const line of envText.split(/\r?\n/)) { const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/); if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, ""); }
} catch { /* Environment variables may be supplied by the process manager. */ }
const port = Number(process.env.CONTENT_STUDIO_PORT || 8787);
const token = process.env.CONTENT_STUDIO_ADMIN_TOKEN;
const stateDir = resolve(root, ".content-studio");
const statePath = resolve(stateDir, "state.json");
const sessionPath = resolve(stateDir, "sessions.json");
const pidPath = resolve(stateDir, "backend.pid");
let running = false;
const sessions = new Map();
try { const saved = JSON.parse(await readFile(sessionPath, "utf8")); for (const [sid, session] of Object.entries(saved)) if (session.expiresAt > Date.now()) sessions.set(sid, session); } catch { /* First start has no sessions. */ }

async function readState() {
  try { return JSON.parse(await readFile(statePath, "utf8")); }
  catch { return { runs: [], candidates: [], sourceTests: {}, automationPaused: false }; }
}
async function saveState(state) { await mkdir(stateDir, { recursive: true }); await writeFile(statePath, JSON.stringify(state, null, 2)); }
async function saveSessions() { await mkdir(stateDir, { recursive: true }); await writeFile(sessionPath, JSON.stringify(Object.fromEntries(sessions), null, 2)); }
function json(response, status, body, headers = {}) { response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", ...headers }); response.end(JSON.stringify(body)); }
function cookie(request, name) { return request.headers.cookie?.split(";").map((value) => value.trim()).find((value) => value.startsWith(`${name}=`))?.slice(name.length + 1); }
function sessionFor(request) { const session = sessions.get(cookie(request, "meridian_sid")); if (!session || session.expiresAt < Date.now()) return null; return session; }
function authorized(request) { return Boolean(token && sessionFor(request)); }
function csrfValid(request) { return request.method === "GET" || request.headers["x-csrf-token"] === sessionFor(request)?.csrf; }
async function body(request) { let value = ""; for await (const chunk of request) value += chunk; return value ? JSON.parse(value) : {}; }
async function braveSearch({ domain, query, count = 10 }) {
  if (!process.env.BRAVE_SEARCH_API_KEY) throw new Error("BRAVE_SEARCH_API_KEY is not configured for the backend process");
  const q = `site:${domain} ${String(query || "financial planning").trim()}`;
  const searchUrl = new URL("https://api.search.brave.com/res/v1/web/search");
  searchUrl.searchParams.set("q", q);
  searchUrl.searchParams.set("count", String(Math.min(20, Math.max(1, Number(count) || 10))));
  searchUrl.searchParams.set("country", "CA");
  searchUrl.searchParams.set("freshness", "py");
  let response;
  try { response = await fetch(searchUrl, { headers: { Accept: "application/json", "X-Subscription-Token": process.env.BRAVE_SEARCH_API_KEY } }); }
  catch (error) { throw new Error(`Brave Search network error: ${error.cause?.code || error.message}`); }
  const raw = await response.text();
  let data = {}; try { data = raw ? JSON.parse(raw) : {}; } catch { throw new Error(`Brave Search HTTP ${response.status}: invalid JSON response`); }
  if (!response.ok) throw new Error(`Brave Search HTTP ${response.status}${data.error?.code ? ` (${data.error.code})` : ""}${data.error?.detail ? `: ${data.error.detail}` : ""}`);
  return (data.web?.results || []).filter((item) => { try { const host = new URL(item.url).hostname.replace(/^www\./, ""); return host === domain || host.endsWith(`.${domain}`); } catch { return false; } }).map((item) => ({ title: item.title, url: item.url, description: item.description || "", source: domain, publishedAt: item.age || item.page_age || null }));
}
function searchDate(value) { if (!value) return 0; const direct = Date.parse(value); if (!Number.isNaN(direct)) return direct; const relative = String(value).toLowerCase().match(/(\d+)\s+(minute|hour|day|week|month|year)s?\s+ago/); if (!relative) return 0; const units = { minute: 60_000, hour: 3_600_000, day: 86_400_000, week: 604_800_000, month: 2_592_000_000, year: 31_536_000_000 }; return Date.now() - Number(relative[1]) * units[relative[2]]; }
function runAgent() {
  return new Promise((resolveRun) => {
    const child = spawn(process.execPath, [resolve(root, "scripts/news-agent.mjs")], { cwd: root, env: process.env });
    let output = ""; child.stdout.on("data", (chunk) => { output += chunk; }); child.stderr.on("data", (chunk) => { output += chunk; });
    child.on("close", (code) => { try { resolveRun({ code, report: JSON.parse(output.trim()) }); } catch { resolveRun({ code, output }); } });
  });
}
function classify(title, description) { const text = `${title} ${description}`.toLowerCase(); if (/insurance|disability|critical illness|life cover/.test(text)) return "Insurance"; if (/retire|pension|cpp|oas|rrsp|rrif|retirement income/.test(text)) return "Retirement"; if (/portfolio|wealth|asset allocation|estate|financial planning/.test(text)) return "Wealth management"; return "Investing"; }
function candidate(result, domain, requestedCategory) { const category = requestedCategory && requestedCategory !== "All stories" ? requestedCategory : classify(result.title, result.description); const score = Math.min(100, 60 + (result.title + result.description).match(/retire|pension|insurance|portfolio|wealth|invest|etf|inflation|bond|equity/gi)?.length * 6 || 60); return { id: `search-${Buffer.from(result.url).toString("base64url").slice(0, 18)}`, title: result.title, originalTitle: result.title, source: domain, sourceUrl: result.url, publishedAt: result.publishedAt || null, summary: result.description || "Summary unavailable; review the original publisher page.", category, relevanceScore: score, discoveryMethod: "Brave Search", status: "pending", discoveredAt: new Date().toISOString() }; }
async function writePublication(feedPath, output) { const temporary = `${feedPath}.tmp`; await writeFile(temporary, output); for (let attempt = 0; attempt < 3; attempt++) { try { await rename(temporary, feedPath); return; } catch (error) { if (!["EPERM", "EACCES"].includes(error.code)) throw error; await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1))); } } await writeFile(feedPath, output); try { await unlink(temporary); } catch {} }
const server = createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);
  if (url.pathname === "/api/health") return json(response, 200, { ok: true, service: "meridian-content-studio", version: "hybrid-v8", authenticated: Boolean(token) });
  if (request.method === "GET" && url.pathname === "/api/public-feed") { try { const feed = JSON.parse(await readFile(resolve(root, "public/news-feed.json"), "utf8")); return json(response, 200, feed, { "cache-control": "no-store, no-cache, must-revalidate" }); } catch { return json(response, 503, { error: "Published feed unavailable" }); } }
  if (request.method === "POST" && url.pathname === "/api/admin/login") {
    try { const input = await body(request); if (!token || input.token !== token) return json(response, 401, { error: "Invalid admin credentials" }); const sid = randomBytes(32).toString("hex"); const csrf = randomBytes(24).toString("hex"); sessions.set(sid, { csrf, expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 }); await saveSessions(); return json(response, 200, { csrfToken: csrf, expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 }, { "set-cookie": `meridian_sid=${sid}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800` }); } catch { return json(response, 400, { error: "Invalid login request" }); }
  }
  if (request.method === "POST" && url.pathname === "/api/admin/logout") { const sid = cookie(request, "meridian_sid"); sessions.delete(sid); await saveSessions(); return json(response, 200, { ok: true }, { "set-cookie": "meridian_sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0" }); }
  if (request.method === "GET" && url.pathname === "/api/admin/session") { const session = sessionFor(request); return session ? json(response, 200, { authenticated: true, csrfToken: session.csrf, expiresAt: session.expiresAt }) : json(response, 401, { authenticated: false, error: "Session expired" }); }
  if (!authorized(request)) return json(response, token ? 401 : 503, { error: token ? "Unauthorized" : "CONTENT_STUDIO_ADMIN_TOKEN is not configured" });
  if (!csrfValid(request)) return json(response, 403, { error: "Invalid CSRF token" });
  const state = await readState();
  if (request.method === "GET" && url.pathname === "/api/admin/news/sources") return json(response, 200, JSON.parse(await readFile(resolve(root, "news-sources.json"), "utf8")));
  if (request.method === "GET" && url.pathname === "/api/admin/news/runs") return json(response, 200, state.runs);
  if (request.method === "GET" && url.pathname === "/api/admin/news/candidates") return json(response, 200, state.candidates || []);
  if (request.method === "POST" && url.pathname === "/api/admin/news/search") { try { const input = await body(request); const results = await braveSearch(input); const candidates = results.map((result) => candidate(result, input.domain, input.category)).sort((a, b) => searchDate(b.publishedAt) - searchDate(a.publishedAt)); state.candidates = candidates; await saveState(state); return json(response, 200, { query: `site:${input.domain} ${input.query}`, category: input.category || "All stories", results: candidates }); } catch (error) { const message = error.message === "fetch failed" ? "Brave Search is unavailable from the local backend. Check the local BRAVE_SEARCH_API_KEY and network access." : error.message; return json(response, message.includes("429") ? 429 : 502, { error: message }); } }
  if (request.method === "POST" && url.pathname.startsWith("/api/admin/news/candidates/")) { const id = decodeURIComponent(url.pathname.split("/").pop()); const input = await body(request); const item = (state.candidates || []).find((candidateItem) => candidateItem.id === id); if (!item) return json(response, 404, { error: "Candidate not found" }); const nextStatus = input.status || item.status; if (nextStatus === "published" && item.status !== "approved") return json(response, 409, { error: "Approve this article before publishing it." }); item.status = nextStatus; if (input.category) item.category = input.category; if (input.summary) item.summary = input.summary; if (item.status === "published") { const feedPath = resolve(root, "public/news-feed.json"); const feed = JSON.parse(await readFile(feedPath, "utf8")); const published = { ...item, accent: item.category === "Retirement" ? "blue" : item.category === "Insurance" ? "green" : item.category === "Investing" ? "violet" : "gold" }; delete published.status; delete published.discoveryMethod; delete published.discoveredAt; const nextArticles = [published, ...(feed.articles || []).filter((article) => article.sourceUrl !== published.sourceUrl)].slice(0, 4); if (nextArticles.length) await writePublication(feedPath, JSON.stringify({ updatedAt: new Date().toISOString(), articles: nextArticles }, null, 2)); } await saveState(state); return json(response, 200, item); }
  if (request.method === "POST" && url.pathname === "/api/admin/news/run") {
    if (running) return json(response, 409, { error: "An agent run is already in progress" });
    running = true; const startedAt = new Date().toISOString();
    try {
      const result = await runAgent();
      const record = { startedAt, completedAt: new Date().toISOString(), ...result };
      if (result.code === 0 && result.report?.searchCandidates?.length) {
        state.candidates = result.report.searchCandidates.concat(state.candidates || []).filter((item, index, all) => all.findIndex((other) => other.sourceUrl === item.sourceUrl) === index).slice(0, 100);
        await saveState(state);
      }
      state.runs.unshift(record); state.runs = state.runs.slice(0, 50); await saveState(state);
      if (result.code !== 0) return json(response, 502, { error: "Agent run failed; the previous homepage feed was preserved.", run: record });
      return json(response, 200, record);
    } finally { running = false; }
  }
  if (request.method === "POST" && url.pathname === "/api/admin/news/automation") { const input = await body(request); state.automationPaused = Boolean(input.paused); await saveState(state); return json(response, 200, { paused: state.automationPaused }); }
  return json(response, 404, { error: "Not found" });
});
server.listen(port, "127.0.0.1", async () => { await mkdir(stateDir, { recursive: true }); await writeFile(pidPath, String(process.pid)); console.log(`Content Studio API listening on http://127.0.0.1:${port}`); });
process.on("exit", () => { try { require("node:fs").unlinkSync(pidPath); } catch {} });
