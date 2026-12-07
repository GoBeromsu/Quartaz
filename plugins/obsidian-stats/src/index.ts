// Quartz transformer: one snapshot of an author's Obsidian community plugin
// numbers per build, taken from the official obsidian-releases files at a
// single pinned commit so every page in the build agrees. It fills
// `{{obsidian.*}}` placeholders in note text and puts the snapshot on each
// page's data as `obsidianStats` for page types that want it. It imports and
// requires no other plugin; without it, those placeholders and that field are
// simply absent.
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { fillPlaceholders, placeholders, summarize, type Listing, type ObsidianStats } from "./stats"

export interface ObsidianStatsOptions {
  /** GitHub owner (user or org) of the plugin repositories. */
  owner: string
}

const REPO = "obsidianmd/obsidian-releases"

async function getJson(url: string, headers: Record<string, string> = {}): Promise<unknown> {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.json()
}

async function snapshot(owner: string): Promise<ObsidianStats | undefined> {
  const headers: Record<string, string> = process.env.GITHUB_TOKEN
    ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
    : {}
  // Pin both files to the same commit; fall back to the branch head if the
  // API is unavailable, and say so by leaving `commit` empty.
  let ref = "master"
  let commit: string | undefined
  let asOf = new Date().toISOString()
  try {
    const head = (await getJson(`https://api.github.com/repos/${REPO}/commits/master`, headers)) as {
      sha?: string
      commit?: { committer?: { date?: string } }
    }
    if (head.sha) {
      ref = head.sha
      commit = head.sha
      asOf = head.commit?.committer?.date ?? asOf
    }
  } catch {
    // keep master
  }
  try {
    const base = `https://raw.githubusercontent.com/${REPO}/${ref}`
    const [listings, stats] = await Promise.all([
      getJson(`${base}/community-plugins.json`),
      getJson(`${base}/community-plugin-stats.json`),
    ])
    return summarize(listings as Listing[], stats as Record<string, { downloads?: number }>, owner, { commit, asOf })
  } catch (error) {
    console.warn(`obsidian-stats: no snapshot (${(error as Error).message})`)
    return undefined
  }
}

// Quartz builds in several worker processes, each loading this module. The
// first one to take a snapshot writes it to disk and the others reuse it, so
// every page in a build shows the same numbers from the same commit.
const CACHE_DIR = join(process.cwd(), "node_modules", ".cache", "obsidian-stats")
const FRESH_MS = 10 * 60 * 1000
let reused = false

async function shared(owner: string): Promise<ObsidianStats | undefined> {
  const file = join(CACHE_DIR, `${owner.toLowerCase()}.json`)
  try {
    const info = await stat(file)
    if (Date.now() - info.mtimeMs < FRESH_MS) {
      reused = true
      return JSON.parse(await readFile(file, "utf8")) as ObsidianStats
    }
  } catch {
    // no fresh snapshot yet
  }
  const fresh = await snapshot(owner)
  if (fresh) {
    try {
      await mkdir(CACHE_DIR, { recursive: true })
      const tmp = `${file}.${process.pid}.tmp`
      await writeFile(tmp, JSON.stringify(fresh))
      await rename(tmp, file)
    } catch {
      // caching is best-effort
    }
  }
  return fresh
}

const cache = new Map<string, Promise<ObsidianStats | undefined>>()

const ObsidianStatsPlugin = async (opts?: ObsidianStatsOptions) => {
  const owner = opts?.owner
  const first = owner !== undefined && !cache.has(owner)
  if (owner && first) cache.set(owner, shared(owner))
  const stats = owner ? await cache.get(owner) : undefined
  if (stats && first && !reused) {
    console.log(
      `obsidian-stats: ${stats.count} plugins, ${stats.downloads ?? "?"} downloads @ ${stats.commit?.slice(0, 7) ?? "master"}`,
    )
  }
  const values = placeholders(stats)
  return {
    name: "ObsidianStats",
    textTransform(_ctx: unknown, src: string) {
      return src.includes("{{") ? fillPlaceholders(src, values) : src
    },
    markdownPlugins() {
      return [
        () => (_tree: unknown, file: { data: Record<string, unknown> }) => {
          if (stats) file.data.obsidianStats = stats
        },
      ]
    },
  }
}

export default ObsidianStatsPlugin
