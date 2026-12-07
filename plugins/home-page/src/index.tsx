// A one-column, academic-style home page for Quartz, opening on a moving sky
// of the site's own notes. Self-contained: it owns its matcher, layout key,
// styles, sky renderer and build-time data, and imports no other plugin.
// Another page type (e.g. a graph landing) may still match the same slug;
// this one wins by priority.
import {
  buildConstellation,
  fill,
  ownerDownloads,
  recentPosts,
  type PluginListing,
} from "./pure"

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
  skyHint?: string
  skyPause?: string
  skyPlay?: string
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
  /** Moving sky of notes behind the introduction. `false` turns it off. */
  sky?: false | { maxNodes?: number; maxEdges?: number }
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
  return `background-image:url("${p.src}");background-size:${zoom * 100}% auto;background-position:${pos(fx, zoom).toFixed(1)}% ${pos(fy, zoom * aspect).toFixed(1)}%`
}

const RAW = "https://raw.githubusercontent.com/obsidianmd/obsidian-releases/master"

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.json()
}

const css = `
.hp{--hp-w:72rem;--hp-text:46rem;--hp-sky:min(78vh,640px);position:relative;min-height:100vh;background:var(--light);color:var(--darkgray);font-family:var(--bodyFont);line-height:1.6;overflow-x:clip}
.hp a{color:inherit;text-decoration:none}
.hp-sky{position:absolute;inset:0 0 auto 0;width:100%;height:var(--hp-sky);display:block;-webkit-mask-image:linear-gradient(to bottom,#000 62%,transparent);mask-image:linear-gradient(to bottom,#000 62%,transparent)}
.hp-tip{position:absolute;z-index:3;pointer-events:none;font-size:.78rem;color:var(--dark);background:var(--light);border:1px solid var(--lightgray);border-radius:6px;padding:.15rem .45rem;white-space:nowrap;transform:translate(-50%,-150%)}
.hp-wrap{position:relative;z-index:2;max-width:var(--hp-w);margin:0 auto;padding:0 clamp(1.25rem,4vw,2.5rem)}
.hp-top{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding-top:1.4rem;font-size:.92rem}
.hp-top .hp-brand{font-weight:650;color:var(--dark)}
.hp-top nav{display:flex;align-items:center;gap:1rem}
.hp-top nav a:hover,.hp-top button:hover{color:var(--secondary)}
.hp-top button{background:none;border:0;padding:0;font:inherit;color:inherit;cursor:pointer}
.hp-hero{min-height:calc(var(--hp-sky) - 4rem);display:flex;flex-direction:column;justify-content:flex-end;padding-bottom:1.5rem;pointer-events:none}
.hp-hero>*{pointer-events:auto;max-width:var(--hp-text)}
.hp-intro{display:flex;align-items:center;gap:1.2rem;margin-bottom:1.2rem}
.hp-photo{width:96px;height:96px;border-radius:50%;flex:none;background-color:var(--lightgray);background-repeat:no-repeat;display:block;box-shadow:0 0 0 4px var(--light)}
.hp h1{font-size:clamp(1.9rem,3.4vw,2.6rem);line-height:1.15;letter-spacing:-.02em;color:var(--dark);margin:0;font-weight:680}
.hp-role{margin:.3rem 0 0;color:var(--gray);font-size:1.02rem}
.hp-bio p{margin:0 0 .75rem;font-size:clamp(1.02rem,1.25vw,1.14rem);color:var(--darkgray);word-break:keep-all;text-wrap:pretty;text-shadow:0 0 6px var(--light),0 0 14px var(--light)}
.hp-links{display:flex;flex-wrap:wrap;gap:.35rem 1.2rem;margin:.9rem 0 0;font-size:.97rem}
.hp-links a{color:var(--secondary);font-weight:560}
.hp-links a:hover{text-decoration:underline;text-underline-offset:3px}
.hp-hint{margin:.9rem 0 0;font-size:.8rem;color:var(--gray)}.hp-sky-btn{background:none;border:0;padding:0;font:inherit;color:var(--gray);text-decoration:underline;text-underline-offset:3px;cursor:pointer}.hp-sky-btn:hover{color:var(--secondary)}
.hp-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:0 3.5rem;padding:1.5rem 0 4rem}
@media (min-width:960px){.hp-grid{grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr)}}
.hp-sec{margin-top:2rem}
.hp-sec h2{font-size:.82rem;letter-spacing:.08em;text-transform:uppercase;color:var(--gray);font-weight:600;margin:0 0 .6rem;padding-bottom:.45rem;border-bottom:1px solid var(--lightgray)}
.hp-list{list-style:none;margin:0;padding:0}
.hp-list li{padding:.55rem 0;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.15rem 1rem;align-items:baseline}
.hp-list li+li{border-top:1px solid color-mix(in srgb,var(--lightgray) 60%,transparent)}
.hp-t{color:var(--dark);font-weight:600;word-break:keep-all}
a.hp-t:hover{color:var(--secondary)}
.hp-m{color:var(--gray);font-size:.84rem;font-variant-numeric:tabular-nums;white-space:nowrap}
.hp-d{grid-column:1/-1;color:var(--darkgray);font-size:.94rem;word-break:keep-all}
.hp-all{display:inline-block;margin-top:.6rem;font-size:.92rem;color:var(--secondary);font-weight:560}
@media (max-width:600px){.hp{--hp-sky:min(64vh,520px)}.hp-intro{gap:.9rem}.hp-photo{width:76px;height:76px}.hp h1{font-size:1.7rem}}
`

// Sky renderer, bound on every Quartz navigation. Stars drift slowly; lines
// join linked notes that drift near each other. Hover shows a title, a click
// opens the note. Reduced motion paints one still frame.
const skyScript = `(function(){
function rnd(s){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return function(){h+=0x6D2B79F5;var t=h;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
function start(){var c=document.querySelector("[data-hp-sky]");if(!c)return;var data;try{data=JSON.parse(c.getAttribute("data-hp-sky"))}catch(e){return}
var ctx=c.getContext("2d");if(!ctx)return;var root=c.closest("[data-hp]");var tip=root.querySelector(".hp-tip");
var still=matchMedia("(prefers-reduced-motion: reduce)").matches;var paused=false;try{paused=localStorage.getItem("home-sky")==="paused"}catch(e){}var W=0,H=0,dpr=1,raf=0,visible=true,hover=-1,colors={},last=0;
var N=data.nodes.map(function(n){var r=rnd(n[0]);return{slug:n[0],title:n[1],x:r(),y:r(),vx:(r()-.5)*.00006,vy:(r()-.5)*.00004,s:.6+r()*1.4,p:r()*6.28,deg:0}});
var E=data.edges;for(var i=0;i<E.length;i++)N[E[i]].deg++;
function theme(){var cs=getComputedStyle(document.documentElement);colors.dot=cs.getPropertyValue("--gray").trim()||"#888";colors.line=cs.getPropertyValue("--lightgray").trim()||"#ccc";colors.hot=cs.getPropertyValue("--secondary").trim()||"#a52142"}
function size(){var r=c.getBoundingClientRect();dpr=Math.min(2,window.devicePixelRatio||1);W=r.width;H=r.height;c.width=Math.round(W*dpr);c.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)}
function draw(t){ctx.clearRect(0,0,W,H);var R=Math.min(220,W*.16);
ctx.lineWidth=1;for(var i=0;i<E.length;i+=2){var a=N[E[i]],b=N[E[i+1]];var ax=a.x*W,ay=a.y*H,bx=b.x*W,by=b.y*H;var d=Math.hypot(ax-bx,ay-by);if(d>R)continue;var hot=hover===E[i]||hover===E[i+1];ctx.globalAlpha=hot?.9:(1-d/R)*.5;ctx.strokeStyle=hot?colors.hot:colors.line;ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.stroke()}
for(var j=0;j<N.length;j++){var n=N[j];var tw=still?1:.65+.35*Math.sin(t*.0012+n.p);var r=n.s+Math.min(2.2,n.deg*.25);ctx.globalAlpha=j===hover?1:.35+.45*tw;ctx.fillStyle=j===hover?colors.hot:colors.dot;ctx.beginPath();ctx.arc(n.x*W,n.y*H,j===hover?r+1.5:r,0,6.283);ctx.fill()}ctx.globalAlpha=1}
function step(t){if(!visible||paused){raf=0;last=0;return}if(last&&t-last<32){raf=requestAnimationFrame(step);return}var dt=last?Math.min(64,t-last):16;last=t;for(var i=0;i<N.length;i++){var n=N[i];n.x+=n.vx*dt;n.y+=n.vy*dt;if(n.x<-.02)n.x=1.02;if(n.x>1.02)n.x=-.02;if(n.y<-.02)n.y=1.02;if(n.y>1.02)n.y=-.02}draw(t);raf=requestAnimationFrame(step)}
function pick(e){var r=c.getBoundingClientRect();var x=e.clientX-r.left,y=e.clientY-r.top;var best=-1,bd=14;for(var i=0;i<N.length;i++){var d=Math.hypot(N[i].x*W-x,N[i].y*H-y);if(d<bd){bd=d;best=i}}return{i:best,x:x,y:y}}
function fg(e){var r=c.getBoundingClientRect();if(e.clientY>r.bottom||e.clientY<r.top)return true;return!!(e.target.closest&&e.target.closest("a,button,p,h1,h2,ul,li,.hp-intro,.hp-top,.hp-grid,.hp-links"))}function move(e){if(fg(e))return out();var p=pick(e);hover=p.i;root.style.cursor=p.i>=0?"pointer":"";if(tip){if(p.i>=0){tip.textContent=N[p.i].title;tip.style.left=p.x+"px";tip.style.top=p.y+"px";tip.hidden=false}else tip.hidden=true}if(still)draw(0)}
function out(){hover=-1;root.style.cursor="";if(tip)tip.hidden=true;if(still)draw(0)}
function click(e){if(fg(e))return;var sel=window.getSelection&&String(window.getSelection());if(sel)return;var p=pick(e);if(p.i>=0)window.location.assign("/"+N[p.i].slug)}
var pb=root.querySelectorAll("[data-hp-sky-toggle]");function label(){pb.forEach(function(b){b.textContent=b.getAttribute(paused?"data-play":"data-pause");b.setAttribute("aria-pressed",paused?"true":"false")})}function toggle(){paused=!paused;try{localStorage.setItem("home-sky",paused?"paused":"running")}catch(e){}label();if(!paused&&!still&&!raf)raf=requestAnimationFrame(step)}pb.forEach(function(b){b.addEventListener("click",toggle)});label();theme();size();draw(0);if(!still&&!paused)raf=requestAnimationFrame(step);
var ro=new ResizeObserver(function(){size();if(still)draw(0)});ro.observe(c);
var io=new IntersectionObserver(function(es){visible=es[0].isIntersecting;if(visible&&!still&&!paused&&!raf)raf=requestAnimationFrame(step)});io.observe(c);
var mo=new MutationObserver(function(){theme();if(still)draw(0)});mo.observe(document.documentElement,{attributes:true,attributeFilter:["saved-theme"]});
root.addEventListener("pointermove",move);root.addEventListener("pointerleave",out);root.addEventListener("click",click);
if(window.addCleanup)window.addCleanup(function(){cancelAnimationFrame(raf);ro.disconnect();io.disconnect();mo.disconnect();root.removeEventListener("pointermove",move);root.removeEventListener("pointerleave",out);root.removeEventListener("click",click);pb.forEach(function(b){b.removeEventListener("click",toggle)})})}
document.addEventListener("nav",start)})();`

// Language and theme buttons, bound on every Quartz navigation (SPA morphs do
// not re-run inline scripts).
const controlsScript = `document.addEventListener("nav",function(){var r=document.querySelector("[data-hp]");if(!r)return;var a=JSON.parse(r.getAttribute("data-hp-langs")||"[]");function set(l,focus){r.querySelectorAll("[data-hp-lang]").forEach(function(b){b.hidden=b.getAttribute("data-hp-lang")!==l});document.documentElement.lang=l;if(focus){var t=r.querySelector('[data-hp-lang="'+l+'"] [data-hp-toggle]');if(t)t.focus()}}var cur=null;try{cur=localStorage.getItem("home-lang")}catch(e){}if(cur&&a.indexOf(cur)>=0)set(cur,false);function onClick(e){var t=e.target.closest&&e.target.closest("[data-hp-toggle]");if(t){var n=t.getAttribute("data-next");try{localStorage.setItem("home-lang",n)}catch(_){}set(n,true);return}var th=e.target.closest&&e.target.closest("[data-hp-theme]");if(th){var d=document.documentElement.getAttribute("saved-theme")==="dark"?"light":"dark";document.documentElement.setAttribute("saved-theme",d);try{localStorage.setItem("theme",d)}catch(_){}document.dispatchEvent(new CustomEvent("themechange",{detail:{theme:d}}))}}r.addEventListener("click",onClick);if(window.addCleanup)window.addCleanup(function(){r.removeEventListener("click",onClick)});var map=r.getAttribute("data-hp-hash-map");var href=r.getAttribute("data-hp-hash-href");var h=location.hash.slice(1);if(href&&h){try{h=decodeURIComponent(h)}catch(e){}if(!document.getElementById(h)){var m={};try{m=JSON.parse(map||"{}")}catch(e){}location.replace(href+"#"+encodeURIComponent(m[h]||h))}}});`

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
      const list = plugins as PluginListing[]
      const table = stats as Record<string, { downloads?: number }>
      const { count, downloads } = ownerDownloads(list, table, opts.obsidianOwner)
      values.obsidianPlugins = count
      const owner = `${opts.obsidianOwner.toLowerCase()}/`
      const complete = list
        .filter((p) => String(p.repo ?? "").toLowerCase().startsWith(owner))
        .every((p) => typeof table[p.id]?.downloads === "number")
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
      const sky =
        opts.sky === false
          ? null
          : buildConstellation(allFiles as never[], {
              maxNodes: opts.sky?.maxNodes ?? 420,
              maxEdges: opts.sky?.maxEdges ?? 900,
              skipSlugs: slugs,
            })
      const t = (s: string) => fill(s, values)
      const langScript = `(function(){var r=document.currentScript.closest("[data-hp]");if(!r)return;var a=JSON.parse(r.getAttribute("data-hp-langs")||"[]");var s=null;try{s=localStorage.getItem("home-lang")}catch(e){}var p=(navigator.languages||[navigator.language||""]).map(function(x){return String(x).slice(0,2).toLowerCase()});var pick=s&&a.indexOf(s)>=0?s:(p.indexOf(a[0])>=0?a[0]:(a.filter(function(l){return p.indexOf(l)>=0})[0]||a[0]));r.querySelectorAll("[data-hp-lang]").forEach(function(b){b.hidden=b.getAttribute("data-hp-lang")!==pick});document.documentElement.lang=pick})();`
      return (
        <div
          class="hp"
          data-hp
          data-hp-langs={JSON.stringify(langs)}
          data-hp-hash-href={opts.hashRedirect?.href}
          data-hp-hash-map={opts.hashRedirect ? JSON.stringify(opts.hashRedirect.map ?? {}) : undefined}
        >
          {sky && sky.nodes.length > 0 ? (
            <canvas class="hp-sky" data-hp-sky={JSON.stringify(sky)} aria-hidden="true" />
          ) : null}
          <span class="hp-tip" hidden />
          {langs.map((lang, i) => {
            const c = opts.copy[lang]!
            const next = langs[(i + 1) % langs.length] ?? lang
            return (
              <div class="hp-wrap" data-hp-lang={lang} lang={lang} hidden={i !== 0}>
                <header class="hp-top">
                  <a class="hp-brand" href="/">{c.name}</a>
                  <nav>
                    {(c.nav ?? []).map((l) => (
                      <a href={l.href}>{l.label}</a>
                    ))}
                    {langs.length > 1 ? (
                      <button type="button" data-hp-toggle data-next={next} aria-label={c.toggleLabel ?? "Language"}>
                        {next.toUpperCase()}
                      </button>
                    ) : null}
                    {opts.themeToggle ? (
                      <button type="button" data-hp-theme aria-label={c.themeLabel ?? "Toggle dark mode"}>
                        ◐
                      </button>
                    ) : null}
                  </nav>
                </header>
                <section class="hp-hero">
                  <div class="hp-intro">
                    {opts.photo ? <span class="hp-photo" aria-hidden="true" style={photoStyle(opts.photo)} /> : null}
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
                  {sky ? (
                    <p class="hp-hint">
                      {c.skyHint ? <span>{c.skyHint} </span> : null}
                      <button type="button" class="hp-sky-btn" data-hp-sky-toggle data-pause={c.skyPause ?? "Pause"} data-play={c.skyPlay ?? "Play"} aria-pressed="false">
                        {c.skyPause ?? "Pause"}
                      </button>
                    </p>
                  ) : null}
                </section>
                <main class="hp-grid">
                  <div>
                    {(c.sections ?? []).map((s) => (
                      <section class="hp-sec">
                        <h2>{s.title}</h2>
                        <ul class="hp-list">
                          {s.items.map((it) => (
                            <li>
                              {it.href ? (
                                <a class="hp-t" href={it.href}>{t(it.title)}</a>
                              ) : (
                                <span class="hp-t">{t(it.title)}</span>
                              )}
                              {it.meta ? <span class="hp-m">{t(it.meta)}</span> : <span />}
                              {it.desc ? <span class="hp-d">{t(it.desc)}</span> : null}
                            </li>
                          ))}
                        </ul>
                      </section>
                    ))}
                  </div>
                  <div>
                    {posts.length > 0 ? (
                      <section class="hp-sec">
                        <h2>{c.postsTitle ?? "Writing"}</h2>
                        <ul class="hp-list">
                          {posts.map((p) => (
                            <li>
                              <a class="hp-t" href={p.href}>{p.title}</a>
                              <span class="hp-m">
                                {p.date
                                  ? p.date
                                      .toLocaleDateString("sv-SE", { timeZone: opts.timeZone ?? "UTC" })
                                      .replace(/-/g, ".")
                                  : ""}
                              </span>
                            </li>
                          ))}
                        </ul>
                        {c.allPosts ? <a class="hp-all" href={c.allPosts.href}>{c.allPosts.label}</a> : null}
                      </section>
                    ) : null}
                  </div>
                </main>
              </div>
            )
          })}
          <script dangerouslySetInnerHTML={{ __html: langScript }} />
        </div>
      )
    }
    Component.css = css
    Component.afterDOMLoaded = [controlsScript, skyScript]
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
