import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { fill, ownerDownloads, recentPosts } from "./pure"

describe("ownerDownloads", () => {
  it("counts only the owner's repos, case-insensitively", () => {
    const plugins = [
      { id: "a", repo: "GoBeromsu/a" },
      { id: "b", repo: "goberomsu/b" },
      { id: "c", repo: "someone/c" },
      { id: "d" },
    ]
    const stats = { a: { downloads: 10 }, b: { downloads: 5 }, c: { downloads: 99 } }
    assert.deepEqual(ownerDownloads(plugins, stats, "GoBeromsu"), { count: 2, downloads: 15 })
  })
  it("treats missing stats as zero", () => {
    assert.deepEqual(ownerDownloads([{ id: "x", repo: "me/x" }], {}, "me"), { count: 1, downloads: 0 })
  })
})

describe("fill", () => {
  it("formats numbers and keeps unknown keys", () => {
    assert.equal(fill("{n} and {x}", { n: 19509 }), "19,509 and {x}")
  })
  it("drops a [[group]] whose value is missing", () => {
    assert.equal(fill("7 plugins[[ · {d} downloads]]", {}), "7 plugins")
    assert.equal(fill("7 plugins[[ · {d} downloads]]", { d: 1200 }), "7 plugins · 1,200 downloads")
  })
})

describe("recentPosts", () => {
  const notes = [
    { slug: "index", frontmatter: { title: "Home" } },
    { slug: "a", frontmatter: { title: "A", date_created: "2026-01-01" } },
    { slug: "b", frontmatter: { title: "B", date_created: "2026-03-01" } },
    { slug: "c", frontmatter: { title: "C", date_created: "2024-01-01" } },
    { slug: "d", frontmatter: { title: "D", tags: ["Baekjoon"], date_created: "2026-05-01" } },
    { slug: "e", frontmatter: { title: "E", unlisted: true, date_created: "2026-06-01" } },
    { slug: "tags/x", frontmatter: { title: "x" } },
  ]
  it("lists newest first, skipping excluded notes", () => {
    const out = recentPosts(notes, { limit: 5, skipSlugs: ["index"], excludeTags: ["baekjoon"] })
    assert.deepEqual(out.map((p) => p.href), ["/b", "/a", "/c"])
  })
  it("respects the limit and does not mutate input", () => {
    const before = JSON.stringify(notes)
    assert.equal(recentPosts(notes, { limit: 1 }).length, 1)
    assert.equal(JSON.stringify(notes), before)
  })
})

import { buildConstellation } from "./pure"

describe("buildConstellation", () => {
  const notes = [
    { slug: "b", links: ["a"], frontmatter: { title: "B", tags: ["x"] } },
    { slug: "a", frontmatter: { title: "A", tags: ["x"] } },
    { slug: "c", frontmatter: { title: "C", tags: ["x", "y"] } },
    { slug: "tags/x", frontmatter: {} },
    { slug: "d", frontmatter: { title: "D", unlisted: true } },
    { slug: "404", frontmatter: { title: "Not Found" } },
    { slug: "InBox/idea", frontmatter: { title: "Idea" } },
    { slug: "notes/index", frontmatter: { title: "Folder" } },
    { slug: "e", frontmatter: { title: "E", publish: false } },
  ]
  it("sorts nodes, drops system, folder, inbox, tag, unlisted and unpublished pages", () => {
    const g = buildConstellation(notes, { maxNodes: 10, maxEdges: 10 })
    assert.deepEqual(g.nodes.map((n) => n[0]), ["a", "b", "c"])
  })
  it("adds links first, chains tags, never duplicates", () => {
    const g = buildConstellation(notes, { maxNodes: 10, maxEdges: 10 })
    assert.deepEqual(g.edges, [1, 0, 1, 2])
  })
  it("caps nodes and edges", () => {
    const g = buildConstellation(notes, { maxNodes: 2, maxEdges: 1 })
    assert.equal(g.nodes.length, 2)
    assert.equal(g.edges.length, 2)
  })
})
