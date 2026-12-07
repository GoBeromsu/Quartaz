import type {
  QuartzComponent,
  QuartzComponentConstructor,
  QuartzComponentProps,
} from "@quartz-community/types"
import type { GraphLandingHeroCopy, GraphLandingPageOptions } from "../pageType"
import {
  applyHeroLanguage,
  HERO_LANGUAGE_STORAGE_KEY,
  nextHeroLanguage,
  pickHeroLanguage,
} from "../heroLanguage"
import { profileBlocks } from "../profile"
import { fillStats, pickFeatured, type HeroStats } from "../heroAuto"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { ProfileSections } from "./ProfileSections"
// @ts-expect-error - inline script import handled by tsup inline-script-loader
import graphLandingScript from "../scripts/graph-landing.inline.ts"
import styles from "./styles/graph-landing.scss"
import { resolveLocale, type LocaleEntry } from "../locale"
import type { JSX } from "preact"

interface MultilingualFields {
  locale?: string
  translationKey?: string
}

interface MultilingualCfg {
  sourceLocale?: string
  locales?: LocaleEntry[]
}

interface OverlayCopy {
  labelsShow: string
  labelsHide: string
  relayout: string
  notes: string
  tags: string
  links: string
  countsTemplate: string
  lensAll: string
  lensTag: string
  lensFolder: string
  spacing: string
  zoom: string
  articles: string
  about: string
  themeToggle: string
  languageToggle: string
  filtersToggle: string
  controls: string
  audioStop: string
  audioPlay: string
  musicLibraryOpen: string
  musicLibraryClose: string
  musicLibraryTitle: string
  musicCurrentTrack: string
  folderRoot: string
  previewHint: string
  hint: string
  zoomIn: string
  zoomOut: string
  zoomReset: string
  zoomControls: string
  previewTagTemplate: string
  inspectOpen: string
  inspectOpenExternal: string
  inspectConnected: string
  inspectClose: string
  inspectEmpty: string
  profileNav: string
  profileScroll: string
  folders: string
  tune: string
  nodeSize: string
  edgeWidth: string
  hubGravity: string
}

interface LocaleToggleLink {
  id: string
  href: string
  label: string
  ariaLabel: string
}

function overlayCopyForLocale(localeId: string): OverlayCopy {
  if (localeId === "ko") {
    return {
      labelsShow: "라벨 보이기",
      labelsHide: "라벨 숨기기",
      relayout: "다시 정렬",
      notes: "노트",
      tags: "태그",
      links: "링크",
      countsTemplate: "{n} 노드 · {m} 엣지",
      lensAll: "전체",
      lensTag: "태그",
      lensFolder: "폴더",
      spacing: "Spacing",
      zoom: "Zoom",
      articles: "Blog",
      about: "About",
      themeToggle: "라이트/다크 모드 전환",
      languageToggle: "언어 전환",
      filtersToggle: "필터",
      controls: "Controls",
      audioStop: "노래 끄기",
      audioPlay: "노래 켜기",
      musicLibraryOpen: "레코드 컬렉션 열기",
      musicLibraryClose: "레코드 컬렉션 닫기",
      musicLibraryTitle: "레코드",
      musicCurrentTrack: "현재 트랙",
      folderRoot: "루트",
      previewHint: "클릭하면 연결이 열립니다",
      hint: "끌어서 돌리고, 핀치나 Ctrl/⌘+스크롤로 확대하며, 점을 누르면 열립니다",
      zoomIn: "확대",
      zoomOut: "축소",
      zoomReset: "전체 보기",
      zoomControls: "그래프 확대",
      previewTagTemplate: "{n}개 노트",
      inspectOpen: "본문 읽기",
      inspectOpenExternal: "열기",
      inspectConnected: "연결",
      inspectClose: "닫기",
      inspectEmpty: "직접 연결된 별이 없습니다",
      profileNav: "소개 섹션",
      profileScroll: "Scroll",
      folders: "폴더",
      tune: "Tune",
      nodeSize: "Node size",
      edgeWidth: "Edge width",
      hubGravity: "허브 인력",
    }
  }

  return {
    labelsShow: "Show labels",
    labelsHide: "Hide labels",
    relayout: "Re-layout",
    notes: "Notes",
    tags: "Tags",
    links: "Links",
    countsTemplate: "{n} nodes · {m} edges",
    lensAll: "All",
    lensTag: "Tags",
    lensFolder: "Folders",
    spacing: "Spacing",
    zoom: "Zoom",
    articles: "Blog",
    about: "About",
    themeToggle: "Toggle light / dark mode",
    languageToggle: "Switch language",
    filtersToggle: "Filters",
    controls: "Controls",
    audioStop: "Stop music",
    audioPlay: "Play music",
    musicLibraryOpen: "Open record collection",
    musicLibraryClose: "Close record collection",
    musicLibraryTitle: "Records",
    musicCurrentTrack: "Current track",
    folderRoot: "Root",
    previewHint: "Click to inspect connections",
    hint: "Drag to orbit, pinch or Ctrl/⌘ + scroll to zoom, tap a dot to open",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    zoomReset: "Reset view",
    zoomControls: "Graph zoom",
    previewTagTemplate: "{n} notes",
    inspectOpen: "Read note",
    inspectOpenExternal: "Open",
    inspectConnected: "Connected",
    inspectClose: "Close",
    inspectEmpty: "No direct connections",
    profileNav: "Profile sections",
    profileScroll: "Scroll",
    folders: "Folders",
    tune: "Tune",
    nodeSize: "Node size",
    edgeWidth: "Edge width",
    hubGravity: "Hub gravity",
  }
}

function slugToAbsHref(slug: string): string {
  const isIndex = slug === "index" || slug.endsWith("/index")
  const withoutIndex = isIndex ? slug.replace(/\/?index$/, "") : slug
  if (withoutIndex.length === 0) {
    return "/"
  }
  const encoded = withoutIndex
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/")
  // Flat pages (ko/graph.html) are served extensionless without a trailing
  // slash on GitHub Pages; only folder indexes keep the trailing slash.
  return isIndex ? `/${encoded}/` : `/${encoded}`
}

function switchAriaLabel(targetLocaleId: string, targetName: string): string {
  if (targetLocaleId === "en") {
    return "Switch to English"
  }
  if (targetLocaleId === "ko") {
    return "한국어로 전환"
  }
  return `Switch to ${targetName}`
}

// Finds a site page by its multilingual translationKey when a plugin provides
// one, otherwise by plain slug (`about`, `ko/about`). No plugin is required.
function findLocaleSlug(
  allFiles: QuartzComponentProps["allFiles"],
  translationKey: string,
  localeId: string,
  prefixed: boolean,
): string | null {
  const plainSlug = prefixed ? `${localeId}/${translationKey}` : translationKey
  const match = allFiles.find((file) => {
    if (typeof file.slug !== "string" || file.slug === "index") {
      return false
    }
    const multilingual = file.multilingual as MultilingualFields | undefined
    if (multilingual?.translationKey) {
      return multilingual.translationKey === translationKey && multilingual.locale === localeId
    }
    return file.slug === plainSlug || file.slug === `${plainSlug}/index`
  })
  return typeof match?.slug === "string" ? match.slug : null
}

// Single toggle to the other published language: same page's translation
// via translationKey, falling back to the target locale home.
function localeToggleLink(
  allFiles: QuartzComponentProps["allFiles"],
  locales: LocaleEntry[],
  currentLocale: string,
  translationKey: string,
): LocaleToggleLink | null {
  const other = locales.find((locale) => locale.id !== currentLocale)
  if (!other) {
    return null
  }
  const slug =
    findLocaleSlug(allFiles, translationKey, other.id, true) ??
    findLocaleSlug(allFiles, "home", other.id, true)
  if (!slug) {
    return null
  }
  const label =
    other.id === "en" ? "English" : other.id === "ko" ? "Korean" : (other.nativeName ?? other.id)
  return {
    id: other.id,
    href: slugToAbsHref(slug),
    label,
    ariaLabel: switchAriaLabel(other.id, label),
  }
}

function pathToRoot(slug: string): string {
  const root = slug
    .split("/")
    .filter(Boolean)
    .slice(0, -1)
    .map(() => "..")
    .join("/")
  return root || "."
}

export default ((pageOptions?: GraphLandingPageOptions) => {
  const options = pageOptions ?? {}

  // dispatcher.ts always calls `pageType.body(undefined)`, so any per-page
  // options must be closed over here, one level up, rather than threaded
  // through the constructor's own (unused) call arguments.
  // "기술은 의도를\n증폭한다." + "의도" -> 기술은 <em>의도</em>를<br>증폭한다.
  function renderHeadline(title: string, emphasis?: string) {
    const lines = title.split("\n")
    return lines.flatMap((line, lineIndex) => {
      const parts: Array<string | JSX.Element> = []
      if (emphasis && line.includes(emphasis)) {
        const at = line.indexOf(emphasis)
        parts.push(line.slice(0, at), <em>{emphasis}</em>, line.slice(at + emphasis.length))
      } else {
        parts.push(line)
      }
      return lineIndex < lines.length - 1 ? [...parts, <br />] : parts
    })
  }

  // One copy block per language: the default (site locale) visible, each
  // translation hidden until the inline script picks the visitor's language.
  function heroCopyBlocks(
    hero: GraphLandingPageOptions["hero"],
    defaultLang: string,
  ): Array<{ lang: string; copy: GraphLandingHeroCopy; hidden: boolean }> {
    if (!hero) return []
    const { translations, fallbackLanguage: _fallback, ...base } = hero
    const blocks = [{ lang: defaultLang, copy: base, hidden: false }]
    for (const [lang, copy] of Object.entries(translations ?? {})) {
      if (lang === defaultLang) continue
      blocks.push({ lang, copy: { ...base, ...copy }, hidden: true })
    }
    return blocks
  }

  // Runs synchronously where it sits, so the swap lands before first paint.
  const heroLanguageScript = `(function(){var s=document.currentScript;if(!s)return;var r=s.closest(".graph-landing")||s.parentNode;var b=r.querySelectorAll("[data-hero-lang]");var a=[];for(var i=0;i<b.length;i++){var l=b[i].getAttribute("data-hero-lang");if(a.indexOf(l)<0)a.push(l);}var st=null;try{st=localStorage.getItem(${JSON.stringify(HERO_LANGUAGE_STORAGE_KEY)});}catch(e){}var p=navigator.languages||[navigator.language||""];var pick=st&&a.indexOf(st)>=0?st:(${pickHeroLanguage.toString()})(a,p,s.getAttribute("data-hero-fallback"));if(!pick)return;(${applyHeroLanguage.toString()})(r,pick,(${nextHeroLanguage.toString()})(a,pick));})();`

  // Read once per build; a missing or broken file leaves `{key}` text as is.
  let heroStats: HeroStats = {}
  if (options.heroStats) {
    try {
      heroStats = JSON.parse(readFileSync(resolve(process.cwd(), options.heroStats), "utf8")) as HeroStats
    } catch {
      heroStats = {}
    }
  }

  const GraphLandingConstructor: QuartzComponentConstructor = () => {
    const GraphLanding: QuartzComponent = ({ fileData, cfg, allFiles }: QuartzComponentProps) => {
      const multilingual = fileData.multilingual as MultilingualFields | undefined
      const slug = typeof fileData.slug === "string" ? fileData.slug : ""
      const multilingualCfg = (
        cfg as QuartzComponentProps["cfg"] & { multilingual?: MultilingualCfg }
      ).multilingual
      const locales = multilingualCfg?.locales ?? []
      const { localeId, sourceLocale, prefixed } = resolveLocale({
        frontmatterLocale: multilingual?.locale,
        slug,
        locales,
        sourceLocale: multilingualCfg?.sourceLocale,
        defaultLocale: options.defaultLocale,
        siteLocale: cfg.locale,
      })
      const localePrefixes = locales.map((locale) => locale.id).join(",")
      const copy = overlayCopyForLocale(localeId)
      const translationKey = multilingual?.translationKey ?? "graph"
      const localeToggle =
        locales.length > 1 ? localeToggleLink(allFiles, locales, localeId, translationKey) : null
      const homeSlug = findLocaleSlug(allFiles, "home", localeId, prefixed)
      const writingSlug = findLocaleSlug(allFiles, "writing", localeId, prefixed)
      const aboutSlug = findLocaleSlug(allFiles, "about", localeId, prefixed)
      const homeHref = homeSlug ? slugToAbsHref(homeSlug) : prefixed ? `/${localeId}/` : "/"
      const aboutHref = aboutSlug ? slugToAbsHref(aboutSlug) : null
      const writingHref = writingSlug ? slugToAbsHref(writingSlug) : null
      const siteTitle = cfg.pageTitle ?? "Graph"
      const graphIndexPath = `${pathToRoot(slug)}/static/graphIndex.json`
      const heroBlocks = heroCopyBlocks(options.hero, localeId).map((block) => {
        const featured = block.copy.featured
        const picked =
          featured?.frontmatterKey !== undefined
            ? pickFeatured(allFiles, featured.frontmatterKey, featured.limit ?? 3)
            : []
        return {
          ...block,
          copy: {
            ...block.copy,
            facts: block.copy.facts?.map((fact) => ({
              value: fillStats(fact.value, heroStats),
              label: fillStats(fact.label, heroStats),
            })),
            featured: featured
              ? {
                  ...featured,
                  // Opted-in notes first, topped up from the hand-written list.
                  items:
                    featured.frontmatterKey !== undefined
                      ? [
                          ...picked,
                          ...(featured.items ?? []).filter(
                            (item) => !picked.some((pick) => pick.href === item.href),
                          ),
                        ].slice(0, featured.limit ?? 3)
                      : (featured.items ?? []),
                }
              : undefined,
          },
        }
      })
      // UI strings that sit after the hero copy follow the hero's language:
      // one span per hero language, swapped by the same language script.
      const localized = (pick: (copy: OverlayCopy) => string) =>
        heroBlocks.length > 1
          ? heroBlocks.map((block) => (
              <span data-hero-lang={block.lang} lang={block.lang} hidden={block.hidden}>
                {pick(overlayCopyForLocale(block.lang))}
              </span>
            ))
          : pick(copy)
      // Shown in the nav when the hero has translations: switches to the next one.
      const heroToggleLang = nextHeroLanguage(
        heroBlocks.map((block) => block.lang),
        localeId,
      )
      const profile = profileBlocks(
        options.profile,
        localeId,
        heroBlocks.map((block) => block.lang),
      )

      return (
        <div
          class="graph-landing"
          data-rail-open="false"
          data-hero={options.hero ? "true" : undefined}
          data-profile={profile.length > 0 ? "true" : undefined}
          data-locale={localeId}
          data-source-locale={sourceLocale}
          data-locale-prefixes={localePrefixes}
          data-index-source={options.indexSource}
          data-graph-index-path={graphIndexPath}
          data-max-rendered-nodes={options.maxRenderedNodes}
          data-expand-hops={options.maxRenderedNodes !== undefined ? options.expandHops : undefined}
          data-tag-cooc-disabled={options.tagCooccurrence === false ? "true" : undefined}
          data-tag-cooc-max-tags-per-note={
            options.tagCooccurrence ? options.tagCooccurrence.maxTagsPerNote : undefined
          }
          data-tag-cooc-max-edges={
            options.tagCooccurrence ? options.tagCooccurrence.maxEdges : undefined
          }
          data-graph-render-mode={options.renderMode === "3d" ? "3d" : undefined}
          data-graph-layout-freeze-after-warmup={
            options.layout?.freezeAfterWarmup ? "true" : undefined
          }
          data-graph-layout-warmup-ticks={options.layout?.warmupTicks}
          data-graph-layout-cooldown-ticks={options.layout?.cooldownTicks}
          data-graph-layout-charge-theta={options.layout?.chargeTheta}
          data-graph-layout-incremental-warmup={
            options.layout?.incrementalWarmup ? "true" : undefined
          }
          data-graph-lod-label-distance={options.lod?.labelDistance}
          data-graph-lod-cull-distance={options.lod?.cullDistance}
          data-graph-lod-fog={options.lod?.fog ? "true" : undefined}
          data-graph-lod-link-resolution={options.lod?.linkResolution}
          data-graph-lod-share-link-resources={options.lod?.shareLinkResources ? "true" : undefined}
          data-graph-interaction-incremental-repaint={
            options.interaction?.incrementalRepaint ? "true" : undefined
          }
          data-graph-music-tracks={JSON.stringify(options.music?.tracks ?? [])}
          data-graph-music-vinyl-fx={options.music?.vinylFx === false ? "false" : undefined}
          data-graph-default-locale={options.defaultLocale}
          data-counts-template={copy.countsTemplate}
          data-folder-root-label={copy.folderRoot}
          data-legend-notes={copy.notes}
          data-legend-tags={copy.tags}
          data-legend-links={copy.links}
          data-legend-folders={copy.folders}
          data-preview-tag-template={copy.previewTagTemplate}
          data-inspect-read={copy.inspectOpen}
          data-inspect-open-external={copy.inspectOpenExternal}
          data-audio-stop={copy.audioStop}
          data-audio-play={copy.audioPlay}
          data-music-library-open={copy.musicLibraryOpen}
          data-music-library-close={copy.musicLibraryClose}
          data-music-library-title={copy.musicLibraryTitle}
          data-music-current-track={copy.musicCurrentTrack}
          data-inspect-connected={copy.inspectConnected}
          data-inspect-empty={copy.inspectEmpty}
        >
          <link rel="preconnect" href="https://esm.sh" crossOrigin="anonymous" />
          <link rel="dns-prefetch" href="https://esm.sh" />
          <section class="graph-landing__hero" aria-label="Knowledge graph">
            <div class="graph-landing__canvas" id="graph-landing-mount"></div>
            <div class="graph-landing__loading" aria-hidden="true">
              <span></span>
              <span></span>
              <span></span>
            </div>
            <div class="graph-landing__overlay">
              <div class="graph-landing__chrome">
                <div class="graph-landing__title-block graph-landing__title-block--chrome">
                  <a class="graph-landing__title" href={homeHref}>
                    {siteTitle}
                  </a>
                </div>
                <nav class="graph-landing__top-right" aria-label="Site">
                  {writingHref ? (
                    <a class="graph-landing__nav-link" href={writingHref}>
                      {copy.articles}
                    </a>
                  ) : null}
                  {aboutHref ? (
                    <a class="graph-landing__nav-link" href={aboutHref}>
                      {copy.about}
                    </a>
                  ) : null}
                  {localeToggle ? (
                    <a
                      class="graph-landing__locale-toggle"
                      href={localeToggle.href}
                      lang={localeToggle.id}
                      hreflang={localeToggle.id}
                      aria-label={localeToggle.ariaLabel}
                      data-preferred-locale={localeToggle.id}
                    >
                      {localeToggle.label}
                    </a>
                  ) : null}
                  {heroToggleLang ? (
                    <button
                      type="button"
                      class="graph-landing__locale-toggle"
                      data-hero-lang-toggle
                      lang={heroToggleLang}
                      aria-label={copy.languageToggle}
                    >
                      {heroToggleLang.toUpperCase()}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    class="graph-landing__icon-btn"
                    data-graph-theme
                    aria-label={copy.themeToggle}
                  >
                    <svg
                      class="graph-landing__icon graph-landing__icon--sun"
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <circle
                        cx="12"
                        cy="12"
                        r="4.4"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.6"
                      />
                      <path
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.6"
                        stroke-linecap="round"
                        d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"
                      />
                    </svg>
                    <svg
                      class="graph-landing__icon graph-landing__icon--moon"
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.6"
                        stroke-linejoin="round"
                        d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z"
                      />
                    </svg>
                  </button>
                </nav>
              </div>
              {heroBlocks.map(({ lang, copy, hidden }) => (
                <div class="graph-landing__copy" data-hero-lang={lang} lang={lang} hidden={hidden}>
                  {copy.eyebrow ? <p class="graph-landing__eyebrow">{copy.eyebrow}</p> : null}
                  {copy.title ? (
                    <h1 class="graph-landing__headline">
                      {renderHeadline(copy.title, copy.titleEmphasis)}
                    </h1>
                  ) : null}
                  {copy.lede ? <p class="graph-landing__lede">{copy.lede}</p> : null}
                  {copy.facts && copy.facts.length > 0 ? (
                    <dl class="graph-landing__proof">
                      {copy.facts.map((fact) => (
                        <div class="graph-landing__proof-item">
                          <dt>{fact.label}</dt>
                          <dd>{fact.value}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                  {copy.featured && (copy.featured.items ?? []).length > 0 ? (
                    <nav class="graph-landing__featured" aria-label={copy.featured.label}>
                      {copy.featured.label ? (
                        <p class="graph-landing__featured-label">{copy.featured.label}</p>
                      ) : null}
                      <ul>
                        {(copy.featured.items ?? []).map((item) => (
                          <li>
                            <a href={item.href}>
                              <span>{item.title}</span>
                              {item.meta ? <small>{item.meta}</small> : null}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </nav>
                  ) : null}
                  {copy.actions && copy.actions.length > 0 ? (
                    <div class="graph-landing__actions">
                      {copy.actions.map((action) => (
                        <a
                          class={
                            action.accent
                              ? "graph-landing__btn graph-landing__btn--accent"
                              : "graph-landing__btn"
                          }
                          href={action.href}
                        >
                          {action.label}
                        </a>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
              {options.hashRedirect ? (
                <script
                  dangerouslySetInnerHTML={{
                    __html: `(function(){var h=location.hash.slice(1);if(!h)return;try{h=decodeURIComponent(h)}catch(e){}if(document.getElementById(h))return;var m=${JSON.stringify(options.hashRedirect.map ?? {})};location.replace(${JSON.stringify(options.hashRedirect.href)}+"#"+encodeURIComponent(m[h]||h));})();`,
                  }}
                />
              ) : null}
              {heroBlocks.length > 1 ? (
                <script
                  data-hero-fallback={options.hero?.fallbackLanguage}
                  dangerouslySetInnerHTML={{ __html: heroLanguageScript }}
                />
              ) : null}
              <button
                type="button"
                class="graph-landing__scrim"
                data-graph-rail-scrim
                aria-label={copy.inspectClose}
                hidden
              ></button>
              <button
                type="button"
                class="graph-landing__rail-toggle"
                data-graph-rail-toggle
                aria-expanded="false"
                aria-controls="graph-landing-rail"
                aria-label={copy.controls}
                title={copy.controls}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 18 18"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    d="M3 5h12M3 9h12M3 13h12"
                  />
                </svg>
              </button>
              <div class="graph-landing__music-dock" data-graph-music-dock>
                <button
                  type="button"
                  class="graph-landing__audio-toggle"
                  data-graph-audio-toggle
                  data-playing="false"
                  aria-pressed="false"
                  aria-label={copy.audioPlay}
                  title={copy.audioPlay}
                >
                  <span class="graph-landing__turntable" aria-hidden="true">
                    <span class="graph-landing__turntable-plinth">
                      <span class="graph-landing__turntable-record" data-graph-record>
                        <span class="graph-landing__turntable-label"></span>
                        <span class="graph-landing__turntable-spindle"></span>
                      </span>
                      <svg
                        class="graph-landing__turntable-tonearm"
                        viewBox="0 0 32 32"
                        focusable="false"
                      >
                        <circle cx="25" cy="7" r="2.5" />
                        <path d="M24.2 8.8 17.6 19.6 12.5 22.2" />
                        <path d="m10.3 21.6 3.9 1.8-1.4 2.7-3.9-1.8Z" />
                      </svg>
                    </span>
                  </span>
                </button>
                <span
                  class="graph-landing__music-now"
                  data-graph-music-now
                  hidden
                  aria-live="polite"
                >
                  <span class="graph-landing__music-now-title" data-graph-music-now-title></span>
                  <span class="graph-landing__music-now-artist" data-graph-music-now-artist></span>
                </span>
                <button
                  type="button"
                  class="graph-landing__music-library-toggle"
                  data-graph-music-library-toggle
                  aria-controls="graph-landing-music-library"
                  aria-expanded="false"
                  aria-label={copy.musicLibraryOpen}
                  title={copy.musicLibraryOpen}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path
                      d="M5 5.5h14v13H5zM8 9h8M8 12h8M8 15h5"
                      fill="none"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-width="1.7"
                    />
                  </svg>
                </button>
              </div>
              <section
                class="graph-landing__music-library"
                id="graph-landing-music-library"
                data-graph-music-library
                aria-label={copy.musicLibraryTitle}
                aria-hidden="true"
                hidden
              >
                <div class="graph-landing__deck" aria-hidden="true">
                  <span class="graph-landing__deck-platter">
                    <span class="graph-landing__deck-record" data-graph-record>
                      <span class="graph-landing__deck-label"></span>
                      <span class="graph-landing__deck-spindle"></span>
                    </span>
                    <svg class="graph-landing__deck-tonearm" viewBox="0 0 32 32" focusable="false">
                      <circle cx="25" cy="7" r="2.5" />
                      <path d="M24.2 8.8 17.6 19.6 12.5 22.2" />
                      <path d="m10.3 21.6 3.9 1.8-1.4 2.7-3.9-1.8Z" />
                    </svg>
                  </span>
                  <span class="graph-landing__deck-copy">
                    <span class="graph-landing__deck-title" data-graph-deck-title></span>
                    <span class="graph-landing__deck-artist" data-graph-deck-artist></span>
                    <span class="graph-landing__deck-meta">
                      <span class="graph-landing__deck-lamp"></span>
                      33⅓ RPM
                    </span>
                  </span>
                </div>
                <div class="graph-landing__music-library-heading">
                  <span>{copy.musicLibraryTitle}</span>
                  <span data-graph-music-status aria-live="polite"></span>
                </div>
                <div class="graph-landing__music-track-list" data-graph-music-track-list></div>
              </section>
              <div class="graph-landing__audio" data-graph-audio-host aria-hidden="true"></div>
              <div
                class="graph-landing__rail"
                id="graph-landing-rail"
                aria-hidden="true"
                {...{ onwheel: "event.stopPropagation()" }}
              >
                <div class="graph-landing__title-block graph-landing__title-block--rail">
                  <p class="graph-landing__title">{siteTitle}</p>
                  <p class="graph-landing__counts" data-graph-counts>
                    {copy.countsTemplate.replace("{n}", "–").replace("{m}", "–")}
                  </p>
                </div>
                <div class="graph-landing__lenses" role="group" aria-label="Graph lens">
                  <button
                    type="button"
                    class="graph-landing__chip"
                    data-graph-lens="all"
                    aria-pressed="true"
                  >
                    {copy.lensAll}
                  </button>
                  <button
                    type="button"
                    class="graph-landing__chip"
                    data-graph-lens="tag"
                    aria-pressed="false"
                  >
                    {copy.lensTag}
                  </button>
                  <button
                    type="button"
                    class="graph-landing__chip"
                    data-graph-lens="folder"
                    aria-pressed="false"
                  >
                    {copy.lensFolder}
                  </button>
                </div>
                <div class="graph-landing__tags">
                  <p
                    class="graph-landing__section-label graph-landing__section-label--tags"
                    data-graph-facet-label
                  >
                    {copy.tags}
                  </p>
                  <ul class="graph-landing__tag-list" data-graph-tags></ul>
                </div>
                <div class="graph-landing__utils">
                  <div class="graph-landing__tune">
                    <div class="graph-landing__tune-head">
                      <p class="graph-landing__section-label">{copy.tune}</p>
                      <div class="graph-landing__tools">
                        <button
                          type="button"
                          class="graph-landing__tool"
                          data-graph-relayout
                          aria-label={copy.relayout}
                          title={copy.relayout}
                        >
                          <svg
                            width="15"
                            height="15"
                            viewBox="0 0 16 16"
                            aria-hidden="true"
                            focusable="false"
                          >
                            <path
                              fill="none"
                              stroke="currentColor"
                              stroke-width="1.4"
                              stroke-linecap="round"
                              d="M13 8A5 5 0 1 1 11.6 4.4"
                            />
                            <path fill="currentColor" d="M13.2 2.2v3.1h-3.1z" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          class="graph-landing__tool"
                          data-graph-labels
                          data-label-show={copy.labelsShow}
                          data-label-hide={copy.labelsHide}
                          aria-label={copy.labelsHide}
                          title={copy.labelsHide}
                          aria-pressed="true"
                        >
                          <svg
                            width="15"
                            height="15"
                            viewBox="0 0 16 16"
                            aria-hidden="true"
                            focusable="false"
                          >
                            <path
                              fill="none"
                              stroke="currentColor"
                              stroke-width="1.4"
                              stroke-linecap="round"
                              d="M3 12.5 6.6 3.5h2.8L13 12.5M4.6 9.2h6.8"
                            />
                          </svg>
                        </button>
                      </div>
                    </div>
                    <label class="graph-landing__slider">
                      <span>{copy.edgeWidth}</span>
                      <input
                        type="range"
                        min="50"
                        max="180"
                        value="100"
                        data-graph-edge-scale
                        aria-label={copy.edgeWidth}
                      />
                    </label>
                    <label class="graph-landing__slider">
                      <span>{copy.nodeSize}</span>
                      <input
                        type="range"
                        min="50"
                        max="150"
                        value="100"
                        data-graph-node-scale
                        aria-label={copy.nodeSize}
                      />
                    </label>
                    <label class="graph-landing__slider">
                      <span>{copy.spacing}</span>
                      <input
                        type="range"
                        min="50"
                        max="150"
                        value="100"
                        data-graph-spread
                        aria-label={copy.spacing}
                      />
                    </label>
                    <label class="graph-landing__slider">
                      <span>{copy.hubGravity}</span>
                      <input
                        type="range"
                        min="0"
                        max="200"
                        value="150"
                        data-graph-hub-gravity
                        aria-label={copy.hubGravity}
                      />
                    </label>
                    <label class="graph-landing__slider">
                      <span>{copy.zoom}</span>
                      <input
                        type="range"
                        min="60"
                        max="170"
                        value="100"
                        data-graph-zoom
                        aria-label={copy.zoom}
                      />
                    </label>
                  </div>
                  <div class="graph-landing__legend" data-graph-legend>
                    <span class="graph-landing__legend-item">
                      <span
                        class="graph-landing__dot graph-landing__dot--note"
                        aria-hidden="true"
                      ></span>
                      {copy.notes}
                    </span>
                    <span class="graph-landing__legend-item">
                      <span
                        class="graph-landing__dot graph-landing__dot--tag"
                        aria-hidden="true"
                      ></span>
                      {copy.tags}
                    </span>
                    <span class="graph-landing__legend-item">
                      <span
                        class="graph-landing__dot graph-landing__dot--external"
                        aria-hidden="true"
                      ></span>
                      {copy.links}
                    </span>
                  </div>
                </div>
              </div>
              <aside class="graph-landing__preview" data-graph-preview hidden aria-live="polite">
                <p class="graph-landing__preview-chip" data-graph-preview-chip></p>
                <p class="graph-landing__preview-title" data-graph-preview-title></p>
                <p class="graph-landing__preview-excerpt" data-graph-preview-excerpt></p>
                <p class="graph-landing__preview-hint">{copy.previewHint}</p>
              </aside>
              <p class="graph-landing__hint" data-graph-hint hidden>
                {localized((c) => c.hint)}
              </p>
              {options.hero ? (
                <>
                  <div
                    class="graph-landing__zoom"
                    role="group"
                    aria-label={copy.zoomControls}
                    data-graph-zoom-controls
                  >
                    <button
                      type="button"
                      class="graph-landing__zoom-button"
                      data-graph-zoom-step="in"
                    >
                      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                        <path d="M8 3v10M3 8h10" />
                      </svg>
                      <span class="graph-landing__sr-only">{localized((c) => c.zoomIn)}</span>
                    </button>
                    <button
                      type="button"
                      class="graph-landing__zoom-button"
                      data-graph-zoom-step="out"
                    >
                      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                        <path d="M3 8h10" />
                      </svg>
                      <span class="graph-landing__sr-only">{localized((c) => c.zoomOut)}</span>
                    </button>
                    <button
                      type="button"
                      class="graph-landing__zoom-button"
                      data-graph-zoom-step="reset"
                    >
                      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                        <path d="M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3" />
                      </svg>
                      <span class="graph-landing__sr-only">{localized((c) => c.zoomReset)}</span>
                    </button>
                  </div>
                </>
              ) : null}
              <aside
                class="graph-landing__inspect"
                data-graph-inspect
                aria-labelledby="graph-inspect-title"
                hidden
                {...{ onwheel: "event.stopPropagation()" }}
              >
                <div class="graph-landing__inspect-bar">
                  <p class="graph-landing__inspect-chip" data-graph-inspect-chip></p>
                  <button
                    type="button"
                    class="graph-landing__inspect-close"
                    data-graph-inspect-close
                    aria-label={copy.inspectClose}
                  >
                    {copy.inspectClose}
                  </button>
                </div>
                <h2
                  class="graph-landing__inspect-title"
                  id="graph-inspect-title"
                  data-graph-inspect-title
                ></h2>
                <p class="graph-landing__inspect-excerpt" data-graph-inspect-excerpt></p>
                <ul class="graph-landing__inspect-tags" data-graph-inspect-tags></ul>
                <p class="graph-landing__inspect-section" data-graph-inspect-connected-label>
                  {copy.inspectConnected}
                </p>
                <ul class="graph-landing__inspect-links" data-graph-inspect-connected></ul>
                <a class="graph-landing__inspect-open" data-graph-inspect-open hidden>
                  {copy.inspectOpen}
                </a>
              </aside>
            </div>
          </section>
          <ProfileSections
            blocks={profile}
            siteTitle={siteTitle}
            homeHref={homeHref}
            blogHref={writingHref}
            navLabel={copy.profileNav}
            languageLabel={copy.languageToggle}
            scrollLabel={copy.profileScroll}
          />
          {profile.length > 1 || heroBlocks.length > 1 ? (
            <script
              data-hero-fallback={options.hero?.fallbackLanguage}
              dangerouslySetInnerHTML={{ __html: heroLanguageScript }}
            />
          ) : null}
        </div>
      )
    }

    GraphLanding.css = styles
    GraphLanding.afterDOMLoaded = graphLandingScript

    return GraphLanding
  }

  return GraphLandingConstructor
}) satisfies (pageOptions?: GraphLandingPageOptions) => QuartzComponentConstructor
