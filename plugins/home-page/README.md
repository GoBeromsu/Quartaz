# home-page

A one-column, academic-style home page for Quartz: who you are, a few selected
items, and recent writing, readable at a glance without a split layout.

It is self-contained. It owns its matcher, layout key, styles and build-time
data, and imports no other plugin. If another page type (for example
graph-landing) also matches the same slug, this one wins by `priority: 30`;
remove `home-page` from the config and the other page type takes the slug
back with no code change.

## Live numbers

Set `obsidianOwner` and the plugin fetches the Obsidian community plugin list
and download stats once per build (Quartz awaits the async factory). Use
`{obsidianPlugins}` and `{obsidianDownloads}` anywhere in the copy. Wrap a
phrase in `[[...]]` and it disappears when the number could not be fetched,
instead of showing a stale or empty value.

## Recent writing

The newest notes are listed automatically. Notes with `featured: 1` (or
`true`) in frontmatter come first. `posts.excludeTags` and `posts.skipSlugs`
keep project pages or coding-test notes out; `unlisted`, `draft` and
`publish: false` notes are always skipped.

## Options

See `HomePageOptions` in `src/index.tsx`. Add a `home` entry under
`layout.byPageType` (template `minimal`, empty positions).

## Development

```bash
npm run build   # esbuild -> dist/index.js (commit dist; Quartz loads it)
npm test        # pure helpers
```
