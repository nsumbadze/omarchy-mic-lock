// Tolerance, steps and the set argument (lib/Level.js): node --test test/
import { test } from "node:test"
import assert from "node:assert/strict"
import { load } from "./load.mjs"

const L = load("lib/Level.js", ["clamp", "round", "percent", "differs", "tolerance", "step", "stepped", "parsePercent", "intSetting"])

test("differs: only beyond the tolerance", () => {
  assert.equal(L.differs(0.65, 0.65, 0.02), false)
  assert.equal(L.differs(0.67, 0.65, 0.02), false)
  assert.equal(L.differs(0.63, 0.65, 0.02), false)
  assert.equal(L.differs(0.68, 0.65, 0.02), true)
  assert.equal(L.differs(0.3, 0.65, 0.02), true)
  assert.equal(L.differs(1, 0, 0.02), true)
})

test("differs: a tiny or missing tolerance still ignores rounding", () => {
  assert.equal(L.differs(0.652, 0.65, 0), false)
  assert.equal(L.differs(0.652, 0.65, undefined), false)
  assert.equal(L.differs(0.66, 0.65, 0), true)
})

test("differs: unknown levels never count as different", () => {
  assert.equal(L.differs(NaN, 0.5, 0.02), false)
  assert.equal(L.differs(0.5, undefined, 0.02), false)
  assert.equal(L.differs("x", 0.5, 0.02), false)
})

test("settings: tolerance and step stay in range", () => {
  assert.equal(L.tolerance(undefined), 0.02)
  assert.equal(L.tolerance(null), 0.02)
  assert.equal(L.tolerance(""), 0.02)
  assert.equal(L.tolerance("abc"), 0.02)
  assert.equal(L.tolerance(5), 0.05)
  assert.equal(L.tolerance("3"), 0.03)
  assert.equal(L.tolerance(0), 0.01)
  assert.equal(L.tolerance(99), 0.1)
  assert.equal(L.step(undefined), 0.05)
  assert.equal(L.step(1), 0.01)
  assert.equal(L.step(50), 0.2)
})

test("stepped: one notch up or down, inside 0 to 1", () => {
  assert.equal(L.stepped(0.5, 1, 0.05), 0.55)
  assert.equal(L.stepped(0.5, -120, 0.05), 0.45)
  assert.equal(L.stepped(0.98, 1, 0.05), 1)
  assert.equal(L.stepped(0.02, -1, 0.05), 0)
  assert.equal(L.stepped(0.5, 0, 0.05), 0.5)
  assert.equal(L.stepped(0.1 + 0.2, 1, 0.05), 0.35)
  assert.equal(L.stepped(NaN, 1, 0.05), null)
})

test("parsePercent: whole numbers 0 to 100 only", () => {
  assert.equal(L.parsePercent("0"), 0)
  assert.equal(L.parsePercent("65"), 0.65)
  assert.equal(L.parsePercent(" 100 "), 1)
  assert.equal(L.parsePercent("40%"), 0.4)
  assert.equal(L.parsePercent(70), 0.7)
  for (const bad of ["", "101", "-5", "0.5", "1e2", "50 60", "abc", "65; rm -rf ~", null, undefined])
    assert.equal(L.parsePercent(bad), null, String(bad))
})

test("round and percent", () => {
  assert.equal(L.round(0.654), 0.65)
  assert.equal(L.round(1.4), 1)
  assert.equal(L.round(-1), 0)
  assert.equal(L.percent(0.655), 66)
  assert.equal(L.percent(undefined), 0)
})
