// DOM-free helpers for the home page. Kept pure so they are directly testable.

export interface PluginListing {
  id: string
  repo?: string
}

/** Sum downloads of the community plugins whose repo belongs to `owner`. */
export function ownerDownloads(
  plugins: ReadonlyArray<PluginListing>,
  stats: Record<string, { downloads?: number } | undefined>,
  owner: string,
): { count: number; downloads: number } {
  const prefix = `${owner.toLowerCase()}/`
  const mine = plugins.filter((p) => String(p.repo ?? "").toLowerCase().startsWith(prefix))
  const downloads = mine.reduce((sum, p) => sum + (stats[p.id]?.downloads ?? 0), 0)
  return { count: mine.length, downloads }
}

/** Replace `{key}`; a missing value removes the whole `[[...]]` group that holds it. */
export function fill(text: string, values: Record<string, string | number | undefined>): string {
  const format = (v: string | number) => (typeof v === "number" ? v.toLocaleString("en-US") : v)
  const groups = text.replace(/\[\[(.*?)\]\]/g, (_whole, inner: string) => {
    let missing = false
    const out = inner.replace(/\{(\w+)\}/g, (_m, key: string) => {
      const v = values[key]
      if (v === undefined) {
        missing = true
        return ""
      }
      return format(v)
    })
    return missing ? "" : out
  })
  return groups.replace(/\{(\w+)\}/g, (whole, key: string) => {
    const v = values[key]
    return v === undefined ? whole : format(v)
  })
}

export interface NoteLike {
  slug?: string
  frontmatter?: Record<string, unknown>
  dates?: { created?: Date | string }
}

export interface PostItem {
  title: string
  href: string
  date?: Date
}

const toDate = (raw: unknown): Date | undefined => {
  const d = raw instanceof Date ? raw : typeof raw === "string" ? new Date(raw) : undefined
  return d && Number.isFinite(d.getTime()) ? d : undefined
}

/**
 * Recent posts: notes that are not one of `skipSlugs`, not unlisted/draft and
 * carry none of `excludeTags`; newest first, ties by slug.
 */
export function recentPosts(
  notes: ReadonlyArray<NoteLike>,
  opts: { limit: number; skipSlugs?: string[]; excludeTags?: string[] },
): PostItem[] {
  const skip = new Set(opts.skipSlugs ?? [])
  const banned = new Set((opts.excludeTags ?? []).map((t) => t.toLowerCase()))
  const time = (n: NoteLike) => toDate(n.dates?.created ?? n.frontmatter?.date_created)?.getTime() ?? 0
  return notes
    .filter((n) => {
      if (typeof n.slug !== "string" || skip.has(n.slug) || n.slug.startsWith("tags/")) return false
      if (n.slug.endsWith("/index") || n.slug.includes("_attachments")) return false
      const fm = n.frontmatter ?? {}
      if (fm.unlisted === true || fm.draft === true || fm.publish === false) return false
      const tags = Array.isArray(fm.tags) ? fm.tags.map((t) => String(t).toLowerCase()) : []
      return !tags.some((t) => banned.has(t))
    })
    .slice()
    .sort((a, b) => time(b) - time(a) || String(a.slug).localeCompare(String(b.slug)))
    .slice(0, Math.max(0, opts.limit))
    .map((n) => {
      const title = n.frontmatter?.title
      const date = toDate(n.dates?.created ?? n.frontmatter?.date_created)
      return {
        title: typeof title === "string" && title.trim() ? title : String(n.slug),
        href: `/${String(n.slug)}`,
        ...(date ? { date } : {}),
      }
    })
}

export interface ConstellationNote {
  slug?: string
  links?: unknown[]
  frontmatter?: Record<string, unknown>
}

export interface Constellation {
  /** [slug, title] per node. */
  nodes: Array<[string, string]>
  /** Flat pairs of node indices: a0, b0, a1, b1, ... */
  edges: number[]
}

/**
 * Nodes and edges for the hero sky: real wiki links first, then notes that
 * share a tag, chained in slug order so a tag adds a path rather than a
 * clique. Deterministic for the same input.
 */
export function buildConstellation(
  notes: ReadonlyArray<ConstellationNote>,
  opts: { maxNodes: number; maxEdges: number; skipSlugs?: string[] },
): Constellation {
  const skip = new Set(opts.skipSlugs ?? [])
  const usable = notes
    .filter((n) => {
      if (typeof n.slug !== "string" || skip.has(n.slug)) return false
      const slug = n.slug.toLowerCase()
      // System and folder pages are not notes anyone wants to open from the sky.
      if (slug === "404" || slug.startsWith("tags/") || slug === "index" || slug.endsWith("/index")) return false
      if (slug.startsWith("inbox/") || slug.includes("/inbox/") || slug.includes("_attachments")) return false
      const fm = n.frontmatter ?? {}
      return fm.unlisted !== true && fm.draft !== true && fm.publish !== false
    })
    .slice()
    .sort((a, b) => String(a.slug).localeCompare(String(b.slug)))
    .slice(0, Math.max(0, opts.maxNodes))
  const index = new Map<string, number>()
  const nodes: Array<[string, string]> = usable.map((n, i) => {
    index.set(String(n.slug), i)
    const title = n.frontmatter?.title
    return [String(n.slug), typeof title === "string" && title.trim() ? title : String(n.slug)]
  })
  const seen = new Set<string>()
  const edges: number[] = []
  const add = (a: number, b: number) => {
    if (a === b || edges.length / 2 >= opts.maxEdges) return
    const key = a < b ? `${a}-${b}` : `${b}-${a}`
    if (seen.has(key)) return
    seen.add(key)
    edges.push(a, b)
  }
  usable.forEach((n, i) => {
    for (const raw of n.links ?? []) {
      const target = String(raw).replace(/^\/+|\/+$/g, "").split("#")[0] ?? ""
      const j = index.get(target)
      if (j !== undefined) add(i, j)
    }
  })
  const byTag = new Map<string, number[]>()
  usable.forEach((n, i) => {
    const tags = Array.isArray(n.frontmatter?.tags) ? (n.frontmatter!.tags as unknown[]) : []
    for (const t of tags) {
      const key = String(t).toLowerCase()
      const list = byTag.get(key) ?? []
      list.push(i)
      byTag.set(key, list)
    }
  })
  for (const key of [...byTag.keys()].sort()) {
    const list = byTag.get(key)!
    for (let k = 1; k < list.length; k++) add(list[k - 1]!, list[k]!)
  }
  return { nodes, edges }
}
