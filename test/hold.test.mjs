// Whether restores hold (lib/Hold.js): node --test test/
import { test } from "node:test"
import assert from "node:assert/strict"
import { load } from "./load.mjs"

const H = load("lib/Hold.js", ["create", "restoring", "settled", "failing", "MAX_FAILURES"])

// n restores in a row, each looked at after settling and found off.
function fail(state, n) {
  for (let i = 0; i < n; i++) {
    const r = H.settled(H.restoring(state), false)
    assert.equal(r.restored, false)
    state = r.state
  }
  return state
}

test("a restore that holds counts once", () => {
  const r = H.settled(H.restoring(H.create()), true)
  assert.equal(r.restored, true)
  assert.equal(H.failing(r.state), false)
  assert.equal(H.settled(r.state, true).restored, false)
})

test("restores that do not hold never count, and fail after the maximum", () => {
  const almost = fail(H.create(), H.MAX_FAILURES - 1)
  assert.equal(H.failing(almost), false)
  assert.equal(H.failing(fail(almost, 1)), true)
  assert.equal(H.failing(fail(almost, 100)), true)
})

test("a restore made before the last one settled means that one failed", () => {
  let s = H.create()
  for (let i = 0; i < H.MAX_FAILURES; i++) s = H.restoring(s)
  assert.equal(H.failing(s), false)
  assert.equal(H.failing(H.restoring(s)), true)
})

test("looking again without a restore is not another failure", () => {
  const s = fail(H.create(), 1)
  assert.equal(H.settled(s, false).state.failures, 1)
})

test("a level that holds again ends the failure", () => {
  const s = fail(H.create(), H.MAX_FAILURES)
  const restored = H.settled(H.restoring(s), true)
  assert.equal(restored.restored, true)
  assert.equal(H.failing(restored.state), false)
  // Put right by something else: no longer failing, and not our restore.
  const outside = H.settled(s, true)
  assert.equal(outside.restored, false)
  assert.equal(H.failing(outside.state), false)
})

test("the state is replaced, not changed", () => {
  const s = H.create()
  H.restoring(s)
  H.settled(s, false)
  assert.deepEqual(s, { failures: 0, pending: false })
})
