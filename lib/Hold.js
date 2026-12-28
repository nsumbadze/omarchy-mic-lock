.pragma library

// Whether putting the level back works. A write can fail without an error, and
// the level reads as set until it is read back, so a restore only counts once
// the level is still right SETTLE_MS after it. After MAX_FAILURES restores in a
// row that did not hold, the level can't be held, until one does. The state is
// a plain object, replaced on every call, so it can live in a QML property.
// Plain functions, so test/hold.test.mjs loads this file in Node.

var SETTLE_MS = 500
var MAX_FAILURES = 5

function create() {
  return { failures: 0, pending: false }
}

// A restore is being made. One still waiting to settle did not hold.
function restoring(state) {
  return { failures: state.failures + (state.pending ? 1 : 0), pending: true }
}

// The level was looked at after settling. Returns the new state, and whether
// this makes a restore that counts.
function settled(state, held) {
  if (held) return { state: create(), restored: state.pending }
  return { state: { failures: state.failures + (state.pending ? 1 : 0), pending: false }, restored: false }
}

function failing(state) {
  return state.failures >= MAX_FAILURES
}
