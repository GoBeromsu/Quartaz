// src/pure.ts
function ownerDownloads(plugins, stats, owner) {
  const prefix = `${owner.toLowerCase()}/`;
  const mine = plugins.filter((p) => String(p.repo ?? "").toLowerCase().startsWith(prefix));
  const downloads = mine.reduce((sum, p) => sum + (stats[p.id]?.downloads ?? 0), 0);
  return { count: mine.length, downloads };
}
function fill(text, values) {
  const format = (v) => typeof v === "number" ? v.toLocaleString("en-US") : v;
  const groups = text.replace(/\[\[(.*?)\]\]/g, (_whole, inner) => {
    let missing = false;
    const out = inner.replace(/\{(\w+)\}/g, (_m, key) => {
      const v = values[key];
      if (v === void 0) {
        missing = true;
        return "";
      }
      return format(v);
    });
    return missing ? "" : out;
  });
  return groups.replace(/\{(\w+)\}/g, (whole, key) => {
    const v = values[key];
    return v === void 0 ? whole : format(v);
  });
}
var toDate = (raw) => {
  const d = raw instanceof Date ? raw : typeof raw === "string" ? new Date(raw) : void 0;
  return d && Number.isFinite(d.getTime()) ? d : void 0;
};
function recentPosts(notes, opts) {
  const skip = new Set(opts.skipSlugs ?? []);
  const banned = new Set((opts.excludeTags ?? []).map((t) => t.toLowerCase()));
  const time = (n) => toDate(n.dates?.created ?? n.frontmatter?.date_created)?.getTime() ?? 0;
  return notes.filter((n) => {
    if (typeof n.slug !== "string" || skip.has(n.slug) || n.slug.startsWith("tags/")) return false;
    if (n.slug.endsWith("/index") || n.slug.includes("_attachments")) return false;
    const fm = n.frontmatter ?? {};
    if (fm.unlisted === true || fm.draft === true || fm.publish === false) return false;
    const tags = Array.isArray(fm.tags) ? fm.tags.map((t) => String(t).toLowerCase()) : [];
    return !tags.some((t) => banned.has(t));
  }).slice().sort((a, b) => time(b) - time(a) || String(a.slug).localeCompare(String(b.slug))).slice(0, Math.max(0, opts.limit)).map((n) => {
    const title = n.frontmatter?.title;
    const date = toDate(n.dates?.created ?? n.frontmatter?.date_created);
    return {
      title: typeof title === "string" && title.trim() ? title : String(n.slug),
      href: `/${String(n.slug)}`,
      ...date ? { date } : {}
    };
  });
}
function buildConstellation(notes, opts) {
  const skip = new Set(opts.skipSlugs ?? []);
  const usable = notes.filter((n) => {
    if (typeof n.slug !== "string" || skip.has(n.slug)) return false;
    const slug = n.slug.toLowerCase();
    if (slug === "404" || slug.startsWith("tags/") || slug === "index" || slug.endsWith("/index")) return false;
    if (slug.startsWith("inbox/") || slug.includes("/inbox/") || slug.includes("_attachments")) return false;
    const fm = n.frontmatter ?? {};
    return fm.unlisted !== true && fm.draft !== true && fm.publish !== false;
  }).slice().sort((a, b) => String(a.slug).localeCompare(String(b.slug))).slice(0, Math.max(0, opts.maxNodes));
  const index = /* @__PURE__ */ new Map();
  const nodes = usable.map((n, i) => {
    index.set(String(n.slug), i);
    const title = n.frontmatter?.title;
    return [String(n.slug), typeof title === "string" && title.trim() ? title : String(n.slug)];
  });
  const seen = /* @__PURE__ */ new Set();
  const edges = [];
  const add = (a, b) => {
    if (a === b || edges.length / 2 >= opts.maxEdges) return;
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (seen.has(key)) return;
    seen.add(key);
    edges.push(a, b);
  };
  usable.forEach((n, i) => {
    for (const raw of n.links ?? []) {
      const target = String(raw).replace(/^\/+|\/+$/g, "").split("#")[0] ?? "";
      const j = index.get(target);
      if (j !== void 0) add(i, j);
    }
  });
  const byTag = /* @__PURE__ */ new Map();
  usable.forEach((n, i) => {
    const tags = Array.isArray(n.frontmatter?.tags) ? n.frontmatter.tags : [];
    for (const t of tags) {
      const key = String(t).toLowerCase();
      const list = byTag.get(key) ?? [];
      list.push(i);
      byTag.set(key, list);
    }
  });
  for (const key of [...byTag.keys()].sort()) {
    const list = byTag.get(key);
    for (let k = 1; k < list.length; k++) add(list[k - 1], list[k]);
  }
  return { nodes, edges };
}

// src/index.tsx
import { jsx, jsxs } from "preact/jsx-runtime";
function photoStyle(p) {
  const zoom = Math.max(1, p.zoom ?? 1);
  const aspect = p.aspect ?? 1;
  const [fx, fy] = p.focus ?? [0.5, 0.5];
  const pos = (f, scale) => scale <= 1 ? 50 : Math.min(100, Math.max(0, (f * scale - 0.5) / (scale - 1) * 100));
  return `background-image:url("${p.src}");background-size:${zoom * 100}% auto;background-position:${pos(fx, zoom).toFixed(1)}% ${pos(fy, zoom * aspect).toFixed(1)}%`;
}
var RAW = "https://raw.githubusercontent.com/obsidianmd/obsidian-releases/master";
async function fetchJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(15e3) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}
var css = `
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
`;
var skyScript = `(function(){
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
document.addEventListener("nav",start)})();`;
var controlsScript = `document.addEventListener("nav",function(){var r=document.querySelector("[data-hp]");if(!r)return;var a=JSON.parse(r.getAttribute("data-hp-langs")||"[]");function set(l,focus){r.querySelectorAll("[data-hp-lang]").forEach(function(b){b.hidden=b.getAttribute("data-hp-lang")!==l});document.documentElement.lang=l;if(focus){var t=r.querySelector('[data-hp-lang="'+l+'"] [data-hp-toggle]');if(t)t.focus()}}var cur=null;try{cur=localStorage.getItem("home-lang")}catch(e){}if(cur&&a.indexOf(cur)>=0)set(cur,false);function onClick(e){var t=e.target.closest&&e.target.closest("[data-hp-toggle]");if(t){var n=t.getAttribute("data-next");try{localStorage.setItem("home-lang",n)}catch(_){}set(n,true);return}var th=e.target.closest&&e.target.closest("[data-hp-theme]");if(th){var d=document.documentElement.getAttribute("saved-theme")==="dark"?"light":"dark";document.documentElement.setAttribute("saved-theme",d);try{localStorage.setItem("theme",d)}catch(_){}document.dispatchEvent(new CustomEvent("themechange",{detail:{theme:d}}))}}r.addEventListener("click",onClick);if(window.addCleanup)window.addCleanup(function(){r.removeEventListener("click",onClick)});var map=r.getAttribute("data-hp-hash-map");var href=r.getAttribute("data-hp-hash-href");var h=location.hash.slice(1);if(href&&h){try{h=decodeURIComponent(h)}catch(e){}if(!document.getElementById(h)){var m={};try{m=JSON.parse(map||"{}")}catch(e){}location.replace(href+"#"+encodeURIComponent(m[h]||h))}}});`;
var HomePage = async (userOpts) => {
  const opts = userOpts;
  const slugs = opts?.slugs ?? ["index"];
  const langs = Object.keys(opts?.copy ?? {});
  const values = {};
  if (opts?.obsidianOwner) {
    try {
      const [plugins, stats] = await Promise.all([
        fetchJson(`${RAW}/community-plugins.json`),
        fetchJson(`${RAW}/community-plugin-stats.json`)
      ]);
      const list = plugins;
      const table = stats;
      const { count, downloads } = ownerDownloads(list, table, opts.obsidianOwner);
      values.obsidianPlugins = count;
      const owner = `${opts.obsidianOwner.toLowerCase()}/`;
      const complete = list.filter((p) => String(p.repo ?? "").toLowerCase().startsWith(owner)).every((p) => typeof table[p.id]?.downloads === "number");
      if (complete) values.obsidianDownloads = downloads;
    } catch (error) {
      console.warn(`home-page: Obsidian stats unavailable (${error.message})`);
    }
  }
  const Body = () => {
    const Component = ({ allFiles }) => {
      const posts = recentPosts(allFiles, {
        limit: opts.posts?.limit ?? 5,
        excludeTags: opts.posts?.excludeTags,
        skipSlugs: [...slugs, ...opts.posts?.skipSlugs ?? []]
      });
      const sky = opts.sky === false ? null : buildConstellation(allFiles, {
        maxNodes: opts.sky?.maxNodes ?? 420,
        maxEdges: opts.sky?.maxEdges ?? 900,
        skipSlugs: slugs
      });
      const t = (s) => fill(s, values);
      const langScript = `(function(){var r=document.currentScript.closest("[data-hp]");if(!r)return;var a=JSON.parse(r.getAttribute("data-hp-langs")||"[]");var s=null;try{s=localStorage.getItem("home-lang")}catch(e){}var p=(navigator.languages||[navigator.language||""]).map(function(x){return String(x).slice(0,2).toLowerCase()});var pick=s&&a.indexOf(s)>=0?s:(p.indexOf(a[0])>=0?a[0]:(a.filter(function(l){return p.indexOf(l)>=0})[0]||a[0]));r.querySelectorAll("[data-hp-lang]").forEach(function(b){b.hidden=b.getAttribute("data-hp-lang")!==pick});document.documentElement.lang=pick})();`;
      return /* @__PURE__ */ jsxs(
        "div",
        {
          class: "hp",
          "data-hp": true,
          "data-hp-langs": JSON.stringify(langs),
          "data-hp-hash-href": opts.hashRedirect?.href,
          "data-hp-hash-map": opts.hashRedirect ? JSON.stringify(opts.hashRedirect.map ?? {}) : void 0,
          children: [
            sky && sky.nodes.length > 0 ? /* @__PURE__ */ jsx("canvas", { class: "hp-sky", "data-hp-sky": JSON.stringify(sky), "aria-hidden": "true" }) : null,
            /* @__PURE__ */ jsx("span", { class: "hp-tip", hidden: true }),
            langs.map((lang, i) => {
              const c = opts.copy[lang];
              const next = langs[(i + 1) % langs.length] ?? lang;
              return /* @__PURE__ */ jsxs("div", { class: "hp-wrap", "data-hp-lang": lang, lang, hidden: i !== 0, children: [
                /* @__PURE__ */ jsxs("header", { class: "hp-top", children: [
                  /* @__PURE__ */ jsx("a", { class: "hp-brand", href: "/", children: c.name }),
                  /* @__PURE__ */ jsxs("nav", { children: [
                    (c.nav ?? []).map((l) => /* @__PURE__ */ jsx("a", { href: l.href, children: l.label })),
                    langs.length > 1 ? /* @__PURE__ */ jsx("button", { type: "button", "data-hp-toggle": true, "data-next": next, "aria-label": c.toggleLabel ?? "Language", children: next.toUpperCase() }) : null,
                    opts.themeToggle ? /* @__PURE__ */ jsx("button", { type: "button", "data-hp-theme": true, "aria-label": c.themeLabel ?? "Toggle dark mode", children: "\u25D0" }) : null
                  ] })
                ] }),
                /* @__PURE__ */ jsxs("section", { class: "hp-hero", children: [
                  /* @__PURE__ */ jsxs("div", { class: "hp-intro", children: [
                    opts.photo ? /* @__PURE__ */ jsx("span", { class: "hp-photo", "aria-hidden": "true", style: photoStyle(opts.photo) }) : null,
                    /* @__PURE__ */ jsxs("div", { children: [
                      /* @__PURE__ */ jsx("h1", { children: c.name }),
                      c.role ? /* @__PURE__ */ jsx("p", { class: "hp-role", children: c.role }) : null
                    ] })
                  ] }),
                  /* @__PURE__ */ jsx("div", { class: "hp-bio", children: (c.bio ?? []).map((p) => /* @__PURE__ */ jsx("p", { children: t(p) })) }),
                  c.links && c.links.length > 0 ? /* @__PURE__ */ jsx("p", { class: "hp-links", children: c.links.map((l) => /* @__PURE__ */ jsx("a", { href: l.href, children: l.label })) }) : null,
                  sky ? /* @__PURE__ */ jsxs("p", { class: "hp-hint", children: [
                    c.skyHint ? /* @__PURE__ */ jsxs("span", { children: [
                      c.skyHint,
                      " "
                    ] }) : null,
                    /* @__PURE__ */ jsx("button", { type: "button", class: "hp-sky-btn", "data-hp-sky-toggle": true, "data-pause": c.skyPause ?? "Pause", "data-play": c.skyPlay ?? "Play", "aria-pressed": "false", children: c.skyPause ?? "Pause" })
                  ] }) : null
                ] }),
                /* @__PURE__ */ jsxs("main", { class: "hp-grid", children: [
                  /* @__PURE__ */ jsx("div", { children: (c.sections ?? []).map((s) => /* @__PURE__ */ jsxs("section", { class: "hp-sec", children: [
                    /* @__PURE__ */ jsx("h2", { children: s.title }),
                    /* @__PURE__ */ jsx("ul", { class: "hp-list", children: s.items.map((it) => /* @__PURE__ */ jsxs("li", { children: [
                      it.href ? /* @__PURE__ */ jsx("a", { class: "hp-t", href: it.href, children: t(it.title) }) : /* @__PURE__ */ jsx("span", { class: "hp-t", children: t(it.title) }),
                      it.meta ? /* @__PURE__ */ jsx("span", { class: "hp-m", children: t(it.meta) }) : /* @__PURE__ */ jsx("span", {}),
                      it.desc ? /* @__PURE__ */ jsx("span", { class: "hp-d", children: t(it.desc) }) : null
                    ] })) })
                  ] })) }),
                  /* @__PURE__ */ jsx("div", { children: posts.length > 0 ? /* @__PURE__ */ jsxs("section", { class: "hp-sec", children: [
                    /* @__PURE__ */ jsx("h2", { children: c.postsTitle ?? "Writing" }),
                    /* @__PURE__ */ jsx("ul", { class: "hp-list", children: posts.map((p) => /* @__PURE__ */ jsxs("li", { children: [
                      /* @__PURE__ */ jsx("a", { class: "hp-t", href: p.href, children: p.title }),
                      /* @__PURE__ */ jsx("span", { class: "hp-m", children: p.date ? p.date.toLocaleDateString("sv-SE", { timeZone: opts.timeZone ?? "UTC" }).replace(/-/g, ".") : "" })
                    ] })) }),
                    c.allPosts ? /* @__PURE__ */ jsx("a", { class: "hp-all", href: c.allPosts.href, children: c.allPosts.label }) : null
                  ] }) : null })
                ] })
              ] });
            }),
            /* @__PURE__ */ jsx("script", { dangerouslySetInnerHTML: { __html: langScript } })
          ]
        }
      );
    };
    Component.css = css;
    Component.afterDOMLoaded = [controlsScript, skyScript];
    return Component;
  };
  return {
    name: "HomePage",
    priority: 30,
    match: ({ slug }) => slugs.includes(slug),
    layout: opts?.layout ?? "home",
    frame: "minimal",
    body: Body
  };
};
var index_default = HomePage;
export {
  index_default as default
};
