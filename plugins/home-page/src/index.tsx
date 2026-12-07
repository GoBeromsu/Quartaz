// A one-column, academic-style home page for Quartz. Self-contained: it
// owns its matcher, layout key, styles and build-time data, and imports no
// other plugin. Another page type (e.g. a graph landing) may still match the
// same slug; this one wins by priority.
import { fill, ownerDownloads, recentPosts, type PluginListing } from "./pure"

type Link = { label: string; href: string }
type Item = { title: string; href?: string; desc?: string; meta?: string }

export interface HomeCopy {
  name: string
  role?: string
  bio?: string[]
  links?: Link[]
  sections?: Array<{ title: string; items: Item[] }>
  postsTitle?: string
  allPosts?: Link
  nav?: Link[]
  toggleLabel?: string
  themeLabel?: string
}

export interface HomePageOptions {
  /** Slugs this page renders. Default `["index"]`. */
  slugs?: string[]
  /** Layout key in `layout.byPageType`. Default `home`. */
  layout?: string
  /** GitHub owner whose Obsidian community plugins are counted at build time. */
  obsidianOwner?: string
  /** `focus` is the point to centre (0–1 of width/height), `zoom` the scale, `aspect` height/width. */
  photo?: { src: string; alt?: string; focus?: [number, number]; zoom?: number; aspect?: number }
  /** Copy per language; the first key is the default. */
  copy: Record<string, HomeCopy>
  posts?: { limit?: number; excludeTags?: string[]; skipSlugs?: string[] }
  /** Show a dark-mode button using Quartz's `saved-theme` / `localStorage.theme` convention. */
  themeToggle?: boolean
  /** Time zone for post dates. Default `UTC`. */
  timeZone?: string
  /** Old `/#id` anchors now living elsewhere: `{ href: "/about", map: { now: "about-me" } }`. */
  hashRedirect?: { href: string; map?: Record<string, string> }
}

function photoStyle(p: NonNullable<HomePageOptions["photo"]>): string {
  const zoom = Math.max(1, p.zoom ?? 1)
  const aspect = p.aspect ?? 1
  const [fx, fy] = p.focus ?? [0.5, 0.5]
  // background-position p% lines up p% of the image with p% of the box, so the
  // focus lands in the centre when p = (f·S − ½)/(S − 1) for scale S.
  const pos = (f: number, scale: number) =>
    scale <= 1 ? 50 : Math.min(100, Math.max(0, ((f * scale - 0.5) / (scale - 1)) * 100))
  const sx = zoom
  const sy = zoom * aspect
  return `background-image:url("${p.src}");background-size:${zoom * 100}% auto;background-position:${pos(fx, sx).toFixed(1)}% ${pos(fy, sy).toFixed(1)}%`
}

const RAW = "https://raw.githubusercontent.com/obsidianmd/obsidian-releases/master"

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.json()
}

const css = `
.hp{--hp-w:44rem;min-height:100vh;background:var(--light);color:var(--darkgray);font-family:var(--bodyFont);line-height:1.6}
.hp a{color:inherit;text-decoration:none}
.hp-top{max-width:var(--hp-w);margin:0 auto;padding:1.4rem 1.25rem 0;display:flex;align-items:center;justify-content:space-between;gap:1rem;font-size:.92rem}
.hp-top .hp-brand{font-weight:650;color:var(--dark)}
.hp-top nav{display:flex;align-items:center;gap:1rem}
.hp-top nav a:hover,.hp-top button:hover{color:var(--secondary)}
.hp-top button{background:none;border:0;padding:0;font:inherit;color:inherit;cursor:pointer}
.hp-main{max-width:var(--hp-w);margin:0 auto;padding:3.2rem 1.25rem 4rem}
.hp-intro{display:flex;align-items:center;gap:1.2rem;margin-bottom:1.3rem}
.hp-photo{width:92px;height:92px;border-radius:50%;flex:none;background-color:var(--lightgray);background-repeat:no-repeat;display:block}
.hp h1{font-size:1.9rem;line-height:1.2;letter-spacing:-.02em;color:var(--dark);margin:0;font-weight:650}
.hp-role{margin:.25rem 0 0;color:var(--gray);font-size:1rem}
.hp-bio p{margin:0 0 .8rem;font-size:1.06rem;color:var(--darkgray);word-break:keep-all;text-wrap:pretty}
.hp-links{display:flex;flex-wrap:wrap;gap:.35rem 1.1rem;margin:1rem 0 2.4rem;font-size:.95rem}
.hp-links a{color:var(--secondary);font-weight:550}
.hp-links a:hover{text-decoration:underline;text-underline-offset:3px}
.hp-sec{margin-top:2.1rem}
.hp-sec h2{font-size:.82rem;letter-spacing:.08em;text-transform:uppercase;color:var(--gray);font-weight:600;margin:0 0 .6rem;padding-bottom:.45rem;border-bottom:1px solid var(--lightgray)}
.hp-list{list-style:none;margin:0;padding:0}
.hp-list li{padding:.5rem 0;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.15rem 1rem;align-items:baseline}
.hp-list li+li{border-top:1px solid color-mix(in srgb,var(--lightgray) 60%,transparent)}
.hp-t{color:var(--dark);font-weight:600;word-break:keep-all}
a.hp-t:hover{color:var(--secondary)}
.hp-m{color:var(--gray);font-size:.84rem;font-variant-numeric:tabular-nums;white-space:nowrap}
.hp-d{grid-column:1/-1;color:var(--darkgray);font-size:.94rem;word-break:keep-all}
.hp-all{display:inline-block;margin-top:.6rem;font-size:.92rem;color:var(--secondary);font-weight:550}
@media (max-width:600px){.hp-main{padding-top:2rem}.hp-intro{gap:.9rem}.hp-photo{width:72px;height:72px}.hp h1{font-size:1.55rem}.hp-bio p{font-size:1rem}.hp-links{margin-bottom:1.8rem}}
`


// Bound on every Quartz navigation (SPA morphs do not re-run inline scripts).
const afterDOMLoaded = `document.addEventListener("nav",function(){var r=document.querySelector("[data-hp]");if(!r)return;var a=JSON.parse(r.getAttribute("data-hp-langs")||"[]");function set(l,focus){r.querySelectorAll("[data-hp-lang]").forEach(function(b){b.hidden=b.getAttribute("data-hp-lang")!==l});document.documentElement.lang=l;if(focus){var t=r.querySelector('[data-hp-lang="'+l+'"] [data-hp-toggle]');if(t)t.focus()}}var cur=null;try{cur=localStorage.getItem("home-lang")}catch(e){}if(cur&&a.indexOf(cur)>=0)set(cur,false);function onClick(e){var t=e.target.closest&&e.target.closest("[data-hp-toggle]");if(t){var n=t.getAttribute("data-next");try{localStorage.setItem("home-lang",n)}catch(_){}set(n,true);return}var th=e.target.closest&&e.target.closest("[data-hp-theme]");if(th){var d=document.documentElement.getAttribute("saved-theme")==="dark"?"light":"dark";document.documentElement.setAttribute("saved-theme",d);try{localStorage.setItem("theme",d)}catch(_){}document.dispatchEvent(new CustomEvent("themechange",{detail:{theme:d}}))}}r.addEventListener("click",onClick);if(window.addCleanup)window.addCleanup(function(){r.removeEventListener("click",onClick)});var map=r.getAttribute("data-hp-hash-map");var href=r.getAttribute("data-hp-hash-href");var h=location.hash.slice(1);if(href&&h){try{h=decodeURIComponent(h)}catch(e){}if(!document.getElementById(h)){var m={};try{m=JSON.parse(map||"{}")}catch(e){}location.replace(href+"#"+encodeURIComponent(m[h]||h))}}});`

const HomePage = async (userOpts?: HomePageOptions) => {
  const opts = userOpts as HomePageOptions
  const slugs = opts?.slugs ?? ["index"]
  const langs = Object.keys(opts?.copy ?? {})

  // Build-time numbers. Any failure leaves them undefined and the
  // `[[...]]` groups that use them disappear instead of showing stale data.
  const values: Record<string, number | undefined> = {}
  if (opts?.obsidianOwner) {
    try {
      const [plugins, stats] = await Promise.all([
        fetchJson(`${RAW}/community-plugins.json`),
        fetchJson(`${RAW}/community-plugin-stats.json`),
      ])
      const { count, downloads } = ownerDownloads(
        plugins as PluginListing[],
        stats as Record<string, { downloads?: number }>,
        opts.obsidianOwner,
      )
      values.obsidianPlugins = count
      const mine = (plugins as PluginListing[]).filter((p) =>
        String(p.repo ?? "").toLowerCase().startsWith(`${opts.obsidianOwner!.toLowerCase()}/`),
      )
      const complete = mine.every((p) => typeof (stats as Record<string, { downloads?: number }>)[p.id]?.downloads === "number")
      // A partial total would under-report; show none rather than a wrong one.
      if (complete) values.obsidianDownloads = downloads
    } catch (error) {
      console.warn(`home-page: Obsidian stats unavailable (${(error as Error).message})`)
    }
  }

  const Body = () => {
    const Component = ({ allFiles }: { allFiles: unknown[] }) => {
      const posts = recentPosts(allFiles as never[], {
        limit: opts.posts?.limit ?? 5,
        excludeTags: opts.posts?.excludeTags,
        skipSlugs: [...slugs, ...(opts.posts?.skipSlugs ?? [])],
      })
      const t = (s: string) => fill(s, values)
      const langScript = `(function(){var r=document.currentScript.closest("[data-hp]");if(!r)return;var a=JSON.parse(r.getAttribute("data-hp-langs")||"[]");var s=null;try{s=localStorage.getItem("home-lang")}catch(e){}var p=(navigator.languages||[navigator.language||""]).map(function(x){return String(x).slice(0,2).toLowerCase()});var pick=s&&a.indexOf(s)>=0?s:(p.indexOf(a[0])>=0?a[0]:(a.filter(function(l){return p.indexOf(l)>=0})[0]||a[0]));r.querySelectorAll("[data-hp-lang]").forEach(function(b){b.hidden=b.getAttribute("data-hp-lang")!==pick});document.documentElement.lang=pick})();`
      return (
        <div class="hp" data-hp data-hp-langs={JSON.stringify(langs)} data-hp-hash-href={opts.hashRedirect?.href} data-hp-hash-map={opts.hashRedirect ? JSON.stringify(opts.hashRedirect.map ?? {}) : undefined}>
          {langs.map((lang, i) => {
            const c = opts.copy[lang]!
            return (
              <div data-hp-lang={lang} lang={lang} hidden={i !== 0}>
                <header class="hp-top">
                  <a class="hp-brand" href="/">{c.name}</a>
                  <nav>
                    {(c.nav ?? []).map((l) => (
                      <a href={l.href}>{l.label}</a>
                    ))}
                    {langs.length > 1 ? <button type="button" data-hp-toggle data-next={langs[(i + 1) % langs.length]} aria-label={c.toggleLabel ?? "Language"}>{(langs[(i + 1) % langs.length] ?? "").toUpperCase()}</button> : null}
                    {opts.themeToggle ? <button type="button" data-hp-theme aria-label={c.themeLabel ?? "Toggle dark mode"}>◐</button> : null}
                  </nav>
                </header>
                <main class="hp-main">
                  <div class="hp-intro">
                    {opts.photo ? (
                      <span class="hp-photo" role="img" aria-label={opts.photo.alt ?? ""} style={photoStyle(opts.photo)} />
                    ) : null}
                    <div>
                      <h1>{c.name}</h1>
                      {c.role ? <p class="hp-role">{c.role}</p> : null}
                    </div>
                  </div>
                  <div class="hp-bio">
                    {(c.bio ?? []).map((p) => (
                      <p>{t(p)}</p>
                    ))}
                  </div>
                  {c.links && c.links.length > 0 ? (
                    <p class="hp-links">
                      {c.links.map((l) => (
                        <a href={l.href}>{l.label}</a>
                      ))}
                    </p>
                  ) : null}
                  {(c.sections ?? []).map((s) => (
                    <section class="hp-sec">
                      <h2>{s.title}</h2>
                      <ul class="hp-list">
                        {s.items.map((it) => (
                          <li>
                            {it.href ? <a class="hp-t" href={it.href}>{t(it.title)}</a> : <span class="hp-t">{t(it.title)}</span>}
                            {it.meta ? <span class="hp-m">{t(it.meta)}</span> : <span />}
                            {it.desc ? <span class="hp-d">{t(it.desc)}</span> : null}
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                  {posts.length > 0 ? (
                    <section class="hp-sec">
                      <h2>{c.postsTitle ?? "Writing"}</h2>
                      <ul class="hp-list">
                        {posts.map((p) => (
                          <li>
                            <a class="hp-t" href={p.href}>{p.title}</a>
                            <span class="hp-m">{p.date ? p.date.toLocaleDateString("sv-SE", { timeZone: opts.timeZone ?? "UTC" }).replace(/-/g, ".") : ""}</span>
                          </li>
                        ))}
                      </ul>
                      {c.allPosts ? <a class="hp-all" href={c.allPosts.href}>{c.allPosts.label}</a> : null}
                    </section>
                  ) : null}
                </main>
              </div>
            )
          })}
          <script dangerouslySetInnerHTML={{ __html: langScript }} />
        </div>
      )
    }
    Component.css = css
    Component.afterDOMLoaded = afterDOMLoaded
    return Component
  }

  return {
    name: "HomePage",
    priority: 30,
    match: ({ slug }: { slug: string }) => slugs.includes(slug),
    layout: opts?.layout ?? "home",
    frame: "minimal",
    body: Body,
  }
}

export default HomePage
