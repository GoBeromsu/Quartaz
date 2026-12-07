// src/index.ts
import { getEnvironmentData, setEnvironmentData } from "node:worker_threads";

// src/stats.ts
function summarize(listings, stats, owner, meta) {
  const prefix = `${owner.toLowerCase()}/`;
  const mine = listings.filter((p) => String(p.repo ?? "").toLowerCase().startsWith(prefix)).slice().sort((a, b) => a.id.localeCompare(b.id));
  const plugins = mine.map((p) => {
    const d = stats[p.id]?.downloads;
    return { id: p.id, name: p.name ?? p.id, ...typeof d === "number" && Number.isSafeInteger(d) && d >= 0 ? { downloads: d } : {} };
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
  try {
    const head = await getJson(`https://api.github.com/repos/${REPO}/commits/master`, headers);
    const commit = head.sha;
    const asOf = head.commit?.committer?.date;
    if (!commit || !/^[a-f0-9]{40}$/.test(commit) || !asOf || !Number.isFinite(Date.parse(asOf))) {
      throw new Error("could not pin the official source commit");
    }
    const base = `https://raw.githubusercontent.com/${REPO}/${commit}`;
    const [listings, stats] = await Promise.all([
      getJson(`${base}/community-plugins.json`),
      getJson(`${base}/community-plugin-stats.json`)
    ]);
    if (!Array.isArray(listings) || !stats || typeof stats !== "object" || Array.isArray(stats)) {
      throw new Error("unexpected upstream data format");
    }
    return summarize(listings, stats, owner, { commit, asOf });
  } catch (error) {
    console.warn(`obsidian-stats: no snapshot (${error.message})`);
    return void 0;
  }
}
var pending = /* @__PURE__ */ new Map();
function shared(owner) {
  const key = `quartz:obsidian-stats:v1:${owner}`;
  const inherited = getEnvironmentData(key);
  if (inherited) return Promise.resolve(inherited.stats);
  let task = pending.get(owner);
  if (!task) {
    task = snapshot(owner).then((stats) => {
      setEnvironmentData(key, { stats });
      if (stats) {
        console.log(`obsidian-stats: ${stats.count} plugins, ${stats.downloads ?? "?"} downloads @ ${stats.commit}`);
      }
      return stats;
    });
    pending.set(owner, task);
  }
  return task;
}
var ObsidianStatsPlugin = async (opts) => {
  const owner = opts?.owner?.trim().toLowerCase();
  const stats = owner ? await shared(owner) : void 0;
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
