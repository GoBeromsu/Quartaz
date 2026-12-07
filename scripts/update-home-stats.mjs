#!/usr/bin/env node
// Refresh data/home-stats.json, read by the graph-landing hero (`heroStats`).
// Obsidian plugins are found by repository owner, so a newly listed plugin is
// counted without editing this file. On any network failure the previous file
// is kept and the build continues.
import { readFile, writeFile } from "node:fs/promises"

const OWNER = (process.env.HOME_STATS_OWNER ?? "GoBeromsu").toLowerCase()
const OUT = new URL("../data/home-stats.json", import.meta.url)
const RAW = "https://raw.githubusercontent.com/obsidianmd/obsidian-releases/master"

async function json(url, headers = {}) {
  const res = await fetch(url, { headers })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.json()
}

try {
  const [plugins, stats] = await Promise.all([
    json(`${RAW}/community-plugins.json`),
    json(`${RAW}/community-plugin-stats.json`),
  ])
  const mine = plugins.filter((p) => String(p.repo ?? "").toLowerCase().startsWith(`${OWNER}/`))
  const downloads = mine.reduce((sum, p) => sum + (stats[p.id]?.downloads ?? 0), 0)

  const headers = process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}
  let stars = 0
  for (const p of mine) {
    try {
      stars += (await json(`https://api.github.com/repos/${p.repo}`, headers)).stargazers_count ?? 0
    } catch {
      // Stars are a nice-to-have; keep going without them.
    }
  }

  const now = new Date()
  const month = now.toLocaleString("en-US", { month: "short", timeZone: "Asia/Seoul" })
  const ym = now.toLocaleString("sv-SE", { year: "numeric", month: "2-digit", timeZone: "Asia/Seoul" })
  const next = {
    obsidianPlugins: mine.length,
    obsidianDownloads: downloads,
    githubStars: stars,
    statsDate: ym.replace("-", "."),
    statsDateEn: `${month} ${ym.slice(0, 4)}`,
    updatedAt: now.toISOString(),
  }
  await writeFile(OUT, `${JSON.stringify(next, null, 2)}\n`)
  console.log(`home-stats: ${mine.length} plugins, ${downloads} downloads, ${stars} stars`)
} catch (error) {
  const kept = await readFile(OUT, "utf8").catch(() => null)
  console.warn(`home-stats: refresh failed (${error.message}); ${kept ? "keeping the previous file" : "no file yet"}`)
}
