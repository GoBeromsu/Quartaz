import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { isListing, languageOf, pageUrl, structuredData } from "./index"

describe("site-seo", () => {
  it("treats tag and folder pages as listings, but not the home page", () => {
    assert.equal(isListing("index"), false)
    assert.equal(isListing("about"), false)
    assert.equal(isListing("tags/index"), true)
    assert.equal(isListing("tags/ai"), true)
    assert.equal(isListing("articles/index"), true)
  })

  it("builds canonical URLs without /index", () => {
    assert.equal(pageUrl("a.com", "index"), "https://a.com/")
    assert.equal(pageUrl("a.com", "articles/index"), "https://a.com/articles/")
    assert.equal(pageUrl("a.com", "about"), "https://a.com/about")
  })

  it("detects the page language and falls back to the site default", () => {
    assert.equal(languageOf({ text: "" }), "ko")
    assert.equal(languageOf({ text: "English words ".repeat(20) }), "en")
    assert.equal(languageOf({ text: "한국어 문장 with English ".repeat(20) }), "ko")
    assert.equal(languageOf({ frontmatter: { lang: "en" }, text: "한국어".repeat(40) }), "en")
  })

  it("marks the home page as a profile and notes as articles", () => {
    const type = (slug: string) =>
      (structuredData({ slug }, "a.com", "A", { name: "A" })["@graph"].at(-1) as any)["@type"]
    assert.equal(type("index"), "ProfilePage")
    assert.equal(type("some-note"), "BlogPosting")
  })
})
