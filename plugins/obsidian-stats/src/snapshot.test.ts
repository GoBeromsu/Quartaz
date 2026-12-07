import { test } from "node:test"
import assert from "node:assert/strict"
import { Worker } from "node:worker_threads"
import obsidianStats from "./index"

const sha = "a".repeat(40)

test("pins both files and passes exactly the same snapshot to a Quartz worker", async (t) => {
  const calls: string[] = []
  t.mock.method(globalThis, "fetch", async (url: string) => {
    calls.push(url)
    if (url.includes("api.github.com")) {
      return Response.json({ sha, commit: { committer: { date: "2026-12-07T14:23:04Z" } } })
    }
    assert.ok(url.includes(`/${sha}/`))
    return Response.json(url.endsWith("community-plugins.json")
      ? [{ id: "a", repo: "example/a" }]
      : { a: { downloads: 1200 } })
  })
  const [plugin, again] = await Promise.all([obsidianStats({ owner: "Example" }), obsidianStats({ owner: "example" })])
  const text = "{{obsidian.count}} {{obsidian.downloads}} {{obsidian.asOf}}"
  const expected = "1 1,200 2026-12-07"
  assert.equal(plugin.textTransform(null, text), expected)
  assert.equal(again.textTransform(null, text), expected)
  assert.equal(calls.length, 3) // resolve commit and fetch both files
  const dist = new URL("../dist/index.js", import.meta.url).href
  const worker = new Worker(`
    const {parentPort} = require('node:worker_threads');
    globalThis.fetch = () => { throw Error('unexpected worker fetch') };
    import(${JSON.stringify(dist)}).then(async ({default: plugin}) => {
      parentPort.postMessage((await plugin({owner:'example'})).textTransform(null, ${JSON.stringify(text)}));
    });
  `, { eval: true })
  assert.equal(await new Promise((resolve, reject) => {
    worker.once("message", resolve)
    worker.once("error", reject)
  }), expected)
})

test("never reads a floating ref if resolving the official commit fails", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }))
  t.mock.method(console, "warn", () => {})
  const plugin = await obsidianStats({ owner: "offline-example" })
  const text = "{{obsidian.count}} {{obsidian.downloads}}"
  assert.equal(plugin.textTransform(null, text), text)
  assert.equal(fetch.mock.callCount(), 1)
})
