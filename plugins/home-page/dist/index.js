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

// src/index.tsx
import { jsx, jsxs } from "preact/jsx-runtime";
function photoStyle(p) {
  const zoom = Math.max(1, p.zoom ?? 1);
  const aspect = p.aspect ?? 1;
  const [fx, fy] = p.focus ?? [0.5, 0.5];
  const pos = (f, scale) => scale <= 1 ? 50 : Math.min(100, Math.max(0, (f * scale - 0.5) / (scale - 1) * 100));
  const sx = zoom;
  const sy = zoom * aspect;
  return `background-image:url("${p.src}");background-size:${zoom * 100}% auto;background-position:${pos(fx, sx).toFixed(1)}% ${pos(fy, sy).toFixed(1)}%`;
}
var RAW = "https://raw.githubusercontent.com/obsidianmd/obsidian-releases/master";
async function fetchJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(15e3) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}
var css = `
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
`;
var afterDOMLoaded = `document.addEventListener("nav",function(){var r=document.querySelector("[data-hp]");if(!r)return;var a=JSON.parse(r.getAttribute("data-hp-langs")||"[]");function set(l,focus){r.querySelectorAll("[data-hp-lang]").forEach(function(b){b.hidden=b.getAttribute("data-hp-lang")!==l});document.documentElement.lang=l;if(focus){var t=r.querySelector('[data-hp-lang="'+l+'"] [data-hp-toggle]');if(t)t.focus()}}var cur=null;try{cur=localStorage.getItem("home-lang")}catch(e){}if(cur&&a.indexOf(cur)>=0)set(cur,false);function onClick(e){var t=e.target.closest&&e.target.closest("[data-hp-toggle]");if(t){var n=t.getAttribute("data-next");try{localStorage.setItem("home-lang",n)}catch(_){}set(n,true);return}var th=e.target.closest&&e.target.closest("[data-hp-theme]");if(th){var d=document.documentElement.getAttribute("saved-theme")==="dark"?"light":"dark";document.documentElement.setAttribute("saved-theme",d);try{localStorage.setItem("theme",d)}catch(_){}document.dispatchEvent(new CustomEvent("themechange",{detail:{theme:d}}))}}r.addEventListener("click",onClick);if(window.addCleanup)window.addCleanup(function(){r.removeEventListener("click",onClick)});var map=r.getAttribute("data-hp-hash-map");var href=r.getAttribute("data-hp-hash-href");var h=location.hash.slice(1);if(href&&h){try{h=decodeURIComponent(h)}catch(e){}if(!document.getElementById(h)){var m={};try{m=JSON.parse(map||"{}")}catch(e){}location.replace(href+"#"+encodeURIComponent(m[h]||h))}}});`;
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
      const { count, downloads } = ownerDownloads(
        plugins,
        stats,
        opts.obsidianOwner
      );
      values.obsidianPlugins = count;
      const mine = plugins.filter(
        (p) => String(p.repo ?? "").toLowerCase().startsWith(`${opts.obsidianOwner.toLowerCase()}/`)
      );
      const complete = mine.every((p) => typeof stats[p.id]?.downloads === "number");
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
      const t = (s) => fill(s, values);
      const langScript = `(function(){var r=document.currentScript.closest("[data-hp]");if(!r)return;var a=JSON.parse(r.getAttribute("data-hp-langs")||"[]");var s=null;try{s=localStorage.getItem("home-lang")}catch(e){}var p=(navigator.languages||[navigator.language||""]).map(function(x){return String(x).slice(0,2).toLowerCase()});var pick=s&&a.indexOf(s)>=0?s:(p.indexOf(a[0])>=0?a[0]:(a.filter(function(l){return p.indexOf(l)>=0})[0]||a[0]));r.querySelectorAll("[data-hp-lang]").forEach(function(b){b.hidden=b.getAttribute("data-hp-lang")!==pick});document.documentElement.lang=pick})();`;
      return /* @__PURE__ */ jsxs("div", { class: "hp", "data-hp": true, "data-hp-langs": JSON.stringify(langs), "data-hp-hash-href": opts.hashRedirect?.href, "data-hp-hash-map": opts.hashRedirect ? JSON.stringify(opts.hashRedirect.map ?? {}) : void 0, children: [
        langs.map((lang, i) => {
          const c = opts.copy[lang];
          return /* @__PURE__ */ jsxs("div", { "data-hp-lang": lang, lang, hidden: i !== 0, children: [
            /* @__PURE__ */ jsxs("header", { class: "hp-top", children: [
              /* @__PURE__ */ jsx("a", { class: "hp-brand", href: "/", children: c.name }),
              /* @__PURE__ */ jsxs("nav", { children: [
                (c.nav ?? []).map((l) => /* @__PURE__ */ jsx("a", { href: l.href, children: l.label })),
                langs.length > 1 ? /* @__PURE__ */ jsx("button", { type: "button", "data-hp-toggle": true, "data-next": langs[(i + 1) % langs.length], "aria-label": c.toggleLabel ?? "Language", children: (langs[(i + 1) % langs.length] ?? "").toUpperCase() }) : null,
                opts.themeToggle ? /* @__PURE__ */ jsx("button", { type: "button", "data-hp-theme": true, "aria-label": c.themeLabel ?? "Toggle dark mode", children: "\u25D0" }) : null
              ] })
            ] }),
            /* @__PURE__ */ jsxs("main", { class: "hp-main", children: [
              /* @__PURE__ */ jsxs("div", { class: "hp-intro", children: [
                opts.photo ? /* @__PURE__ */ jsx("span", { class: "hp-photo", role: "img", "aria-label": opts.photo.alt ?? "", style: photoStyle(opts.photo) }) : null,
                /* @__PURE__ */ jsxs("div", { children: [
                  /* @__PURE__ */ jsx("h1", { children: c.name }),
                  c.role ? /* @__PURE__ */ jsx("p", { class: "hp-role", children: c.role }) : null
                ] })
              ] }),
              /* @__PURE__ */ jsx("div", { class: "hp-bio", children: (c.bio ?? []).map((p) => /* @__PURE__ */ jsx("p", { children: t(p) })) }),
              c.links && c.links.length > 0 ? /* @__PURE__ */ jsx("p", { class: "hp-links", children: c.links.map((l) => /* @__PURE__ */ jsx("a", { href: l.href, children: l.label })) }) : null,
              (c.sections ?? []).map((s) => /* @__PURE__ */ jsxs("section", { class: "hp-sec", children: [
                /* @__PURE__ */ jsx("h2", { children: s.title }),
                /* @__PURE__ */ jsx("ul", { class: "hp-list", children: s.items.map((it) => /* @__PURE__ */ jsxs("li", { children: [
                  it.href ? /* @__PURE__ */ jsx("a", { class: "hp-t", href: it.href, children: t(it.title) }) : /* @__PURE__ */ jsx("span", { class: "hp-t", children: t(it.title) }),
                  it.meta ? /* @__PURE__ */ jsx("span", { class: "hp-m", children: t(it.meta) }) : /* @__PURE__ */ jsx("span", {}),
                  it.desc ? /* @__PURE__ */ jsx("span", { class: "hp-d", children: t(it.desc) }) : null
                ] })) })
              ] })),
              posts.length > 0 ? /* @__PURE__ */ jsxs("section", { class: "hp-sec", children: [
                /* @__PURE__ */ jsx("h2", { children: c.postsTitle ?? "Writing" }),
                /* @__PURE__ */ jsx("ul", { class: "hp-list", children: posts.map((p) => /* @__PURE__ */ jsxs("li", { children: [
                  /* @__PURE__ */ jsx("a", { class: "hp-t", href: p.href, children: p.title }),
                  /* @__PURE__ */ jsx("span", { class: "hp-m", children: p.date ? p.date.toLocaleDateString("sv-SE", { timeZone: opts.timeZone ?? "UTC" }).replace(/-/g, ".") : "" })
                ] })) }),
                c.allPosts ? /* @__PURE__ */ jsx("a", { class: "hp-all", href: c.allPosts.href, children: c.allPosts.label }) : null
              ] }) : null
            ] })
          ] });
        }),
        /* @__PURE__ */ jsx("script", { dangerouslySetInnerHTML: { __html: langScript } })
      ] });
    };
    Component.css = css;
    Component.afterDOMLoaded = afterDOMLoaded;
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
