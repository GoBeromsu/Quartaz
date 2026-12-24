// plugins/site-seo/index.ts
import fs from "node:fs/promises"
import path from "node:path"
import { h } from "preact"
var xml = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
var unescapeEntities = (s) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, "&")
var isListing = (slug) =>
  slug === "tags" || slug.startsWith("tags/") || (slug !== "index" && slug.endsWith("/index"))
var pageUrl = (baseUrl, slug) =>
  encodeURI(`https://${baseUrl}/${slug === "index" ? "" : slug.replace(/\/index$/, "/")}`)
var languageOf = (data) => {
  const explicit = data.frontmatter?.lang
  if (typeof explicit === "string") return explicit
  const text = `${data.frontmatter?.title ?? ""} ${data.text ?? ""}`
  const hangul = (text.match(/[가-힣]/g) ?? []).length
  const latin = (text.match(/[A-Za-z]/g) ?? []).length
  if (hangul + latin < 50) return "ko"
  return hangul * 5 >= latin ? "ko" : "en"
}
var titleOf = (data) => String(data.frontmatter?.seoTitle ?? data.frontmatter?.title ?? data.slug)
var descriptionOf = (data) =>
  unescapeEntities(String(data.frontmatter?.description ?? data.description ?? "").trim())
var iso = (date) =>
  date instanceof Date && !Number.isNaN(date.getTime()) ? date.toISOString() : void 0
function structuredData(data, baseUrl, siteName, p) {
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
    description: descriptionOf(data) || void 0,
    inLanguage: languageOf(data),
    isPartOf: { "@id": siteId },
  }
  const graph =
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
              keywords: data.frontmatter?.tags?.length ? data.frontmatter.tags : void 0,
              author: { "@type": "Person", "@id": personId, name: p.name, url: home },
              publisher: { "@id": personId },
              isPartOf: { "@type": "Blog", "@id": siteId, name: siteName, url: home },
            },
          ]
  return { "@context": "https://schema.org", "@graph": graph }
}
var SiteSeo = (opts) => {
  const emit = async (ctx, content) => {
    const cfg = ctx.cfg.configuration
    const base = cfg.baseUrl
    const written = []
    const write = async (file, body) => {
      const target = path.join(ctx.argv.output, file)
      await fs.mkdir(path.dirname(target), { recursive: true })
      await fs.writeFile(target, body)
      written.push(target)
    }
    const pages = content
      .map(([, file]) => file.data)
      .filter((d) => d.slug && d.slug !== "404" && d.unlisted !== true && !isListing(d.slug))
    const created = (d) => d.dates?.created?.getTime?.() ?? 0
    const byNewest = [...pages].sort(
      (a, b) => created(b) - created(a) || String(a.slug).localeCompare(String(b.slug)),
    )
    const posts = byNewest.filter((d) => !["index", "about", "writing"].includes(d.slug))
    await write(
      "sitemap.xml",
      `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${byNewest
  .map((d) => {
    const lastmod = iso(d.dates?.modified ?? d.dates?.created)
    return `<url><loc>${xml(pageUrl(base, d.slug))}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`
  })
  .join("\n")}
</urlset>
`,
    )
    await write(
      "index.xml",
      `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>${xml(cfg.pageTitle)}</title>
<link>${pageUrl(base, "index")}</link>
<description>${xml(opts.person.description ?? cfg.pageTitle)}</description>
<atom:link href="https://${base}/index.xml" rel="self" type="application/rss+xml"/>
${posts
  .slice(0, opts.rssLimit ?? 30)
  .map((d) => {
    const url = xml(pageUrl(base, d.slug))
    const date = d.dates?.created?.toUTCString?.()
    return `<item><title>${xml(titleOf(d))}</title><link>${url}</link><guid>${url}</guid><description>${xml(descriptionOf(d))}</description>${date ? `<pubDate>${date}</pubDate>` : ""}</item>`
  })
  .join("\n")}
</channel>
</rss>
`,
    )
    await write(
      "robots.txt",
      ["User-agent: *", "Allow: /", "", `Sitemap: https://${base}/sitemap.xml`]
        .concat(opts.robotsExtra?.length ? ["", ...opts.robotsExtra] : [])
        .join("\n") + "\n",
    )
    if (opts.indexNowKey) await write(`${opts.indexNowKey}.txt`, opts.indexNowKey)
    const line = (d) => {
      const description = descriptionOf(d).replace(/\s+/g, " ")
      const short = description.length > 140 ? `${description.slice(0, 140)}\u2026` : description
      return `- [${titleOf(d)}](${pageUrl(base, d.slug)})${short ? `: ${short}` : ""}`
    }
    const bySlug = new Map(pages.map((d) => [d.slug, d]))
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
        `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><title>${xml(titleOf(bySlug.get(to)))}</title><link rel="canonical" href="${url}"><meta http-equiv="refresh" content="0; url=${url}"></head><body><a href="${url}">${url}</a></body></html>
`,
      )
    }
    return written
  }
  return {
    name: "SiteSeo",
    emit,
    partialEmit: emit,
    externalResources: (ctx) => {
      const cfg = ctx.cfg.configuration
      return {
        additionalHead: [
          h("link", {
            rel: "alternate",
            type: "application/rss+xml",
            title: cfg.pageTitle,
            href: `https://${cfg.baseUrl}/index.xml`,
          }),
          (data) => {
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
var index_default = SiteSeo
export { index_default as default, isListing, languageOf, pageUrl, structuredData }
