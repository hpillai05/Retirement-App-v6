import { readFile, writeFile, rename } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const feedPath = resolve(root, "public/news-feed.json");
const sources = JSON.parse(await readFile(resolve(root, "news-sources.json"), "utf8"));
const startedAt = Date.now();
const deadline = startedAt + 30_000;
const keywords = /canada|canadian|retire|pension|cpp|oas|rrsp|tfsa|wealth|invest|portfolio|etf|asset allocation|inflation|interest rate|insurance|tax|income|spending|poverty|household|housing|price|business/i;

function decode(value = "") {
  return value.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}
function extract(xml, tag) {
  return [...xml.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "gi"))].map((m) => decode(m[1]));
}
function hostAllowed(url, domain) {
  try { const host = new URL(url).hostname.replace(/^www\./, ""); return host === domain || host.endsWith(`.${domain}`); } catch { return false; }
}
function parseFeed(xml, source) {
  const blocks = [...(xml.match(/<item[\s\S]*?<\/item>/gi) || []), ...(xml.match(/<entry[\s\S]*?<\/entry>/gi) || [])];
  const parsed = blocks.map((block, index) => {
    const title = extract(block, "title")[0];
    const description = extract(block, "description")[0] || extract(block, "summary")[0] || extract(block, "content")[0] || "";
    const rawDate = extract(block, "pubDate")[0] || extract(block, "published")[0] || extract(block, "updated")[0];
    const sourceUrl = extract(block, "link")[0] || block.match(/<link\b[^>]*href=["']([^"']+)["']/i)?.[1];
    const publishedAt = rawDate ? new Date(rawDate).toISOString() : null;
    return { id: `${source.id}-${index}`, title, description, publishedAt, source: source.name, sourceUrl, category: source.category };
  });
  const rejected = { malformed: 0, offDomain: 0, irrelevant: 0 };
  const eligible = parsed.filter((item) => {
    if (!item.title || !item.sourceUrl || !item.publishedAt) { rejected.malformed++; return false; }
    if (!hostAllowed(item.sourceUrl, source.domain)) { rejected.offDomain++; return false; }
    if (!keywords.test(`${item.title} ${item.description}`)) { rejected.irrelevant++; return false; }
    return true;
  });
  return { eligible, rejected };
}
async function fetchSource(source) {
  if (!source.enabled || !source.feedUrl) return { source: source.id, attempted: false, articles: [], rejected: {}, skipped: source.status || "Disabled" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(8_000, Math.max(500, deadline - Date.now())));
  try {
    const response = await fetch(source.feedUrl, { signal: controller.signal, headers: { "user-agent": "Meridian-News-Agent/1.0" } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const parsed = parseFeed(await response.text(), source);
    return { source: source.id, attempted: true, httpStatus: response.status, articles: parsed.eligible, rejected: parsed.rejected };
  } catch (error) {
    return { source: source.id, attempted: true, articles: [], rejected: {}, error: error.name === "AbortError" ? "timeout" : error.message };
  } finally { clearTimeout(timer); }
}
async function fetchSearchSource(source) {
  if (!source.enabled || source.method !== "brave") return { source: source.id, attempted: false, articles: [], rejected: {}, skipped: "Disabled" };
  if (!process.env.BRAVE_SEARCH_API_KEY) return { source: source.id, attempted: false, articles: [], rejected: {}, error: "BRAVE_SEARCH_API_KEY is not configured" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(8_000, Math.max(500, deadline - Date.now())));
  try {
    const endpoint = new URL("https://api.search.brave.com/res/v1/web/search");
    endpoint.searchParams.set("q", `site:${source.domain} ${source.query}`);
    endpoint.searchParams.set("count", "10"); endpoint.searchParams.set("freshness", "py");
    const response = await fetch(endpoint, { signal: controller.signal, headers: { Accept: "application/json", "X-Subscription-Token": process.env.BRAVE_SEARCH_API_KEY } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const articles = (data.web?.results || []).filter((item) => hostAllowed(item.url, source.domain)).map((item, index) => ({ id: `${source.id}-${index}`, title: item.title, description: item.description || "", publishedAt: item.age || item.page_age || null, source: source.name, sourceUrl: item.url, category: source.category, discoveryMethod: "Brave Search", approvalRequired: true }));
    return { source: source.id, attempted: true, httpStatus: response.status, articles, rejected: {} };
  } catch (error) { return { source: source.id, attempted: true, articles: [], rejected: {}, error: error.name === "AbortError" ? "timeout" : error.message }; }
  finally { clearTimeout(timer); }
}
function score(item) {
  const text = `${item.title} ${item.description}`.toLowerCase();
  return Math.min(100, 50 + (text.match(/retire|pension|cpp|oas|rrsp|tfsa|wealth|portfolio|inflation|interest|insurance|income|housing|price/g) || []).length * 8 + (Date.now() - Date.parse(item.publishedAt) < 1000 * 60 * 60 * 24 * 30 ? 15 : 0));
}
function toArticle(item) {
  return { id: item.id, category: item.category, title: item.title, originalTitle: item.title, source: item.source, publishedAt: item.publishedAt, summary: item.description.slice(0, 240) || "Read the original publication for the full context.", sourceUrl: item.sourceUrl, relevanceScore: score(item), accent: item.category === "Retirement" ? "blue" : item.category === "Insurance" ? "green" : item.category === "Investing" ? "violet" : "gold", tags: [item.source, item.category], ...(item.discoveryMethod ? { discoveryMethod: item.discoveryMethod } : {}) };
}
async function publishFeed(output) {
  const temporary = `${feedPath}.tmp`;
  await writeFile(temporary, output);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await rename(temporary, feedPath);
      return;
    } catch (error) {
      if (error.code !== "EPERM" && error.code !== "EACCES") throw error;
      await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
    }
  }
  // Windows can briefly lock a file while the Vite dev server is reading it.
  // Keep the last-known-good JSON and retry with a direct replacement only
  // after the short atomic-rename retry window has been exhausted.
  await writeFile(feedPath, output);
  try { await import("node:fs/promises").then(({ unlink }) => unlink(temporary)); } catch {}
}
const results = await Promise.all(sources.map((source) => source.method === "brave" ? fetchSearchSource(source) : fetchSource(source)));
const discovered = results.flatMap((result) => result.articles);
const deduped = [...new Map(discovered.map((item) => [item.sourceUrl, item])).values()].map(toArticle).filter((item) => item.relevanceScore >= 70).sort((a, b) => b.relevanceScore - a.relevanceScore || Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
const feedDeduped = [...new Map(results.filter((result) => result.source && !result.source.startsWith("search-")).flatMap((result) => result.articles).map((item) => [item.sourceUrl, item])).values()].map(toArticle).filter((item) => item.relevanceScore >= 70).sort((a, b) => b.relevanceScore - a.relevanceScore || Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
const previous = JSON.parse(await readFile(feedPath, "utf8"));
const byCategory = new Map(feedDeduped.map((item) => [item.category, item]));
const categories = ["Retirement", "Wealth management", "Insurance", "Investing"];
const selected = categories.map((category) => byCategory.get(category)).filter(Boolean);
for (const article of previous.articles || []) if (selected.length < 4 && !selected.some((item) => item.sourceUrl === article.sourceUrl)) selected.push(article);
const published = selected.slice(0, 4);
const shouldPublish = Date.now() < deadline && published.length > 0 && feedDeduped.length > 0;
if (shouldPublish) {
  const output = JSON.stringify({ updatedAt: new Date().toISOString(), articles: published }, null, 2);
  await publishFeed(output);
}
console.log(JSON.stringify({ durationMs: Date.now() - startedAt, discovered: discovered.length, deduplicated: deduped.length, accepted: deduped.length, rejected: discovered.length - deduped.length, published: shouldPublish ? published.length : 0, preservedPrevious: !shouldPublish, searchCandidates: deduped.filter((item) => item.discoveryMethod === "Brave Search").map((item) => ({ ...item, status: "pending", approvalRequired: true })), ai: { configured: Boolean(process.env.OPENAI_API_KEY), used: false }, sources: results }, null, 2));
