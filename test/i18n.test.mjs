// Every string the plugin shows has an English text, and every Text is plain:
// node --test test/
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const root = new URL("..", import.meta.url).pathname
const en = JSON.parse(readFileSync(join(root, "i18n/en.json"), "utf8"))
const files = ["BarWidget.qml", "Service.qml"]
const qml = files.map(f => readFileSync(join(root, f), "utf8")).join("\n")

test("i18n: every tr.t key is a string in en.json", () => {
  const keys = [...qml.matchAll(/\btr\.t\("([^"]+)"\)/g)].map(m => m[1])
  assert.ok(keys.length >= 10)
  for (const key of keys) assert.equal(typeof en[key], "string", key)
})

test("i18n: every tr.tn key is a plural with one and other", () => {
  const keys = [...qml.matchAll(/\btr\.tn\("([^"]+)"/g)].map(m => m[1])
  assert.ok(keys.length >= 1)
  for (const key of keys) {
    assert.equal(typeof en[key], "object", key)
    assert.equal(typeof en[key].one, "string", key)
    assert.equal(typeof en[key].other, "string", key)
  }
})

test("i18n: no unused strings", () => {
  for (const key of Object.keys(en)) assert.ok(qml.includes('"' + key + '"'), key)
})

test("text: every Text element is plain text", () => {
  for (const file of files) {
    const src = readFileSync(join(root, file), "utf8")
    const blocks = [...src.matchAll(/\bText\s*\{([^{}]*)/g)]
    for (const block of blocks) assert.match(block[1], /textFormat:\s*Text\.PlainText/, file)
  }
})

test("motion: no bare animation durations", () => {
  assert.doesNotMatch(qml, /duration:\s*\d/)
})

test("never mute, never change the default", () => {
  assert.doesNotMatch(qml, /\.muted\s*=[^=]/)
  assert.doesNotMatch(qml, /setMuted|set-mute|preferredDefaultAudioSource|set-default/)
})
