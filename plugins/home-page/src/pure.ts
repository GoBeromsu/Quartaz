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
 * carry none of `excludeTags`; `featured` notes first (numbers pin an order),
 * then newest, ties by slug.
 */
export function recentPosts(
  notes: ReadonlyArray<NoteLike>,
  opts: { limit: number; skipSlugs?: string[]; excludeTags?: string[] },
): PostItem[] {
  const skip = new Set(opts.skipSlugs ?? [])
  const banned = new Set((opts.excludeTags ?? []).map((t) => t.toLowerCase()))
  const rank = (n: NoteLike) => {
    const f = n.frontmatter?.featured
    return typeof f === "number" ? f : f === true ? 1e6 : Number.POSITIVE_INFINITY
  }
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
    .sort((a, b) => rank(a) - rank(b) || time(b) - time(a) || String(a.slug).localeCompare(String(b.slug)))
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
