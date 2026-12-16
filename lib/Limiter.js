.pragma library

// How often Service.qml puts a level back. A change is first left alone for
// debounceMs, so an app that moves the level in a burst is answered once. An
// app that keeps changing it after being put back (burst restores inside
// windowMs) is "fighting": from then on the level is put back at most once
// every fightIntervalMs, until there has been nothing to put back for calmMs.
// The state is a plain object, replaced on every record, so it can live in a
// QML property.

var DEFAULTS = {
  debounceMs: 150,
  burst: 5,
  windowMs: 3000,
  fightIntervalMs: 1000,
  calmMs: 5000
}

function options(opts) {
  var o = {}
  for (var key in DEFAULTS) o[key] = opts && isFinite(Number(opts[key])) ? Number(opts[key]) : DEFAULTS[key]
  return o
}

function create() {
  return { times: [], fighting: false }
}

function lastTime(state) {
  var times = state && state.times ? state.times : []
  return times.length ? times[times.length - 1] : null
}

// Whether a fight has ended by now: nothing was put back for calmMs.
function calmed(state, now, opts) {
  var o = options(opts)
  var last = lastTime(state)
  return !!state && state.fighting && (last === null || now - last >= o.calmMs)
}

// Milliseconds to wait before putting the level back, counted from now.
function delay(state, now, opts) {
  var o = options(opts)
  if (!state || !state.fighting || calmed(state, now, o)) return o.debounceMs
  var last = lastTime(state)
  return Math.max(o.debounceMs, last + o.fightIntervalMs - now)
}

// Note a restore made at `now`. Returns the new state and "fight" when this
// restore starts a fight, "calm" when an earlier fight had ended before it,
// or "" otherwise. Each is reported once.
function record(state, now, opts) {
  var o = options(opts)
  var s = state && state.times ? state : create()
  var event = ""
  var fighting = s.fighting
  if (calmed(s, now, o)) {
    fighting = false
    event = "calm"
  }
  var times = s.times.filter(function(t) { return now - t < o.windowMs })
  times.push(now)
  if (!fighting && times.length >= o.burst) {
    fighting = true
    event = "fight"
  }
  return { state: { times: times, fighting: fighting }, event: event }
}
