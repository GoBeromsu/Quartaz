# home-page

A one-column, academic-style home page for Quartz: who you are, a few selected
items, and recent writing, readable at a glance without a split layout.

It is self-contained. It owns its matcher, layout key, styles and build-time
data, and imports no other plugin. If another page type (for example
graph-landing) also matches the same slug, this one wins by `priority: 30`;
remove `home-page` from the config and the other page type takes the slug
back with no code change.

## Sky

The introduction sits on a slowly drifting sky built from the site's own
notes (`allFiles`, so no other plugin and no extra request): each star is a
note, lines join linked notes (and notes sharing a tag) when they drift near
each other, hovering shows a title and a click opens it. It pauses off-screen
and paints one still frame under `prefers-reduced-motion`. `sky: false` turns
it off; `sky.maxNodes` / `sky.maxEdges` cap the size.

## Live numbers

Set `obsidianOwner` and the plugin fetches the Obsidian community plugin list
and download stats once per build (Quartz awaits the async factory). Use
`{obsidianPlugins}` and `{obsidianDownloads}` anywhere in the copy. Wrap a
phrase in `[[...]]` and it disappears when the number could not be fetched,
instead of showing a stale or empty value.

## Recent writing

The newest notes are listed automatically, newest first. `posts.excludeTags` and `posts.skipSlugs`
keep project pages or coding-test notes out; `unlisted`, `draft` and
`publish: false` notes are always skipped.

## Theme

`themeToggle: true` adds a dark-mode button that follows Quartz's convention
(`saved-theme` on `<html>`, `localStorage.theme`). Restoring the saved theme
on load is left to the site's dark-mode plugin.

## Options

See `HomePageOptions` in `src/index.tsx`. Add a `home` entry under
`layout.byPageType` (template `minimal`, empty positions).

## Development

```bash
npm run build   # esbuild -> dist/index.js (commit dist; Quartz loads it)
npm test        # pure helpers
```
