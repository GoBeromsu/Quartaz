// Quartz transformer: one snapshot of an author's Obsidian community plugin
// numbers per build, taken from the official obsidian-releases files at a
// single pinned commit so every page in the build agrees. It fills
// `{{obsidian.*}}` placeholders in note text and puts the snapshot on each
// page's data as `obsidianStats` for page types that want it. It imports and
// requires no other plugin; without it, those placeholders and that field are
// simply absent.
import { getEnvironmentData, setEnvironmentData } from "node:worker_threads"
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
  try {
    // A moving branch is never used to read either data file.
    const head = (await getJson(`https://api.github.com/repos/${REPO}/commits/master`, headers)) as {
      sha?: string
      commit?: { committer?: { date?: string } }
    }
    const commit = head.sha
    const asOf = head.commit?.committer?.date
    if (!commit || !/^[a-f0-9]{40}$/.test(commit) || !asOf || !Number.isFinite(Date.parse(asOf))) {
      throw new Error("could not pin the official source commit")
    }
    const base = `https://raw.githubusercontent.com/${REPO}/${commit}`
    const [listings, stats] = await Promise.all([
      getJson(`${base}/community-plugins.json`),
      getJson(`${base}/community-plugin-stats.json`),
    ])
    if (!Array.isArray(listings) || !stats || typeof stats !== "object" || Array.isArray(stats)) {
      throw new Error("unexpected upstream data format")
    }
    return summarize(listings as Listing[], stats as Record<string, { downloads?: number }>, owner, { commit, asOf })
  } catch (error) {
    console.warn(`obsidian-stats: no snapshot (${(error as Error).message})`)
    return undefined
  }
}

// Quartz initializes its config before launching parsing workers. Each worker
// inherits this exact snapshot (or an explicit failure), with no disk cache.
const pending = new Map<string, Promise<ObsidianStats | undefined>>()

function shared(owner: string): Promise<ObsidianStats | undefined> {
  const key = `quartz:obsidian-stats:v1:${owner}`
  const inherited = getEnvironmentData(key) as { stats?: ObsidianStats } | undefined
  if (inherited) return Promise.resolve(inherited.stats)

  let task = pending.get(owner)
  if (!task) {
    task = snapshot(owner).then((stats) => {
      setEnvironmentData(key, { stats })
      if (stats) {
        console.log(`obsidian-stats: ${stats.count} plugins, ${stats.downloads ?? "?"} downloads @ ${stats.commit}`)
      }
      return stats
    })
    pending.set(owner, task)
  }
  return task
}

const ObsidianStatsPlugin = async (opts?: ObsidianStatsOptions) => {
  const owner = opts?.owner?.trim().toLowerCase()
  const stats = owner ? await shared(owner) : undefined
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
