import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "lib/Level.js" as Level

// The microphone in the bar, with a lock mark while the default input is
// locked. Click opens the popup; the wheel changes the pinned level while
// locked (and the level itself while not). All the work is in Service.qml,
// which runs whether or not this is on the bar.
BarWidget {
  id: root
  moduleName: "io.github.nsumbadze.mic-lock"

  readonly property string pluginId: "io.github.nsumbadze.mic-lock"
  // The plugin's service. The shell may mount it after this widget, so the
  // lookup is tried again a few times while it is missing, and never after.
  property var svc: null
  property int lookups: 0
  function findService() {
    svc = bar && bar.shell ? bar.shell.serviceFor(pluginId) : null
    lookups = svc ? 0 : lookups + 1
    if (!svc && lookups < 40) lookupTimer.restart()
  }
  onBarChanged: findService()
  Component.onCompleted: findService()
  Timer {
    id: lookupTimer
    interval: 250
    onTriggered: root.findService()
  }

  readonly property bool hasDevice: !!svc && svc.deviceName !== ""
  readonly property bool locked: !!svc && svc.locked
  readonly property bool muted: !!svc && svc.muted
  readonly property real shownLevel: !svc ? 0 : (svc.locked ? svc.pinnedLevel : svc.volume)
  readonly property bool levelKnown: !!svc && (svc.locked || svc.levelKnown)
  readonly property int restored: svc && svc.restoredDay === svc.today() ? svc.restoredCount : 0

  property bool popupOpen: false
  property bool viewing: false
  function close() { popupOpen = false }

  // The popup needs the level even when nothing is locked.
  onPopupOpenChanged: syncViewer()
  onSvcChanged: syncViewer()
  function syncViewer() {
    var want = popupOpen && !!svc
    if (want === viewing) return
    viewing = want
    if (want) svc.addViewer()
    else if (svc) svc.removeViewer()
  }
  Component.onDestruction: if (viewing && svc) svc.removeViewer()

  visible: hasDevice
  // One icon slot along the bar, the bar's thickness across it: a horizontal
  // bar is barSize tall, a vertical (left or right) bar barSize wide. The
  // widget never grows, so it has no use for fixedEdge.
  implicitWidth: root.vertical ? root.barSize : button.implicitWidth
  implicitHeight: root.vertical ? button.implicitHeight : root.barSize

  Commons.Translations { id: tr; directory: Qt.resolvedUrl("i18n") }

  component PlainText: Text {
    textFormat: Text.PlainText
    color: Commons.Color.popups.text
    font.family: Style.font.family
    font.pixelSize: Style.font.body
    wrapMode: Text.Wrap
  }

  BarIconButton {
    id: button
    anchors.fill: parent
    bar: root.bar
    text: root.muted ? "\u{F036D}" : "\u{F036C}"
    tooltipText: root.popupOpen ? "" : (root.locked
      ? tr.t("tooltip.locked").arg(Commons.I18n.formatNumber(Level.percent(root.shownLevel)))
      : tr.t("tooltip.unlocked"))
    onPressed: function(mouseButton) { root.popupOpen = !root.popupOpen }
    onWheelMoved: function(delta) { if (root.svc) root.svc.scroll(delta) }
  }

  // The lock mark, small, at the glyph's lower corner. Sized and placed from
  // the bar's icon size, so it stays inside the icon slot on a horizontal bar
  // and inside the bar's width on a vertical one.
  Text {
    readonly property real icon: Style.bar.iconSize
    textFormat: Text.PlainText
    visible: root.locked
    text: "\u{F033E}"
    color: root.bar ? root.bar.barForeground : Commons.Color.foreground
    font.family: root.bar ? root.bar.fontFamily : Style.font.family
    font.pixelSize: Math.max(7, Math.round(icon * 0.6))
    anchors.centerIn: button
    anchors.horizontalCenterOffset: Math.round(icon * 0.45) * (LayoutMirroring.enabled ? -1 : 1)
    anchors.verticalCenterOffset: Math.round(icon * 0.4)
  }

  PopupCard {
    id: popup
    anchorItem: root
    bar: root.bar
    owner: root
    open: root.popupOpen
    contentWidth: popup.fittedContentWidth(Style.space(280))
    contentHeight: popup.fittedContentHeight(column.implicitHeight)

    Column {
      id: column
      width: parent.width
      spacing: Style.space(8)

      PlainText {
        width: parent.width
        text: tr.t("popup.title")
        font.pixelSize: Style.font.subtitle
        font.bold: true
      }

      PlainText {
        width: parent.width
        text: root.hasDevice ? root.svc.deviceLabel : tr.t("popup.noDevice")
        opacity: 0.8
        elide: Text.ElideRight
        wrapMode: Text.NoWrap
        maximumLineCount: 1
      }

      Row {
        width: parent.width
        spacing: Style.space(8)
        visible: root.hasDevice

        PanelSlider {
          id: slider
          bar: root.bar
          width: parent.width - percentLabel.width - parent.spacing
          anchors.verticalCenter: parent.verticalCenter
          minimum: 0
          maximum: 1
          step: 0.01
          value: root.shownLevel
          enabled: root.hasDevice && root.levelKnown
          opacity: root.muted ? 0.5 : 1
          onMoved: function(v) { if (root.svc) root.svc.setLevel(v, false) }
          onReleased: function(v) { if (root.svc) root.svc.setLevel(v, true) }
        }

        PlainText {
          id: percentLabel
          width: Style.space(40)
          anchors.verticalCenter: parent.verticalCenter
          horizontalAlignment: Text.AlignRight
          wrapMode: Text.NoWrap
          text: root.levelKnown ? tr.t("popup.percent").arg(Commons.I18n.formatNumber(Level.percent(slider.dragging ? slider.liveValue : root.shownLevel))) : "–"
        }
      }

      Toggle {
        width: parent.width
        visible: root.hasDevice
        label: tr.t("popup.lock")
        description: root.locked ? tr.t("popup.lockedHint") : tr.t("popup.unlockedHint")
        checked: root.locked
        foreground: Commons.Color.popups.text
        onClicked: if (root.svc) root.svc.toggle()
      }

      PlainText {
        width: parent.width
        visible: root.hasDevice && root.locked
        text: tr.t("popup.ownControls")
        font.pixelSize: Style.font.caption
        opacity: 0.7
      }

      PlainText {
        width: parent.width
        visible: root.hasDevice
        text: tr.tn("popup.restored", root.restored).arg(Commons.I18n.formatNumber(root.restored))
        font.pixelSize: Style.font.caption
        opacity: 0.7
      }

      PlainText {
        width: parent.width
        visible: root.hasDevice && root.svc.cantHold
        text: tr.t("popup.cantHold")
        font.pixelSize: Style.font.caption
        color: root.bar ? root.bar.urgent : Commons.Color.popups.text
      }

      PlainText {
        width: parent.width
        visible: !!root.svc && root.svc.pinsBroken
        text: tr.t("popup.brokenFile").arg(root.svc ? root.svc.pinsPath : "")
        font.pixelSize: Style.font.caption
        color: root.bar ? root.bar.urgent : Commons.Color.popups.text
      }
    }
  }
}
