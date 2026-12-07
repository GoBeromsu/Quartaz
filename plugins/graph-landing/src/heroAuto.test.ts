import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { fillStats, pickFeatured } from "./heroAuto"

describe("fillStats", () => {
  it("fills known keys and formats numbers", () => {
    assert.equal(fillStats("{n} · {d}", { n: 19509, d: "2026.12" }), "19,509 · 2026.12")
  })
  it("leaves unknown keys and plain text alone", () => {
    assert.equal(fillStats("{missing} ok", {}), "{missing} ok")
    assert.equal(fillStats("no braces", { a: 1 }), "no braces")
  })
})

describe("pickFeatured", () => {
  const files = [
    { slug: "old", frontmatter: { title: "Old", featured: true, date_created: "2025-01-01" } },
    { slug: "new", frontmatter: { title: "New", featured: true, date_created: "2026-05-01", featuredMeta: "Essay" } },
    { slug: "pinned", frontmatter: { title: "Pinned", featured: 1, date_created: "2024-01-01" } },
    { slug: "off", frontmatter: { title: "Off", featured: false } },
    { slug: "none", frontmatter: { title: "None" } },
  ]
  it("puts numbered picks first, then newest", () => {
    assert.deepEqual(
      pickFeatured(files, "featured", 3).map((item) => item.href),
      ["/pinned", "/new", "/old"],
    )
  })
  it("respects the limit and carries meta", () => {
    const [first, second] = pickFeatured(files, "featured", 2)
    assert.equal(first?.title, "Pinned")
    assert.equal(second?.meta, "Essay")
    assert.equal(pickFeatured(files, "featured", 0).length, 0)
  })
  it("returns nothing when no note opts in and does not reorder input", () => {
    const copy = files.slice()
    assert.deepEqual(pickFeatured([{ slug: "x", frontmatter: {} }], "featured", 3), [])
    pickFeatured(files, "featured", 3)
    assert.deepEqual(files, copy)
  })
})
