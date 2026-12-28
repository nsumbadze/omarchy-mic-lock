// The pins file (lib/Pins.js): node --test test/
import { test } from "node:test"
import assert from "node:assert/strict"
import { load } from "./load.mjs"

const P = load("lib/Pins.js", ["parse", "serialize", "pinFor", "lockedLevel", "withPin", "distinct", "validName", "VERSION"])

const usb = "alsa_input.usb-Example_Mic-00.analog-stereo"
const laptop = "alsa_input.pci-0000_00_00.0.analog-stereo"

test("parse: a written file reads back the same", () => {
  let pins = {}
  pins = P.withPin(pins, usb, 0.654, true)
  pins = P.withPin(pins, laptop, 0.4, false)
  const parsed = P.parse(P.serialize(pins))
  assert.equal(parsed.ok, true)
  assert.deepEqual(parsed.pins, { [usb]: { level: 0.65, locked: true }, [laptop]: { level: 0.4, locked: false } })
})

test("serialize: version, sorted devices, newline at the end", () => {
  const text = P.serialize(P.withPin(P.withPin({}, "b", 0.5, true), "a", 0.2, false))
  assert.ok(text.endsWith("}\n"))
  const data = JSON.parse(text)
  assert.equal(data.version, 1)
  assert.deepEqual(Object.keys(data.devices), ["a", "b"])
})

test("distinct: a retry differs from the last try and reads back the same", () => {
  const pins = P.withPin({}, usb, 0.5, true)
  const text = P.serialize(pins)
  assert.equal(P.distinct(text, ""), text)
  const retry = P.distinct(text, text)
  assert.notEqual(retry, text)
  assert.deepEqual(P.parse(retry), { ok: true, pins })
  assert.equal(P.distinct(text, retry), text)
})

test("parse: empty means no pins", () => {
  assert.deepEqual(P.parse(""), { ok: true, pins: {} })
  assert.deepEqual(P.parse("  \n"), { ok: true, pins: {} })
  assert.deepEqual(P.parse('{"version":1}'), { ok: true, pins: {} })
})

test("parse: a file that is not pins is an error, so it is left alone", () => {
  for (const bad of ["{", "[]", "null", "42", '"x"', '{"devices":[]}', '{"devices":"x"}', '{"version":2,"devices":{}}', "{\"version\":1,\"devices\":{\"a\":{\"level\":0.5}},}"]) {
    const r = P.parse(bad)
    assert.equal(r.ok, false, bad)
    assert.equal(typeof r.error, "string")
  }
})

test("parse: entries that are not a pin are dropped", () => {
  const r = P.parse(JSON.stringify({
    version: 1,
    devices: {
      good: { level: 0.5, locked: true },
      high: { level: 1.5, locked: true },
      negative: { level: -0.1, locked: true },
      text: { level: "0.5", locked: true },
      missing: { locked: true },
      array: [0.5],
      nul: null,
      unlocked: { level: 0.3, locked: "yes" },
      "": { level: 0.3, locked: true },
      "bad\nname": { level: 0.3, locked: true }
    }
  }))
  assert.equal(r.ok, true)
  assert.deepEqual(r.pins, { good: { level: 0.5, locked: true }, unlocked: { level: 0.3, locked: false } })
})

test("parse: __proto__ keys do nothing", () => {
  const r = P.parse('{"devices":{"__proto__":{"level":0.5,"locked":true},"a":{"level":0.1,"locked":true}}}')
  assert.equal(r.ok, true)
  assert.deepEqual(Object.keys(r.pins), ["a"])
  assert.equal(P.pinFor(r.pins, "__proto__"), null)
  assert.equal(P.pinFor(r.pins, "toString"), null)
})

test("pinFor and lockedLevel: devices without a pin are left alone", () => {
  const pins = P.withPin(P.withPin({}, usb, 0.7, true), laptop, 0.4, false)
  assert.deepEqual(P.pinFor(pins, usb), { level: 0.7, locked: true })
  assert.equal(P.lockedLevel(pins, usb), 0.7)
  assert.equal(P.lockedLevel(pins, laptop), null)
  assert.equal(P.lockedLevel(pins, "other"), null)
  assert.equal(P.pinFor(pins, ""), null)
  assert.equal(P.pinFor(null, usb), null)
})

test("validName: a name withPin rejects is reported as invalid", () => {
  for (const good of [usb, "x".repeat(512), "Mic é 1"]) {
    assert.equal(P.validName(good), true)
    assert.notEqual(P.pinFor(P.withPin({}, good, 0.5, true), good), null)
  }
  for (const bad of ["", "x".repeat(513), "bad\nname", "bad\u0000name", "bad\u001fname", "__proto__", "constructor", "prototype", null, undefined]) {
    const pins = {}
    assert.equal(P.validName(bad), false, String(bad))
    assert.equal(P.withPin(pins, bad, 0.5, true), pins)
  }
})

test("withPin: a new object, the old one untouched, bad input ignored", () => {
  const a = P.withPin({}, usb, 0.5, true)
  const b = P.withPin(a, usb, 0.6, false)
  assert.notEqual(a, b)
  assert.deepEqual(a[usb], { level: 0.5, locked: true })
  assert.deepEqual(b[usb], { level: 0.6, locked: false })
  assert.equal(P.withPin(a, "", 0.5, true), a)
  assert.equal(P.withPin(a, usb, NaN, true), a)
  assert.deepEqual(P.withPin({}, "x", 2, true).x, { level: 1, locked: true })
})
