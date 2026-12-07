# obsidian-stats

Quartz transformer that takes one snapshot per build of an author's Obsidian
community plugins from the official
[obsidian-releases](https://github.com/obsidianmd/obsidian-releases) files.
Both files are read at the same commit (the branch head at build time), so
every page in a build shows the same numbers and the commit is recorded.
Quartz workers share one snapshot through
`node_modules/.cache/obsidian-stats/` (reused for 10 minutes).

```yaml
- source: ./plugins/obsidian-stats
  enabled: true
  options:
    owner: GoBeromsu
```

In any note: `{{obsidian.count}}`, `{{obsidian.downloads}}`,
`{{obsidian.downloads:<plugin-id>}}`, `{{obsidian.asOf}}` (date of the
commit). Unknown keys are left as written. The snapshot is also placed on
every page's data as `obsidianStats` for page types that want it.

If any listed plugin has no download figure, the total is left out rather
than under-reported. If the network is unavailable the build continues and
placeholders stay visible. It imports and requires no other plugin.

```bash
npm run build   # esbuild -> dist/index.js (commit dist; Quartz loads it)
npm test
```
