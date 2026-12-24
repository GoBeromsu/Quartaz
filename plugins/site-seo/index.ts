import fs from "node:fs/promises"
import path from "node:path"
import { h } from "preact"

interface PersonOptions {
  name: string
  alternateName?: string[]
  jobTitle?: string[]
  description?: string
  image?: string
  email?: string
  alumniOf?: string[]
  knowsAbout?: string[]
  sameAs?: string[]
}

export interface SiteSeoOptions {
  person: PersonOptions
  /** `<meta name content>` pairs written on the home page to prove site ownership. */
  verification?: Record<string, string>
  /** Extra lines appended to robots.txt (for example Daum's ownership line). */
  robotsExtra?: string[]
  /** Served as `/<key>.txt` so IndexNow submissions can be verified. */
  indexNowKey?: string
  /** Old path -> current path, for URLs that were renamed after being published. */
  redirects?: Record<string, string>
  llms?: { summary?: string; featured?: string[] }
  rssLimit?: number
}

type PageData = Record<string, any>
type Page = [unknown, { data: PageData }]

const xml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

const unescapeEntities = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, "&")

/** Tag and folder listings repeat links that `/writing` already carries. */
export const isListing = (slug: string) =>
  slug === "tags" || slug.startsWith("tags/") || (slug !== "index" && slug.endsWith("/index"))

export const pageUrl = (baseUrl: string, slug: string) =>
  encodeURI(`https://${baseUrl}/${slug === "index" ? "" : slug.replace(/\/index$/, "/")}`)

export const languageOf = (data: PageData) => {
  const explicit = data.frontmatter?.lang
  if (typeof explicit === "string") return explicit
  const text = `${data.frontmatter?.title ?? ""} ${data.text ?? ""}`
  const hangul = (text.match(/[가-힣]/g) ?? []).length
  const latin = (text.match(/[A-Za-z]/g) ?? []).length
  // Pages drawn by components (home, writing) carry no text of their own; the site default applies.
  if (hangul + latin < 50) return "ko"
  return hangul * 5 >= latin ? "ko" : "en"
}

const titleOf = (data: PageData): string =>
  String(data.frontmatter?.seoTitle ?? data.frontmatter?.title ?? data.slug)

const descriptionOf = (data: PageData): string =>
  unescapeEntities(String(data.frontmatter?.description ?? data.description ?? "").trim())

const iso = (date: unknown) =>
  date instanceof Date && !Number.isNaN(date.getTime()) ? date.toISOString() : undefined

export function structuredData(
  data: PageData,
  baseUrl: string,
  siteName: string,
  p: PersonOptions,
) {
  const slug = String(data.slug)
  const home = pageUrl(baseUrl, "index")
  const url = pageUrl(baseUrl, slug)
  const personId = `${home}#person`
  const siteId = `${home}#website`
  const site = {
    "@type": "WebSite",
    "@id": siteId,
    url: home,
    name: siteName,
    alternateName: [...(p.alternateName ?? []), baseUrl],
    inLanguage: ["ko", "en"],
    publisher: { "@id": personId },
  }
  const person = {
    "@type": "Person",
    "@id": personId,
    name: p.name,
    alternateName: p.alternateName,
    url: home,
    image: p.image && new URL(p.image, home).toString(),
    jobTitle: p.jobTitle,
    description: p.description,
    email: p.email,
    alumniOf: p.alumniOf?.map((name) => ({ "@type": "CollegeOrUniversity", name })),
    knowsAbout: p.knowsAbout,
    sameAs: p.sameAs,
  }
  const page = {
    "@id": `${url}#page`,
    url,
    name: titleOf(data),
    description: descriptionOf(data) || undefined,
    inLanguage: languageOf(data),
    isPartOf: { "@id": siteId },
  }
  const graph: object[] =
    slug === "index" || slug === "about"
      ? [
          site,
          person,
          {
            "@type": "ProfilePage",
            ...page,
            dateCreated: iso(data.dates?.created),
            dateModified: iso(data.dates?.modified),
            mainEntity: { "@id": personId },
          },
        ]
      : slug === "writing"
        ? [site, person, { "@type": "CollectionPage", ...page, author: { "@id": personId } }]
        : [
            {
              "@type": "BlogPosting",
              "@id": `${url}#article`,
              mainEntityOfPage: url,
              url,
              headline: titleOf(data),
              description: page.description,
              image: encodeURI(`https://${baseUrl}/${slug}-og-image.webp`),
              datePublished: iso(data.dates?.created),
              dateModified: iso(data.dates?.modified),
              inLanguage: page.inLanguage,
              keywords: data.frontmatter?.tags?.length ? data.frontmatter.tags : undefined,
              author: { "@type": "Person", "@id": personId, name: p.name, url: home },
              publisher: { "@id": personId },
              isPartOf: { "@type": "Blog", "@id": siteId, name: siteName, url: home },
            },
          ]
  return { "@context": "https://schema.org", "@graph": graph }
}

const SiteSeo = (opts: SiteSeoOptions) => {
  const emit = async (ctx: any, content: Page[]) => {
    const cfg = ctx.cfg.configuration
    const base: string = cfg.baseUrl
    const written: string[] = []
    const write = async (file: string, body: string) => {
      const target = path.join(ctx.argv.output, file)
      await fs.mkdir(path.dirname(target), { recursive: true })
      await fs.writeFile(target, body)
      written.push(target)
    }

    const pages = content
      .map(([, file]) => file.data)
      .filter((d) => d.slug && d.slug !== "404" && d.unlisted !== true && !isListing(d.slug))
    const created = (d: PageData) => d.dates?.created?.getTime?.() ?? 0
    const byNewest = [...pages].sort(
      (a, b) => created(b) - created(a) || String(a.slug).localeCompare(String(b.slug)),
    )
    const posts = byNewest.filter((d) => !["index", "about", "writing"].includes(d.slug))

    await write(
      "sitemap.xml",
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${byNewest
        .map((d) => {
          const lastmod = iso(d.dates?.modified ?? d.dates?.created)
          return `<url><loc>${xml(pageUrl(base, d.slug))}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`
        })
        .join("\n")}\n</urlset>\n`,
    )

    await write(
      "index.xml",
      `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n<channel>\n<title>${xml(cfg.pageTitle)}</title>\n<link>${pageUrl(base, "index")}</link>\n<description>${xml(opts.person.description ?? cfg.pageTitle)}</description>\n<atom:link href="https://${base}/index.xml" rel="self" type="application/rss+xml"/>\n${posts
        .slice(0, opts.rssLimit ?? 30)
        .map((d) => {
          const url = xml(pageUrl(base, d.slug))
          const date = d.dates?.created?.toUTCString?.()
          return `<item><title>${xml(titleOf(d))}</title><link>${url}</link><guid>${url}</guid><description>${xml(descriptionOf(d))}</description>${date ? `<pubDate>${date}</pubDate>` : ""}</item>`
        })
        .join("\n")}\n</channel>\n</rss>\n`,
    )

    await write(
      "robots.txt",
      ["User-agent: *", "Allow: /", "", `Sitemap: https://${base}/sitemap.xml`]
        .concat(opts.robotsExtra?.length ? ["", ...opts.robotsExtra] : [])
        .join("\n") + "\n",
    )

    if (opts.indexNowKey) await write(`${opts.indexNowKey}.txt`, opts.indexNowKey)

    const line = (d: PageData) => {
      const description = descriptionOf(d).replace(/\s+/g, " ")
      const short = description.length > 140 ? `${description.slice(0, 140)}…` : description
      return `- [${titleOf(d)}](${pageUrl(base, d.slug)})${short ? `: ${short}` : ""}`
    }
    const bySlug = new Map(pages.map((d) => [d.slug as string, d]))
    const featured = (opts.llms?.featured ?? []).flatMap((slug) => bySlug.get(slug) ?? [])
    await write(
      "llms.txt",
      [
        `# ${opts.person.alternateName?.[0] ?? opts.person.name} (${opts.person.name})`,
        "",
        `> ${opts.person.description ?? ""}`,
        "",
        opts.llms?.summary?.trim() ?? "",
        "",
        "## Main pages",
        "",
        ...["index", "about", "writing"].flatMap((slug) => bySlug.get(slug) ?? []).map(line),
        "",
        "## Selected writing",
        "",
        ...featured.map(line),
        "",
        "## Profiles",
        "",
        ...(opts.person.sameAs ?? []).map((url) => `- ${url}`),
        "",
        "## Optional",
        "",
        `- [All pages](https://${base}/sitemap.xml)`,
        `- [RSS](https://${base}/index.xml)`,
        "",
      ].join("\n"),
    )

    for (const [from, to] of Object.entries(opts.redirects ?? {})) {
      if (!bySlug.has(to)) {
        console.warn(`[site-seo] redirect target "${to}" does not exist, skipped: ${from}`)
        continue
      }
      const url = xml(pageUrl(base, to))
      await write(
        `${from}.html`,
        `<!DOCTYPE html>\n<html lang="ko"><head><meta charset="utf-8"><title>${xml(titleOf(bySlug.get(to)!))}</title><link rel="canonical" href="${url}"><meta http-equiv="refresh" content="0; url=${url}"></head><body><a href="${url}">${url}</a></body></html>\n`,
      )
    }
    return written
  }

  return {
    name: "SiteSeo",
    emit,
    partialEmit: emit,
    externalResources: (ctx: any) => {
      const cfg = ctx.cfg.configuration
      return {
        additionalHead: [
          h("link", {
            rel: "alternate",
            type: "application/rss+xml",
            title: cfg.pageTitle,
            href: `https://${cfg.baseUrl}/index.xml`,
          }),
          (data: PageData) => {
            const slug = String(data.slug ?? "")
            if (slug === "404") return h("meta", { name: "robots", content: "noindex" })
            const canonical = h("link", { rel: "canonical", href: pageUrl(cfg.baseUrl, slug) })
            if (isListing(slug)) {
              return h("meta", { name: "robots", content: "noindex, follow" })
            }
            const json = JSON.stringify(
              structuredData(data, cfg.baseUrl, cfg.pageTitle, opts.person),
            ).replace(/</g, "\\u003c")
            return [
              canonical,
              ...(slug === "index"
                ? Object.entries(opts.verification ?? {}).map(([name, content]) =>
                    h("meta", { name, content }),
                  )
                : []),
              h("script", {
                type: "application/ld+json",
                dangerouslySetInnerHTML: { __html: json },
              }),
            ]
          },
        ],
      }
    },
  }
}

export default SiteSeo
