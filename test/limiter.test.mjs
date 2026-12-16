// Debounce and rate limit (lib/Limiter.js): node --test test/
import { test } from "node:test"
import assert from "node:assert/strict"
import { load } from "./load.mjs"

const R = load("lib/Limiter.js", ["create", "delay", "record", "calmed", "DEFAULTS"])

test("a single change waits the debounce", () => {
  assert.equal(R.delay(R.create(), 0), 150)
  assert.equal(R.delay(null, 0), 150)
})

test("an app that keeps changing it is answered at most once a second", () => {
  let s = R.create()
  let now = 0
  const events = []
  // An app changing the level 10 times a second for 20 seconds: each restore
  // happens after the delay the limiter asks for.
  const restores = []
  while (now < 20000) {
    now += R.delay(s, now)
    const r = R.record(s, now)
    s = r.state
    if (r.event) events.push(r.event)
    restores.push(now)
  }
  assert.deepEqual(events, ["fight"])
  // After the first burst, never more than one restore a second.
  const afterBurst = restores.slice(R.DEFAULTS.burst)
  for (let i = 1; i < afterBurst.length; i++) assert.ok(afterBurst[i] - afterBurst[i - 1] >= 1000)
  assert.ok(restores.length < 40, "restores: " + restores.length)
})

test("the fight is reported once, and its end once", () => {
  let s = R.create()
  const events = []
  for (let t = 0; t < 5 * 200; t += 200) {
    const r = R.record(s, t)
    s = r.state
    if (r.event) events.push(r.event)
  }
  assert.equal(s.fighting, true)
  assert.deepEqual(events, ["fight"])
  assert.equal(R.calmed(s, 800 + 4999), false)
  assert.equal(R.calmed(s, 800 + 5000), true)
  // After a calm spell the next restore is quick again and reports the calm.
  assert.equal(R.delay(s, 800 + 6000), 150)
  const r = R.record(s, 800 + 6000)
  assert.equal(r.event, "calm")
  assert.equal(r.state.fighting, false)
  assert.equal(r.state.times.length, 1)
})

test("occasional restores never start a fight", () => {
  let s = R.create()
  for (let t = 0; t < 60000; t += 2000) {
    const r = R.record(s, t)
    s = r.state
    assert.equal(r.event, "")
  }
  assert.equal(s.fighting, false)
})

test("the state is replaced, not changed", () => {
  const s = R.create()
  const r = R.record(s, 10)
  assert.deepEqual(s.times, [])
  assert.notEqual(r.state, s)
})
