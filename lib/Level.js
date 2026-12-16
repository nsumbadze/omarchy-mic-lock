.pragma library

// Input levels as PipeWire gives them through Quickshell and wpctl: 0 to 1,
// where 1 is 100%. Plain functions, so test/level.test.mjs loads this file in
// Node.

// Below half a percent a difference is rounding, never something to undo.
var MIN_TOLERANCE = 0.005
var DEFAULT_TOLERANCE_PERCENT = 2
var DEFAULT_STEP_PERCENT = 5

function clamp(value) {
  var v = Number(value)
  if (!isFinite(v)) return null
  return Math.max(0, Math.min(1, v))
}

// Two decimals, the precision wpctl prints and the pins file keeps.
function round(value) {
  var v = clamp(value)
  return v === null ? null : Math.round(v * 100) / 100
}

function percent(value) {
  var v = clamp(value)
  return v === null ? 0 : Math.round(v * 100)
}

// Whether the current level is far enough from the pinned one to put back.
function differs(current, pinned, tolerance) {
  var c = Number(current)
  var p = Number(pinned)
  if (!isFinite(c) || !isFinite(p)) return false
  var t = Number(tolerance)
  if (!isFinite(t) || t < MIN_TOLERANCE) t = MIN_TOLERANCE
  return Math.abs(c - p) > t + 1e-9
}

// An integer setting from shell.json, kept inside its range.
function intSetting(value, fallback, min, max) {
  var v = Number(value)
  if (value === null || value === undefined || value === "" || !isFinite(v)) return fallback
  return Math.max(min, Math.min(max, Math.round(v)))
}

// The tolerance setting (whole percent, 1 to 10) as a level.
function tolerance(settingPercent) {
  return intSetting(settingPercent, DEFAULT_TOLERANCE_PERCENT, 1, 10) / 100
}

// The scroll step setting (whole percent, 1 to 20) as a level.
function step(settingPercent) {
  return intSetting(settingPercent, DEFAULT_STEP_PERCENT, 1, 20) / 100
}

// One wheel notch up (delta > 0) or down from level.
function stepped(level, delta, stepLevel) {
  var v = clamp(level)
  if (v === null) return null
  var s = Number(stepLevel)
  if (!isFinite(s) || s <= 0) s = DEFAULT_STEP_PERCENT / 100
  if (!delta) return round(v)
  return round(v + (delta > 0 ? s : -s))
}

// The argument of `set`: a whole number from 0 to 100, optionally with a
// trailing %, and nothing else. Returns the level, or null.
function parsePercent(text) {
  var match = /^\s*(\d{1,3})\s*%?\s*$/.exec(String(text === undefined || text === null ? "" : text))
  if (!match) return null
  var n = Number(match[1])
  if (n > 100) return null
  return n / 100
}
