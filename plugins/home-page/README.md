# home-page

An academic-style home page for Quartz: your introduction sits over a drifting
sky of notes, with selected work and recent writing below.

It is self-contained. It owns its matcher, layout key and styles, and imports
no other plugin. If another page type (for example
graph-landing) also matches the same slug, this one wins by `priority: 30`;
remove `home-page` from the config and the other page type takes the slug
back with no code change.

## Install

Add this entry under `plugins` in `quartz.config.yaml`, then run
`npx quartz plugin install --from-config`.

```yaml
- source:
    name: home-page
    repo: https://github.com/GoBeromsu/Quartaz.git
    subdir: plugins/home-page
    ref: home-page-v0.1.0
  enabled: true
  options:
    copy:
      en:
        name: Your Name
        role: Researcher and educator
        bio: ["I study how people build and share knowledge."]
```

## Sky

The introduction sits on a slowly drifting sky built from the site's own
notes (`allFiles`, so no other plugin and no extra request): each star is a
note, lines join linked notes (and notes sharing a tag) when they drift near
each other, hovering shows a title and a click opens it. It pauses off-screen
and paints one still frame under `prefers-reduced-motion`. `sky: false` turns
it off; `sky.maxNodes` / `sky.maxEdges` cap the size.

## Live numbers

The home page fetches nothing. If a transformer puts an `obsidianStats`
object (`{ count, downloads }`) on the page's data, `{obsidianPlugins}` and
`{obsidianDownloads}` in the copy are filled from it; the `obsidian-stats`
plugin in this repository does that, but nothing here imports it. Wrap a
phrase in `[[...]]` and it disappears when the value is absent.

## Recent writing

The newest notes are listed automatically, newest first. `posts.excludeTags` and `posts.skipSlugs`
keep project pages or coding-test notes out; `unlisted`, `draft` and
`publish: false` notes are always skipped.

## Theme

`themeToggle: true` adds a dark-mode button that follows Quartz's convention
(`saved-theme` on `<html>`, `localStorage.theme`). Restoring the saved theme
on load is left to the site's dark-mode plugin.

## Options

`options.copy` needs at least one language with a `name`. See `HomePageOptions`
in `src/index.tsx` for the full options. Add a `home` entry under
`layout.byPageType` (template `minimal`, empty positions).

## Development

```bash
npm run build   # esbuild -> dist/index.js (commit dist; Quartz loads it)
npm test        # pure helpers
```
