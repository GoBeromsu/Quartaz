import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { fillPlaceholders, placeholders, summarize } from "./stats"

const listings = [
  { id: "b", name: "Bee", repo: "Me/b" },
  { id: "a", name: "Ay", repo: "me/a" },
  { id: "z", repo: "other/z" },
]

describe("summarize", () => {
  it("keeps the owner's plugins in id order and totals them", () => {
    const s = summarize(listings, { a: { downloads: 10 }, b: { downloads: 1200 } }, "me", { asOf: "2026-12-08T00:00:00Z", commit: "abc" })
    assert.equal(s.count, 2)
    assert.equal(s.downloads, 1210)
    assert.deepEqual(s.plugins.map((p) => p.id), ["a", "b"])
    assert.equal(s.commit, "abc")
  })
  it("leaves the total out when any plugin has no figure", () => {
    const s = summarize(listings, { a: { downloads: 10 } }, "me", { asOf: "2026-12-08T00:00:00Z" })
    assert.equal(s.downloads, undefined)
    assert.equal(s.count, 2)
  })
})

describe("placeholders", () => {
  it("formats and fills, leaving unknown keys", () => {
    const s = summarize(listings, { a: { downloads: 10 }, b: { downloads: 1200 } }, "me", { asOf: "2026-12-08T09:00:00Z" })
    const v = placeholders(s)
    assert.equal(fillPlaceholders("{{obsidian.count}} · {{ obsidian.downloads }} · {{obsidian.downloads:b}} · {{obsidian.nope}}", v), "2 · 1,210 · 1,200 · {{obsidian.nope}}")
    assert.equal(v.asOf, "2026-12-08")
  })
  it("returns nothing for missing stats", () => {
    assert.deepEqual(placeholders(undefined), {})
  })
})
