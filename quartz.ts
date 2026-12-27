import * as Component from "./quartz/components"
import { loadQuartzConfig, loadQuartzLayout } from "./quartz/plugins/loader/config-loader"
import { PageTypeDispatcher } from "./quartz/plugins/pageTypes"

import type { BuildCtx } from "./quartz/util/ctx"

const config = await loadQuartzConfig()

// Satori embeds the selected fonts, without the browser's Korean system fallback.
// Scope the change to the card renderer; the website keeps its own typography.
function socialCardContext(ctx: BuildCtx): BuildCtx {
  const { cfg } = ctx
  const { configuration } = cfg
  const { theme } = configuration
  const typography = { ...theme.typography, header: "Noto Sans KR", body: "Noto Sans KR" }
  return {
    ...ctx,
    cfg: { ...cfg, configuration: { ...configuration, theme: { ...theme, typography } } },
  }
}

const cards = config.plugins.emitters.find((plugin) => plugin.name === "CustomOgImages")
if (cards) {
  const { emit, partialEmit } = cards
  cards.emit = (ctx, ...args) => emit(socialCardContext(ctx), ...args)
  if (partialEmit)
    cards.partialEmit = (ctx, ...args) => partialEmit(socialCardContext(ctx), ...args)
}

const footerLinks = {
  GitHub: "https://github.com/GoBeromsu",
  YouTube: "https://www.youtube.com/@beomsuKoh",
  LinkedIn: "https://www.linkedin.com/in/beomsu-koh/",
  X: "https://x.com/beomsu_koh",
  Medium: "https://medium.com/@beromkoh",
  Tistory: "https://berom.tistory.com/",
  Email: "mailto:gobeumsu@gmail.com",
}

interface FileLike {
  slug?: string
  frontmatter?: Record<string, unknown>
}

// The article listing lives at /writing; the root is the graph landing.
const isWritingPage = (file: FileLike) => file.slug === "writing"

// Utility pages must not appear in article listings.
const isUtilityPage = (file: FileLike) =>
  file.slug === "index" ||
  file.slug === "graph" ||
  file.slug === "writing" ||
  file.slug === "about" ||
  (file.slug ?? "").startsWith("inbox/")

const sharedHeader = [
  Component.Flex({
    components: [
      { Component: Component.External("PageTitle") },
      { Component: Component.Spacer() },
      {
        Component: Component.External("BlogLinksHeader", {
          links: {
            Writing: "/writing",
            About: "/about",
          },
        }),
      },
      { Component: Component.External("Search") },
      { Component: Component.External("Darkmode") },
    ],
    gap: "1.5rem",
    wrap: "wrap",
  }),
]

const sharedAfterBody = [
  Component.External("BlogStyles"),
  Component.ConditionalRender({
    component: Component.External("BlogLatest", {
      title: "Latest",
      limit: 3,
      filter: (file: FileLike) => !isUtilityPage(file),
    }),
    condition: (props) => isWritingPage(props.fileData),
  }),
  Component.ConditionalRender({
    component: Component.External("BlogAllTags", { title: "Topics" }),
    condition: (props) => isWritingPage(props.fileData),
  }),
  Component.ConditionalRender({
    component: Component.External("BlogArticleList", {
      title: "Writing",
      limit: 0,
      filter: (file: FileLike) => !isUtilityPage(file),
    }),
    condition: (props) => isWritingPage(props.fileData),
  }),
  Component.ConditionalRender({
    component: Component.External("TagList"),
    condition: (props) => !isWritingPage(props.fileData),
  }),
  Component.External("Comments", {
    provider: "giscus",
    options: {
      repo: "GoBeromsu/Quartaz",
      repoId: "R_kgDOMzvCAQ",
      category: "Announcements",
      categoryId: "DIC_kwDOMzvCAc4Civ7w",
      reactionsEnabled: false,
    },
  }),
]

const sharedFooter = [Component.External("BlogFooter", { links: footerLinks })]

const layout = await loadQuartzLayout({
  defaults: {
    header: sharedHeader,
    afterBody: sharedAfterBody,
    footer: sharedFooter,
  },
  byPageType: {
    content: {
      frame: "full-width",
      header: sharedHeader,
      afterBody: sharedAfterBody,
      left: [],
      beforeBody: [
        Component.ConditionalRender({
          component: Component.External("Breadcrumbs"),
          condition: (props) => !isWritingPage(props.fileData),
        }),
        Component.ConditionalRender({
          component: Component.External("ArticleTitle"),
          condition: (props) =>
            props.fileData.frontmatter?.hidetitle !== true &&
            props.fileData.frontmatter?.hidetitle !== "true",
        }),
        Component.ConditionalRender({
          component: Component.External("ContentMeta"),
          condition: (props) => !isWritingPage(props.fileData),
        }),
      ],
    },
    folder: {
      frame: "full-width",
      header: sharedHeader,
      afterBody: sharedAfterBody,
      left: [],
      right: [],
      beforeBody: [
        // /writing keeps the old home listing chrome.
        Component.ConditionalRender({
          component: Component.External("Breadcrumbs"),
          condition: (props) => !isWritingPage(props.fileData),
        }),
        Component.ConditionalRender({
          component: Component.External("ArticleTitle"),
          condition: (props) =>
            props.fileData.frontmatter?.hidetitle !== true &&
            props.fileData.frontmatter?.hidetitle !== "true",
        }),
        Component.ConditionalRender({
          component: Component.External("ContentMeta"),
          condition: (props) => !isWritingPage(props.fileData),
        }),
      ],
    },
    tag: {
      frame: "full-width",
      header: sharedHeader,
      afterBody: sharedAfterBody,
      left: [],
      right: [],
      beforeBody: [
        Component.External("Breadcrumbs"),
        Component.External("ArticleTitle"),
        Component.External("ContentMeta"),
      ],
    },
    "404": {
      // MinimalFrame renders only body + footer; the footer slot carries the
      // redirect that maps retired /ko and /en URLs onto the flat site.
      footer: [Component.External("LocaleRedirect", { prefixes: ["ko", "en"] })],
    },
    graph: {
      // MinimalFrame does not render header/afterBody. The landing and
      // /graph carry their own chrome (Writing/About, theme) so the canvas
      // can stay exactly 100dvh.
      frame: "minimal",
      header: [],
      afterBody: [],
      left: [],
      right: [],
      beforeBody: [],
    },
  },
})

config.plugins.emitters = config.plugins.emitters.filter(
  (emitter) => emitter.name !== "PageTypeDispatcher",
)
config.plugins.emitters.push(
  PageTypeDispatcher({
    defaults: layout.defaults,
    byPageType: layout.byPageType,
  }),
)

export default config
export { layout }
