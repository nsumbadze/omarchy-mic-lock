# Mic Lock

![Mic Lock](preview.png)

An Omarchy shell plugin that keeps your microphone input level where you set
it.

Chrome, Google Meet, Zoom, Discord and Teams change the input volume during a
call (automatic gain control through pipewire-pulse), so you end up too quiet
or clipping. Mic Lock pins the level you choose for an input device and sets it
back whenever something else changes it.

- A microphone in the bar, with a small lock mark while the default input is
  locked. Click it for a popup with the device name, a level slider, a Lock
  switch and how many times the level was put back today.
- Scroll on the bar icon to change the pinned level while locked (and the level
  itself while not).
- Pins are per device, by PipeWire node name, so a USB mic and the laptop mic
  can have different levels. When the default input changes, that device's pin
  is applied if it has one; devices without a pin are left alone.
- It only sets the volume. It never mutes or unmutes, and never changes which
  input is the default.
- A change is answered after about 150 ms. An app that keeps changing the
  level is answered at most once a second, with one line in the shell log.

Requires Omarchy 4.5 or later, on a horizontal or vertical bar.

## Dependencies

None to install. It uses what Omarchy already ships: Quickshell's PipeWire
service for the level, and, for a virtual input only, Omarchy's own `wpctl`
and `pactl` reader. It makes no network requests.

## Install

```sh
omarchy plugin add https://github.com/nsumbadze/omarchy-mic-lock.git --enable
```

It is placed on the right of the bar. Move it with
`omarchy bar put io.github.nsumbadze.mic-lock --section <section>`.

## Remove

```sh
omarchy plugin remove io.github.nsumbadze.mic-lock
rm -r ~/.local/state/mic-lock
```

## Limitations

PipeWire does not say who changed a volume, so while an input is locked,
changes made with Omarchy's own microphone widget (scroll) or the audio panel
are put back too. Change the level in the Mic Lock popup, by scrolling on its
bar icon, or with `set` below. The popup says so while locked.

The lock is not a privilege boundary: any process running as your user can
unlock an input or change its level, by editing `pins.json` or over IPC. It
guards against apps that adjust the volume, not against hostile ones.

## Settings

In the plugin's entry in `~/.config/omarchy/shell.json`, or with
`omarchy bar set io.github.nsumbadze.mic-lock <key> <value>`:

| Key          | Default | Meaning                                                    |
|--------------|---------|------------------------------------------------------------|
| `tolerance`  | `2`     | How far, in percent (1–10), the level may move before it is put back. |
| `scrollStep` | `5`     | Percent (1–20) one wheel notch changes the level.          |

Which devices are locked, and at what level, is kept in `pins.json` (below).

## IPC

```sh
omarchy-shell io.github.nsumbadze.mic-lock lock       # pin the default input at its current level
omarchy-shell io.github.nsumbadze.mic-lock unlock     # stop putting it back (the level is remembered)
omarchy-shell io.github.nsumbadze.mic-lock toggle
omarchy-shell io.github.nsumbadze.mic-lock set 65     # set the level, 0-100; while locked this is the new pin
omarchy-shell io.github.nsumbadze.mic-lock status     # JSON: device, locked, level, current, restoredToday, cantHold
```

Each prints `ok`, or why not: `no-device`, `invalid-device` (the device name is
over 512 characters or has control characters, so it can't be pinned), `pending` (the level of a virtual
input is still being read; the lock follows), `not-saved` (the lock is on, but
`pins.json` could not be written, so it is lost when the shell restarts; you
also get a notification), or `invalid: ...`.

A restore counts in `restoredToday` once the level has stayed right for half a
second. After five in a row that did not, `cantHold` is true and the popup says
"Can't hold level"; Mic Lock keeps trying, at most once a second, and both clear
when the level holds again.

## Files

`${XDG_STATE_HOME:-~/.local/state}/mic-lock/pins.json`, created when the first
pin is saved and written atomically:

```json
{
  "version": 1,
  "devices": {
    "alsa_input.usb-Example_Mic-00.analog-stereo": { "level": 0.65, "locked": true }
  }
}
```

If the file can't be read as this, it is left alone and nothing is saved until
it is fixed or removed; you get one notification and one log line about it.
Nothing else is written. The put-back count is kept in memory only.

## Resource use

With nothing locked, no timer or process runs. Level changes come as PipeWire
signals. A virtual input (EasyEffects, a platform's mic mapping) has no volume
in Quickshell, so it goes through Omarchy's own wpctl reader, which listens to
`pactl subscribe` instead of polling; Mic Lock only asks for it while that
input is locked or the popup is open.

## Development

```sh
node --test test/
omarchy plugin validate .
qmllint -I /usr/lib/qt6/qml -I /usr/share/omarchy/shell BarWidget.qml Service.qml
```

## License

MIT
