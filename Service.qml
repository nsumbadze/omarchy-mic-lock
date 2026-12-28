import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Services.Pipewire
import qs.Commons
import qs.Commons as Commons
import "lib/Hold.js" as Hold
import "lib/Level.js" as Level
import "lib/Limiter.js" as Limiter
import "lib/Pins.js" as Pins

// Keeps the default input at the level pinned for it. Apps that run automatic
// gain control through pipewire-pulse (Chrome, Meet, Zoom, Discord, Teams)
// move the input volume during a call; when the default input is locked and
// its volume leaves the pinned level by more than the tolerance, it is set
// back. PipeWire does not say who changed a volume, so a change made with
// Omarchy's own microphone widget or audio panel is put back too.
//
// Only the volume is ever set: never mute, and never which input is the
// default. Pins are per device, by node name, in pins.json (lib/Pins.js).
//
// Idle cost: with nothing locked this holds bindings and a file watch, and
// no timer or process runs. Level changes arrive as signals: from the
// PipeWire node, or, for a virtual input that Quickshell leaves untyped, from
// Omarchy's UntypedInput (wpctl, with pactl subscribe for changes), which is
// only asked for while something here needs the level.
Item {
  id: root

  property var shell: null
  property var manifest: null

  readonly property string pluginId: manifest && manifest.id ? String(manifest.id) : "io.github.nsumbadze.mic-lock"

  Commons.Translations { id: tr; directory: Qt.resolvedUrl("i18n") }

  // ---- Settings, from this plugin's bar entry in shell.json --------------

  readonly property var entrySettings: {
    var layout = root.shell && root.shell.barConfig ? root.shell.barConfig.layout : null
    if (layout) for (var section in layout) {
      var entries = layout[section] || []
      for (var i = 0; i < entries.length; i++)
        if (entries[i] && entries[i].id === root.pluginId) return entries[i]
    }
    return ({})
  }
  readonly property real tolerance: Level.tolerance(entrySettings.tolerance)
  readonly property real scrollStep: Level.step(entrySettings.scrollStep)

  // ---- The default input --------------------------------------------------

  readonly property var source: Pipewire.defaultAudioSource
  readonly property string deviceName: source && source.name ? String(source.name) : ""
  readonly property string deviceLabel: source ? String(source.description || source.nickname || source.name || "") : ""

  // Popups open now, on any bar. They need the level even when nothing is
  // locked.
  property int viewers: 0
  // lock() for an input whose level is still being read.
  property bool lockWhenKnown: false

  readonly property var pin: Pins.pinFor(pins, deviceName)
  readonly property bool locked: !!pin && pin.locked
  readonly property real pinnedLevel: pin ? pin.level : 0

  readonly property bool wantLevel: locked || viewers > 0 || lockWhenKnown
  // Short-circuit: UntypedInput is not touched unless the level is wanted.
  readonly property bool viaWpctl: wantLevel && !!source && UntypedInput.active
  readonly property bool levelKnown: viaWpctl ? UntypedInput.known : !!(source && source.audio)
  readonly property real volume: viaWpctl ? UntypedInput.volume : (source && source.audio ? source.audio.volume : 0)
  readonly property bool muted: viaWpctl ? UntypedInput.muted : (source && source.audio ? source.audio.muted : false)

  PwObjectTracker { objects: root.source ? [root.source] : [] }

  // The level now, read where it lives. Handlers use this rather than
  // `volume`: when the wpctl path turns on, levelKnown can change before the
  // `volume` binding has caught up.
  function currentLevel() {
    if (!source) return NaN
    if (source.audio) return source.audio.volume
    return UntypedInput.known ? UntypedInput.volume : NaN
  }

  onVolumeChanged: check()
  onLockedChanged: {
    if (!locked) resetHold()
    check()
  }
  onPinnedLevelChanged: check()
  onLevelKnownChanged: {
    if (levelKnown && lockWhenKnown) lock()
    check()
  }
  onDeviceNameChanged: {
    lockWhenKnown = false
    restoreTimer.stop()
    limiter = Limiter.create()
    resetHold()
    check()
  }

  // ---- Putting the level back ---------------------------------------------

  property var limiter: Limiter.create()
  property var hold: Hold.create()
  // The last restores did not hold: the level stays off the pinned one.
  readonly property bool cantHold: Hold.failing(hold)
  property int restoredCount: 0
  property string restoredDay: ""

  function today() {
    var d = new Date()
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate()
  }

  // Restores counted today; the count starts again at midnight and with the
  // shell.
  function restoredToday() {
    return restoredDay === today() ? restoredCount : 0
  }

  function check() {
    if (!locked || !levelKnown || !Level.differs(currentLevel(), pinnedLevel, tolerance)) {
      restoreTimer.stop()
      // Right again without a restore waiting to settle: see if it stays.
      if (cantHold && !settleTimer.running) settleTimer.start()
      return
    }
    if (restoreTimer.running) return
    restoreTimer.interval = Math.max(1, Math.round(Limiter.delay(limiter, Date.now())))
    restoreTimer.start()
  }

  Timer {
    id: restoreTimer
    repeat: false
    onTriggered: root.restore()
  }

  // Runs once after each restore.
  Timer {
    id: settleTimer
    interval: Hold.SETTLE_MS
    repeat: false
    onTriggered: root.settle()
  }

  function resetHold() {
    settleTimer.stop()
    hold = Hold.create()
  }

  // Counts the last restore if the level is still right.
  function settle() {
    if (!locked || !levelKnown) {
      resetHold()
      return
    }
    var result = Hold.settled(hold, !Level.differs(currentLevel(), pinnedLevel, tolerance))
    setHold(result.state)
    if (result.restored) {
      var day = today()
      if (restoredDay !== day) {
        restoredDay = day
        restoredCount = 0
      }
      restoredCount++
    }
    check()
  }

  function setHold(state) {
    if (Hold.failing(state) && !cantHold)
      console.warn("mic-lock: can't hold the level of " + deviceName + "; it stays off after being put back")
    hold = state
  }

  function restore() {
    if (!locked || !levelKnown || !Level.differs(currentLevel(), pinnedLevel, tolerance)) return
    var now = Date.now()
    var result = Limiter.record(limiter, now)
    limiter = result.state
    if (result.event === "fight")
      console.warn("mic-lock: the level of " + deviceName + " keeps changing; putting it back at most once a second")
    else if (result.event === "calm")
      console.info("mic-lock: " + deviceName + " is quiet again")
    setHold(Hold.restoring(hold))
    settleTimer.restart()
    applyLevel(pinnedLevel)
  }

  // Volume only, on the default input only.
  function applyLevel(level) {
    var v = Level.clamp(level)
    if (v === null || !source) return
    if (source.audio) source.audio.volume = v
    else UntypedInput.setVolume(v)
  }

  // ---- What the popup, the wheel and IPC call -----------------------------

  function addViewer() { viewers++ }
  function removeViewer() { viewers = Math.max(0, viewers - 1) }

  // Pins the level the default input has now. Returns "ok", or why not.
  // "not-saved": the lock holds until the shell restarts, but pins.json could
  // not be written.
  function lock() {
    if (!deviceName) return "no-device"
    if (!Pins.validName(deviceName)) return "invalid-device"
    var level = Level.round(currentLevel())
    if (!levelKnown || level === null) {
      lockWhenKnown = true
      return "pending"
    }
    lockWhenKnown = false
    if (!setPin(level, true)) {
      notify(tr.t("notify.notSaved").arg(pinsPath))
      return "not-saved"
    }
    return "ok"
  }

  function unlock() {
    lockWhenKnown = false
    if (!deviceName) return "no-device"
    if (!pin || !pin.locked) return "ok"
    setPin(pin.level, false)
    return "ok"
  }

  function toggle() {
    return locked ? unlock() : lock()
  }

  // Sets the level. While locked it is the new pinned level; unlocked, the
  // level is set once and left to whatever changes it next.
  function setLevel(level, saveNow) {
    var v = Level.round(level)
    if (v === null || !deviceName) return "no-device"
    if (locked) {
      pins = Pins.withPin(pins, deviceName, v, true)
      if (saveNow) save()
      else saveTimer.restart()
    }
    applyLevel(v)
    return "ok"
  }

  function scroll(delta) {
    var base = locked ? pinnedLevel : currentLevel()
    if (!isFinite(base)) return
    setLevel(Level.stepped(base, delta, scrollStep), false)
  }

  // Returns whether the pin was saved.
  function setPin(level, isLocked) {
    pins = Pins.withPin(pins, deviceName, level, isLocked)
    return save()
  }

  function notify(body) {
    Quickshell.execDetached(["omarchy-notification-send", "-g", "\u{F036C}", tr.t("notify.title"), body])
  }

  // ---- pins.json ------------------------------------------------------------

  readonly property string stateDir: {
    var xdg = Quickshell.env("XDG_STATE_HOME") || ""
    var base = xdg.charAt(0) === "/" ? xdg : (Quickshell.env("HOME") + "/.local/state")
    return base + "/mic-lock"
  }
  readonly property string pinsPath: stateDir + "/pins.json"

  property var pins: ({})
  // pins.json is there but does not parse: it is left alone, and nothing is
  // saved until it parses again. Reported once each time it breaks.
  property bool pinsBroken: false
  property string pinsError: ""
  // What pins.json holds as far as we know, or "" when that is not our write.
  property string lastWritten: ""
  // The text last given to pinsFile, written or not.
  property string lastTried: ""

  function readPins(text) {
    // Our own write coming back. After a broken spell the file is read again
    // even when it matches, and it wins over what was changed meanwhile.
    if (text === lastWritten && !pinsBroken) return
    var parsed = Pins.parse(text)
    if (!parsed.ok) {
      if (!pinsBroken) {
        console.warn("mic-lock: " + pinsPath + " is not readable (" + parsed.error + "); leaving it alone and not saving")
        notify(tr.t("notify.brokenFile").arg(pinsPath))
      }
      pinsBroken = true
      pinsError = parsed.error
      return
    }
    pinsBroken = false
    pinsError = ""
    lastWritten = ""
    pins = parsed.pins
  }

  // Returns whether pins.json holds the pins now. FileView makes the directory
  // and writes the file atomically (a temporary file renamed over it); with
  // blockWrites, onSaveFailed has run by the time setText returns.
  function save() {
    saveTimer.stop()
    if (pinsBroken) return false
    var text = Pins.serialize(pins)
    if (text === lastWritten) return true
    text = Pins.distinct(text, lastTried)
    lastTried = text
    lastWritten = text
    pinsFile.setText(text)
    return lastWritten === text
  }

  // Coalesces wheel notches and slider drags into one write.
  Timer {
    id: saveTimer
    interval: 500
    repeat: false
    onTriggered: root.save()
  }

  FileView {
    id: pinsFile
    path: root.pinsPath
    watchChanges: true
    atomicWrites: true
    blockWrites: true
    printErrors: false
    onLoaded: root.readPins(pinsFile.text())
    onLoadFailed: function(error) {
      // No file yet: no pins. It is created with the first one.
      if (error === FileViewError.FileNotFound) {
        root.pinsBroken = false
        root.lastWritten = ""
        root.pins = ({})
      } else {
        console.warn("mic-lock: could not read " + root.pinsPath + " (" + String(error) + ")")
      }
    }
    onFileChanged: reload()
    onSaveFailed: function(error) {
      root.lastWritten = ""
      console.warn("mic-lock: could not write " + root.pinsPath + " (" + String(error) + ")")
    }
  }

  // ---- IPC: omarchy-shell io.github.nsumbadze.mic-lock <method> ----------

  ShellIpc {
    target: root.pluginId

    function lock(): string { return root.lock() }
    function unlock(): string { return root.unlock() }
    function toggle(): string { return root.toggle() }
    function set(percent: string): string {
      var level = Level.parsePercent(percent)
      if (level === null) return "invalid: give a whole number from 0 to 100"
      return root.setLevel(level, true)
    }
    function status(): string {
      return JSON.stringify({
        device: root.deviceName,
        locked: root.locked,
        level: root.pin ? Level.percent(root.pin.level) : null,
        current: root.levelKnown && isFinite(root.currentLevel()) ? Level.percent(root.currentLevel()) : null,
        restoredToday: root.restoredToday(),
        cantHold: root.cantHold,
        pinsFile: root.pinsPath,
        pinsFileBroken: root.pinsBroken
      })
    }
  }

  Component.onDestruction: {
    restoreTimer.stop()
    settleTimer.stop()
    if (saveTimer.running) save()
  }
}
