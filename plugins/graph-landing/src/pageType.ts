import type {
  PageMatcher,
  QuartzPageTypePlugin,
  QuartzPageTypePluginInstance,
} from "@quartz-community/types"
import GraphLanding from "./components/GraphLanding"

type EngineAwarePageTypeInstance = QuartzPageTypePluginInstance & {
  skipContentIndexFetch?: boolean
}

export interface GraphLandingPageOptions {
  /** Selects the generic content index or a lighter graph-only projection. */
  indexSource?: "contentIndex" | "graphIndex"
  /**
   * Caps the O(k^2) tag co-occurrence edge generation in the client graph
   * builder. Default: undefined (unlimited, current behavior — every pair of
   * tags on a note gets a faint co-occurrence edge). Set to `false` to skip
   * tag co-occurrence edges entirely. Set to an object to cap generation:
   * `maxTagsPerNote` skips co-occurrence pairs for notes with more tags than
   * the threshold; `maxEdges` stops adding co-occurrence edges once that many
   * have been added (deterministic order, same as today's note iteration).
   */
  tagCooccurrence?: { maxTagsPerNote?: number; maxEdges?: number } | false
  /**
   * Caps how many nodes the graph renders initially, keeping only the top-N
   * nodes by degree (computed over the full parsed index, deterministic
   * tie-break by slug). Default: undefined (render every node, current
   * behavior). The full index stays available client-side so that clicking a
   * node lazily expands its neighbors (see `expandHops`) into the live
   * simulation instead of doing a full re-layout.
   */
  maxRenderedNodes?: number
  /**
   * Number of hops to pull in from the full index when a rendered node is
   * clicked and `maxRenderedNodes` is set. Default: 1. Has no effect unless
   * `maxRenderedNodes` is also set.
   */
  expandHops?: number
  /**
   * Which client renderer to use. Default: undefined ("auto") — current
   * 3D loads when WebGL is available, otherwise 2D canvas loads instead.
   * Reduced motion disables decorative animation in either renderer.
   * Set to "3d" to require WebGL and show a notice when it is unavailable.
   */
  renderMode?: "auto" | "3d"
  /**
   * Tunes the force-simulation warmup/settle behavior. Default: undefined —
   * current behavior unchanged (3D: warmupTicks 50 / cooldownTicks 200; 2D:
   * warmupTicks 60 / cooldownTicks 180; charge force theta uses d3-force's
   * built-in default).
   */
  layout?: {
    /**
     * When true, forces cooldownTicks to 0 after the warmup pass runs so
     * the simulation freezes immediately instead of continuing to settle —
     * the maintainer-recommended pattern for a one-shot layout. Overrides
     * any `cooldownTicks` value set alongside it. Explicit expansion and
     * force adjustments receive 90 settling ticks, then stop. Default: false.
     */
    freezeAfterWarmup?: boolean
    /** Overrides the renderer's default warmupTicks (3D: 50, 2D: 60). */
    warmupTicks?: number
    /**
     * Overrides the renderer's default cooldownTicks (3D: 200, 2D: 180).
     * Ignored when `freezeAfterWarmup` is true.
     */
    cooldownTicks?: number
    /**
     * Sets the d3-force charge force's Barnes-Hut approximation `theta`.
     * Higher values trade layout accuracy for speed. Default: d3-force's
     * built-in default (0.9).
     */
    chargeTheta?: number
    /**
     * When true, clicking a node to lazily expand its neighbors (see
     * `expandHops`) skips the full synchronous warmup re-tick that
     * three-forcegraph otherwise runs over the *entire* current graph on
     * every `graphData()` call — on large graphs (1000+ nodes) that
     * unconditional re-warmup is a multi-second main-thread stall even
     * though only a handful of new nodes were added. Newly expanded nodes
     * are seeded near the node that was clicked (instead of d3-force's
     * unrelated default spiral placement) so they still appear in a
     * sensible spot. Has no effect on `setLens`/tag/folder focus changes,
     * which genuinely restructure the visible graph and still get a full
     * warmup. Default: false — current behavior unchanged (every expand
     * re-warms the whole graph).
     */
    incrementalWarmup?: boolean
  }
  /**
   * Camera-distance level-of-detail for the 3D renderer. Default: undefined
   * (labels and links remain visible regardless of camera distance, with no
   * distance-driven label hiding or link culling). Has no effect when the
   * 2D renderer is active.
   */
  lod?: {
    /**
     * Camera distance (world units) beyond which a node's label sprite is
     * hidden, except the focused title and overview landmarks.
     * Relevance and distance are combined.
     * Default: undefined (labels never hide based on distance;
     * current behavior unchanged).
     */
    labelDistance?: number
    /**
     * Camera distance (world units) beyond which a link's cylinder mesh is
     * hidden (`mesh.visible = false`), except links touching the currently
     * focused (hovered/selected) node, which always stay visible regardless
     * of distance. Default: undefined (no link is ever hidden by distance;
     * current behavior unchanged).
     */
    cullDistance?: number
    /**
     * When true, sets the 3D scene's `THREE.Fog` to match the active theme
     * background color, giving distant geometry a depth cue instead of a
     * hard edge. Purely visual — it does not cull or skip rendering
     * anything itself (pairs naturally with `cullDistance`, which does).
     * Default: undefined/false (no fog; current behavior unchanged). Has no
     * effect when the 2D renderer is active.
     */
    fog?: boolean
    /**
     * Overrides the radial segment count used for each link's cylinder
     * geometry. Default: undefined (5, current behavior unchanged). Lower
     * values trade visual smoothness for fewer triangles per link.
     */
    linkResolution?: number
    /**
     * When true, links with the same computed color and opacity share one
     * MeshBasicMaterial (keyed by color+opacity) and links with the same
     * radius and resolution share one CylinderGeometry (keyed by
     * radius+resolution), instead of every link cylinder allocating its own
     * geometry/material. Default: undefined/false (every link gets its own
     * geometry/material instance; current behavior unchanged). Has no
     * effect when the 2D renderer is active. When combined with
     * `interaction.incrementalRepaint`, a focus change swaps a link's
     * material to whichever cached shared material matches its new
     * color/opacity instead of mutating the link's current material in
     * place (in-place mutation would repaint every other link sharing that
     * material instance).
     */
    shareLinkResources?: boolean
  }
  /**
   * Interaction-driven repaint tuning for the 3D renderer. Default: undefined
   * (current behavior unchanged — every hover/click triggers a full accessor
   * repaint of every node/link/label). Has no effect when the 2D renderer is
   * active.
   */
  interaction?: {
    /**
     * When true, switching between focused nodes mutates their neighborhoods
     * in place. Entering/leaving focus updates all retained materials to
     * dim/restore unrelated nodes, including isolates,
     * instead of re-running the full node/link/label repaint on every
     * hover/click. Visually identical to the full-repaint path; avoids the
     * three-forcegraph/kapsule accessor system's destructive mesh recreation
     * that a plain click/hover otherwise triggers. Default: undefined/false
     * (current behavior unchanged). Full repaints (lens/tag/folder/theme/
     * tune/expand/view changes) are unaffected either way.
     */
    incrementalRepaint?: boolean
  }
  /**
   * Extra slugs to render as the graph landing, e.g. `["index"]` to make the
   * site root the landing without touching its frontmatter. `graph.md`
   * and `graphLanding: true` keep working alongside.
   */
  landingSlugs?: string[]
  /**
   * Locally configured YouTube music for the graph turntable.
   */
  music?: {
    /**
     * Curated tracks to cycle through. Each entry needs a title and a YouTube
     * video ID or youtube.com/youtu.be URL; artist is optional display
     * metadata.
     */
    tracks?: Array<{ title: string; artist?: string; url: string }>
    /**
     * Synthesised turntable sounds (stylus drop and lift, a faint
     * surface-noise bed while playing). Generated with WebAudio after a user
     * gesture, nothing is downloaded. Default `true`.
     */
    vinylFx?: boolean
  }
  /**
   * Locale id that selects the built-in overlay copy ("ko" or anything else
   * for English). Resolution order: a multilingual plugin's frontmatter
   * locale, a configured locale slug prefix, this option, the language part
   * of Quartz `configuration.locale`, then `"en"`. No multilingual plugin is
   * required.
   */
  defaultLocale?: string
  /**
   * Optional manifesto copy rendered bottom-left over the canvas, in the
   * style of a landing hero. Every field is optional; omit `hero` for the
   * bare constellation. `title` may contain "\n" for a manual line break and
   * `titleEmphasis` wraps that substring of the title in `<em>`.
   */
  /**
   * Old in-page anchors that moved to another page, e.g. after dropping
   * `profile`: `{ href: "/about", map: { now: "about-me" } }` sends `/#now`
   * to `/about#about-me` and any other unknown `/#id` to `/about#id`.
   * Only hashes with no matching element on the landing page are redirected.
   */
  hashRedirect?: { href: string; map?: Record<string, string> }
  /**
   * JSON file (path from the Quartz working directory) of build-time numbers.
   * Hero `facts` values and labels may reference its keys as `{key}`, e.g. a
   * download total refreshed by a script before `quartz build`.
   */
  heroStats?: string
  hero?: GraphLandingHeroCopy & {
    /**
     * Alternative copy keyed by primary language subtag (`en`, `ja`, ...).
     * The visitor's `navigator.languages` picks one before first paint; the
     * top-level copy is the default when nothing matches. Fields left out of a
     * translation fall back to the default copy.
     */
    translations?: Record<string, GraphLandingHeroCopy>
    /**
     * Language to show when none of the visitor's languages match, e.g. `en`
     * so a Korean site greets everyone else in English. Must be the site
     * language or a key of `translations`; omit to keep the default copy.
     */
    fallbackLanguage?: string
  }
  /**
   * Optional profile sections that scroll over the pinned constellation,
   * below the hero. With `profile` set the landing stops being a locked
   * single viewport: the page scrolls, plain wheel and vertical swipes move
   * the page (pinch or Ctrl/Cmd + wheel still zooms the graph) and a compact
   * top bar replaces the hero chrome once the visitor scrolls.
   */
  profile?: GraphLandingProfileCopy & {
    /**
     * Alternative sections keyed by primary language subtag. Shown together
     * with the matching `hero` translation; a language without an entry here
     * keeps the default sections.
     */
    translations?: Record<string, GraphLandingProfileCopy>
  }
}

export interface GraphLandingProfileCopy {
  sections?: GraphLandingProfileSection[]
  footer?: {
    note?: string
    links?: Array<{ label: string; href: string }>
  }
}

export interface GraphLandingProfileImage {
  src: string
  /** Describes the photo for screen readers. */
  alt: string
  /** Shown under the photo. */
  caption?: string
  /** Intrinsic pixel size; reserves the space before the photo loads. */
  width?: number
  height?: number
}

/**
 * One numbered panel. Every block is optional and blocks render in a fixed
 * order: `stats`, `timeline`, `groups`, `facts`, `quote`, `quotes`. `image` sits beside
 * the title and lede.
 */
export interface GraphLandingProfileSection {
  /** Anchor id; also listed in the top bar when `nav` is set. */
  id?: string
  /** Short label for the top bar. Omit to keep the section out of it. */
  nav?: string
  kicker?: string
  title?: string
  lede?: string
  /** Portrait shown beside the title and lede. */
  image?: GraphLandingProfileImage
  stats?: Array<{ value: string; label: string; note?: string }>
  timeline?: Array<{
    period: string
    title: string
    org?: string
    body?: string
    href?: string
    /** Photo shown under the entry. `src` is a site path or absolute URL. */
    image?: GraphLandingProfileImage
  }>
  groups?: Array<{
    label?: string
    cards: Array<{
      title: string
      href?: string
      body?: string
      /** Mono footer line, e.g. "↓ 8,398 · 2024.09–". */
      meta?: string
    }>
  }>
  facts?: Array<{ term: string; detail: string; href?: string }>
  quote?: { text: string; cite?: string }
  /** Several quotes, set side by side after `quote`. */
  quotes?: Array<{ text: string; cite?: string }>
}

export interface GraphLandingHeroCopy {
  eyebrow?: string
  title?: string
  titleEmphasis?: string
  lede?: string
  /** Short proof points under the lede, e.g. `{ value: "7", label: "Obsidian plugins" }`. */
  facts?: Array<{ value: string; label: string }>
  /** A small hand-picked reading list under the facts. */
  featured?: {
    label?: string
    /** Hand-written entries; used when `frontmatterKey` finds nothing. */
    items?: Array<{ title: string; href: string; meta?: string }>
    /**
     * Pick notes whose frontmatter has this key set (e.g. `featured: true`, or
     * `featured: 1` to pin an order), newest first. Optional `featuredMeta`
     * in the note becomes the small label.
     */
    frontmatterKey?: string
    /** How many notes `frontmatterKey` may pick. Default 3. */
    limit?: number
  }
  actions?: Array<{ label: string; href: string; accent?: boolean }>
}

const graphPageMatcher =
  (landingSlugs: ReadonlyArray<string>): PageMatcher =>
  ({ fileData }) => {
    const frontmatter = fileData.frontmatter as Record<string, unknown> | undefined
    if (frontmatter?.graphLanding === true) {
      return true
    }
    const slug = typeof fileData.slug === "string" ? fileData.slug : ""
    if (landingSlugs.includes(slug)) {
      return true
    }
    // A multilingual plugin may tag locale roots as home/graph; without one,
    // any `graph.md` (root or nested) becomes the landing page.
    const translationKey = frontmatter?.translationKey
    if (translationKey === "graph" || translationKey === "home") {
      return true
    }
    return slug === "graph" || slug.endsWith("/graph")
  }

const GraphLandingPage: QuartzPageTypePlugin<GraphLandingPageOptions> = (userOpts) => {
  const options = userOpts ?? {}
  const instance: EngineAwarePageTypeInstance = {
    name: "GraphLanding",
    priority: 20,
    match: graphPageMatcher(options.landingSlugs ?? []),
    layout: "graph",
    frame: "minimal",
    body: GraphLanding(options),
    skipContentIndexFetch: options.indexSource === "graphIndex",
  }
  return instance
}

export default GraphLandingPage
