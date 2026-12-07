/**
 * Build-time helpers that keep the hero's proof points and reading list
 * current without hand-editing the config. DOM-free and deterministic.
 */

export type HeroStats = Record<string, string | number>

/** Replace `{key}` with `stats[key]`; unknown keys are left as written. */
export function fillStats(text: string, stats: HeroStats): string {
  return text.replace(/\{([A-Za-z0-9_.-]+)\}/g, (whole, key: string) => {
    const value = stats[key]
    if (value === undefined || value === null) return whole
    return typeof value === "number" ? value.toLocaleString("en-US") : String(value)
  })
}

export interface FeaturedCandidate {
  slug?: string
  frontmatter?: Record<string, unknown>
  dates?: { created?: Date | string; modified?: Date | string }
}

export interface FeaturedItem {
  title: string
  href: string
  meta?: string
}

function timeOf(file: FeaturedCandidate): number {
  const raw = file.dates?.created ?? file.frontmatter?.date_created ?? file.frontmatter?.date
  const time = raw instanceof Date ? raw.getTime() : typeof raw === "string" ? Date.parse(raw) : NaN
  return Number.isFinite(time) ? time : 0
}

/**
 * Notes whose frontmatter `key` is truthy, newest first (ties by slug), capped
 * at `limit`. A numeric value ranks first (1 before 2) ahead of plain `true`.
 */
export function pickFeatured(
  files: ReadonlyArray<FeaturedCandidate>,
  key: string,
  limit: number,
): FeaturedItem[] {
  const rank = (file: FeaturedCandidate): number => {
    const value = file.frontmatter?.[key]
    return typeof value === "number" && Number.isFinite(value) ? value : Number.POSITIVE_INFINITY
  }
  return files
    .filter((file) => {
      const value = file.frontmatter?.[key]
      return typeof file.slug === "string" && value !== undefined && value !== false && value !== null && value !== 0
    })
    .slice()
    .sort((a, b) => rank(a) - rank(b) || timeOf(b) - timeOf(a) || String(a.slug).localeCompare(String(b.slug)))
    .slice(0, Math.max(0, limit))
    .map((file) => {
      const title = file.frontmatter?.title
      const meta = file.frontmatter?.featuredMeta
      return {
        title: typeof title === "string" && title.trim() ? title : String(file.slug),
        href: `/${String(file.slug).replace(/^\/+/, "")}`,
        ...(typeof meta === "string" && meta.trim() ? { meta } : {}),
      }
    })
}
