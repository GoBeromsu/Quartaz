// src/index.ts
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

// src/stats.ts
function summarize(listings, stats, owner, meta) {
  const prefix = `${owner.toLowerCase()}/`;
  const mine = listings.filter((p) => String(p.repo ?? "").toLowerCase().startsWith(prefix)).slice().sort((a, b) => a.id.localeCompare(b.id));
  const plugins = mine.map((p) => {
    const d = stats[p.id]?.downloads;
    return { id: p.id, name: p.name ?? p.id, ...typeof d === "number" ? { downloads: d } : {} };
  });
  const complete = plugins.every((p) => typeof p.downloads === "number");
  const total = plugins.reduce((sum, p) => sum + (p.downloads ?? 0), 0);
  return {
    count: plugins.length,
    ...complete ? { downloads: total } : {},
    plugins,
    ...meta.commit ? { commit: meta.commit } : {},
    asOf: meta.asOf
  };
}
function placeholders(s) {
  if (!s) return {};
  const fmt = (n) => n.toLocaleString("en-US");
  const out = {
    count: String(s.count),
    asOf: s.asOf.slice(0, 10)
  };
  if (s.downloads !== void 0) out.downloads = fmt(s.downloads);
  for (const p of s.plugins) if (p.downloads !== void 0) out[`downloads:${p.id}`] = fmt(p.downloads);
  return out;
}
function fillPlaceholders(src, values) {
  return src.replace(/\{\{\s*obsidian\.([\w:.-]+)\s*\}\}/g, (whole, key) => values[key] ?? whole);
}

// src/index.ts
var REPO = "obsidianmd/obsidian-releases";
async function getJson(url, headers = {}) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15e3) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}
async function snapshot(owner) {
  const headers = process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};
  let ref = "master";
  let commit;
  let asOf = (/* @__PURE__ */ new Date()).toISOString();
  try {
    const head = await getJson(`https://api.github.com/repos/${REPO}/commits/master`, headers);
    if (head.sha) {
      ref = head.sha;
      commit = head.sha;
      asOf = head.commit?.committer?.date ?? asOf;
    }
  } catch {
  }
  try {
    const base = `https://raw.githubusercontent.com/${REPO}/${ref}`;
    const [listings, stats] = await Promise.all([
      getJson(`${base}/community-plugins.json`),
      getJson(`${base}/community-plugin-stats.json`)
    ]);
    return summarize(listings, stats, owner, { commit, asOf });
  } catch (error) {
    console.warn(`obsidian-stats: no snapshot (${error.message})`);
    return void 0;
  }
}
var CACHE_DIR = join(process.cwd(), "node_modules", ".cache", "obsidian-stats");
var FRESH_MS = 10 * 60 * 1e3;
var reused = false;
async function shared(owner) {
  const file = join(CACHE_DIR, `${owner.toLowerCase()}.json`);
  try {
    const info = await stat(file);
    if (Date.now() - info.mtimeMs < FRESH_MS) {
      reused = true;
      return JSON.parse(await readFile(file, "utf8"));
    }
  } catch {
  }
  const fresh = await snapshot(owner);
  if (fresh) {
    try {
      await mkdir(CACHE_DIR, { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      await writeFile(tmp, JSON.stringify(fresh));
      await rename(tmp, file);
    } catch {
    }
  }
  return fresh;
}
var cache = /* @__PURE__ */ new Map();
var ObsidianStatsPlugin = async (opts) => {
  const owner = opts?.owner;
  const first = owner !== void 0 && !cache.has(owner);
  if (owner && first) cache.set(owner, shared(owner));
  const stats = owner ? await cache.get(owner) : void 0;
  if (stats && first && !reused) {
    console.log(
      `obsidian-stats: ${stats.count} plugins, ${stats.downloads ?? "?"} downloads @ ${stats.commit?.slice(0, 7) ?? "master"}`
    );
  }
  const values = placeholders(stats);
  return {
    name: "ObsidianStats",
    textTransform(_ctx, src) {
      return src.includes("{{") ? fillPlaceholders(src, values) : src;
    },
    markdownPlugins() {
      return [
        () => (_tree, file) => {
          if (stats) file.data.obsidianStats = stats;
        }
      ];
    }
  };
};
var index_default = ObsidianStatsPlugin;
export {
  index_default as default
};
