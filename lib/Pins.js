.pragma library

// The pins file, ${XDG_STATE_HOME:-~/.local/state}/mic-lock/pins.json:
//
//   { "version": 1,
//     "devices": { "<node.name>": { "level": 0.65, "locked": true }, ... } }
//
// A pin is kept per input device, by the PipeWire node name, which stays the
// same across reboots and replugging. Unlocking keeps the level, so the next
// lock offers it again. Plain functions, so test/pins.test.mjs loads this file
// in Node.

var VERSION = 1
var MAX_DEVICES = 256
var MAX_NAME_LENGTH = 512

function validName(name) {
  return typeof name === "string" && name.length > 0 && name.length <= MAX_NAME_LENGTH
    && name !== "__proto__" && name !== "constructor" && name !== "prototype"
    && !/[\u0000-\u001f]/.test(name)
}

function has(pins, name) {
  return !!pins && validName(name) && Object.prototype.hasOwnProperty.call(pins, name)
}

// { ok: true, pins } or { ok: false, error }. An empty file holds no pins.
// Entries that are not a pin are dropped; a file that is not this format at
// all is an error, so the caller leaves it alone.
function parse(text) {
  var source = String(text === undefined || text === null ? "" : text)
  if (source.trim() === "") return { ok: true, pins: {} }
  var data
  try {
    data = JSON.parse(source)
  } catch (e) {
    return { ok: false, error: "not JSON: " + e.message }
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false, error: "not an object" }
  if (data.version !== undefined && data.version !== VERSION) return { ok: false, error: "unknown version " + JSON.stringify(data.version) }
  var devices = data.devices === undefined ? {} : data.devices
  if (!devices || typeof devices !== "object" || Array.isArray(devices)) return { ok: false, error: "\"devices\" is not an object" }

  var pins = {}
  var count = 0
  for (var name in devices) {
    if (!Object.prototype.hasOwnProperty.call(devices, name) || !validName(name)) continue
    if (count >= MAX_DEVICES) break
    var entry = devices[name]
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue
    var level = Number(entry.level)
    if (typeof entry.level !== "number" || !isFinite(level) || level < 0 || level > 1) continue
    pins[name] = { level: Math.round(level * 100) / 100, locked: entry.locked === true }
    count++
  }
  return { ok: true, pins: pins }
}

function serialize(pins) {
  var devices = {}
  var names = Object.keys(pins || {}).filter(validName).sort()
  for (var i = 0; i < names.length && i < MAX_DEVICES; i++) {
    var pin = pins[names[i]]
    devices[names[i]] = { level: Math.round(Number(pin.level) * 100) / 100, locked: pin.locked === true }
  }
  return JSON.stringify({ version: VERSION, devices: devices }, null, 2) + "\n"
}

// FileView ignores a text equal to the last one it was given, even when that
// one was never written. A newline more makes a retry count.
function distinct(text, last) {
  return text === last ? text + "\n" : text
}

// The pin of a device, or null when it has none.
function pinFor(pins, name) {
  if (!has(pins, name)) return null
  var pin = pins[name]
  return { level: pin.level, locked: pin.locked === true }
}

function lockedLevel(pins, name) {
  var pin = pinFor(pins, name)
  return pin && pin.locked ? pin.level : null
}

// A copy of pins with one device's pin set. A new object every time, so a QML
// property holding it notifies. An invalid name or level changes nothing.
function withPin(pins, name, level, locked) {
  var v = Number(level)
  if (!validName(name) || !isFinite(v)) return pins
  var next = {}
  for (var key in pins) if (Object.prototype.hasOwnProperty.call(pins, key)) next[key] = pins[key]
  next[name] = { level: Math.round(Math.max(0, Math.min(1, v)) * 100) / 100, locked: locked === true }
  return next
}
