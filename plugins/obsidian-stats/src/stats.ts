// Pure parts of obsidian-stats: no network, no Quartz types.

export interface Listing {
  id: string
  name?: string
  repo?: string
}

export interface ObsidianStats {
  /** Number of community plugins whose repo belongs to the owner. */
  count: number
  /** Total downloads, or undefined when any of those plugins has no figure. */
  downloads?: number
  plugins: Array<{ id: string; name: string; downloads?: number }>
  /** obsidian-releases commit the numbers come from, when known. */
  commit?: string
  /** ISO time of that commit, else of the fetch. */
  asOf: string
}

export function summarize(
  listings: ReadonlyArray<Listing>,
  stats: Record<string, { downloads?: number } | undefined>,
  owner: string,
  meta: { commit?: string; asOf: string },
): ObsidianStats {
  const prefix = `${owner.toLowerCase()}/`
  const mine = listings
    .filter((p) => String(p.repo ?? "").toLowerCase().startsWith(prefix))
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))
  const plugins = mine.map((p) => {
    const d = stats[p.id]?.downloads
    return { id: p.id, name: p.name ?? p.id, ...(typeof d === "number" && Number.isSafeInteger(d) && d >= 0 ? { downloads: d } : {}) }
  })
  const complete = plugins.every((p) => typeof p.downloads === "number")
  const total = plugins.reduce((sum, p) => sum + (p.downloads ?? 0), 0)
  return {
    count: plugins.length,
    ...(complete ? { downloads: total } : {}),
    plugins,
    ...(meta.commit ? { commit: meta.commit } : {}),
    asOf: meta.asOf,
  }
}

/** Values for `{{obsidian.<key>}}` placeholders. Numbers use thousands separators. */
export function placeholders(s: ObsidianStats | undefined): Record<string, string> {
  if (!s) return {}
  const fmt = (n: number) => n.toLocaleString("en-US")
  const out: Record<string, string> = {
    count: String(s.count),
    asOf: s.asOf.slice(0, 10),
  }
  if (s.downloads !== undefined) out.downloads = fmt(s.downloads)
  for (const p of s.plugins) if (p.downloads !== undefined) out[`downloads:${p.id}`] = fmt(p.downloads)
  return out
}

/** Replace `{{obsidian.key}}`; unknown keys stay as written so a gap is visible in review. */
export function fillPlaceholders(src: string, values: Record<string, string>): string {
  return src.replace(/\{\{\s*obsidian\.([\w:.-]+)\s*\}\}/g, (whole, key: string) => values[key] ?? whole)
}
