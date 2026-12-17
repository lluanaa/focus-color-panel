import GLib from "gi://GLib";
import Gio from "gi://Gio";
import Shell from "gi://Shell";
import Meta from "gi://Meta";

import { Extension } from "resource:///org/gnome/shell/extensions/extension.js";
import * as Main from "resource:///org/gnome/shell/ui/main.js";

const SAMPLE_DELAY_MS = 60;
const SAMPLE_RECHECK_MS = 220;
const SAMPLE_Y_OFFSET = 4;
const SAMPLE_X_FRACTIONS = [0.1, 0.3, 0.5, 0.7, 0.9];
const COLOR_BUCKET_SHIFT = 3;
const PANEL_ALPHA = 0.95;
const LIGHT_LUMINANCE_THRESHOLD = 0.6;
const LIGHT_BACKGROUND_CLASS = "focus-color-panel-light";
const DARK_BACKGROUND_CLASS = "focus-color-panel-dark";

Gio._promisify(Shell.Screenshot.prototype, "pick_color", "pick_color_finish");

function dominantColor(colors) {
  const buckets = new Map();
  for (const color of colors) {
    const key = color.map((c) => c >> COLOR_BUCKET_SHIFT).join(",");
    const bucket = buckets.get(key) ?? [];
    bucket.push(color);
    buckets.set(key, bucket);
  }

  let best = [];
  for (const bucket of buckets.values()) {
    if (bucket.length > best.length) best = bucket;
  }

  return [0, 1, 2].map((i) =>
    Math.round(best.reduce((sum, color) => sum + color[i], 0) / best.length),
  );
}

function isLight([r, g, b]) {
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luminance > LIGHT_LUMINANCE_THRESHOLD;
}
export default class FocusColorPanel extends Extension {
  enable() {
    this._settings = this.getSettings();
    this._colors = this._settings.get_value("colors").deep_unpack();
    this._screenshot = new Shell.Screenshot();

    this._settingsHandlerId = this._settings.connect("changed::colors", () => {
      this._colors = this._settings.get_value("colors").deep_unpack();
      this._scheduleUpdate();
    });

    this._originalStyle = Main.panel.get_style();
    this._style = this._originalStyle;
    this._applying = false;

    this._generation = 0;
    this._timeoutIds = new Set();

    this._monitorHandlerId = global.display.connect(
      "window-entered-monitor",
      () => this._scheduleUpdate(),
    );

    this._focusHandlerId = global.display.connect(
      "notify::focus-window",
      () => {
        if (Main.overview.visible || Main.overview.animationInProgress) return;
        this._scheduleUpdate();
      },
    );

    this._overviewHandlerId = Main.overview.connect("hidden", () =>
      this._scheduleUpdate(),
    );

    this._styleHandlerId = Main.panel.connect("notify::style", () =>
      this._enforceStyle(),
    );

    this._scheduleUpdate();
  }

  disable() {
    this._generation++;

    this._cancelPendingUpdates();

    if (this._settingsHandlerId) {
      this._settings.disconnect(this._settingsHandlerId);
      this._settingsHandlerId = null;
    }

    if (this._focusHandlerId) {
      global.display.disconnect(this._focusHandlerId);
      this._focusHandlerId = null;
    }

    if (this._overviewHandlerId) {
      Main.overview.disconnect(this._overviewHandlerId);
      this._overviewHandlerId = null;
    }

    if (this._styleHandlerId) {
      Main.panel.disconnect(this._styleHandlerId);
      this._styleHandlerId = null;
    }

    if (this._monitorHandlerId) {
      global.display.disconnect(this._monitorHandlerId);
      this._monitorHandlerId = null;
    }

    Main.panel.remove_style_class_name(LIGHT_BACKGROUND_CLASS);
    Main.panel.remove_style_class_name(DARK_BACKGROUND_CLASS);
    Main.panel.set_style(this._originalStyle);

    this._screenshot = null;
    this._settings = null;
    this._colors = null;
  }

  _getTargetWindow() {
    const primary = Main.layoutManager.primaryIndex;
    const focused = global.display.focus_window;
    if (focused?.get_monitor() === primary) return focused;

    const workspace = global.workspace_manager.get_active_workspace();
    return (
      global.display
        .get_tab_list(Meta.TabList.NORMAL, workspace)
        .find((w) => w.get_monitor() === primary && !w.minimized) ?? null
    );
  }

  _scheduleUpdate() {
    this._cancelPendingUpdates();

    for (const delay of [SAMPLE_DELAY_MS, SAMPLE_RECHECK_MS]) {
      const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delay, () => {
        this._timeoutIds.delete(id);
        this._updatePanel().catch((e) =>
          console.error(`[${this.uuid}] update failed: ${e.message}`),
        );
        return GLib.SOURCE_REMOVE;
      });
      this._timeoutIds.add(id);
    }
  }

  _cancelPendingUpdates() {
    for (const id of this._timeoutIds) GLib.source_remove(id);
    this._timeoutIds.clear();
  }

  async _updatePanel() {
    const generation = ++this._generation;
    const window = this._getTargetWindow();

    if (!window) {
      this._useFallback();
      return;
    }

    const appId = Shell.WindowTracker.get_default()
      .get_window_app(window)
      ?.get_id();
    if (appId && appId in this._colors) {
      this._applyOverride(this._colors[appId]);
      return;
    }

    if (Main.overview.visible || Main.overview.animationInProgress) return;

    try {
      const color = await this._sampleTopEdge(window, generation);

      if (generation !== this._generation || !color) return;

      const [r, g, b] = color;

      this._setLightBackground(isLight(color));
      this._applyColor(`rgba(${r}, ${g}, ${b}, ${PANEL_ALPHA})`);
    } catch (e) {
      if (generation !== this._generation) return;

      console.error(
        `[${this.uuid}] sampling failed for "${appId}": ${e.message}`,
      );
      this._useFallback();
    }
  }

  _useFallback() {
    this._applyOverride(this._colors.default ?? null);
  }

  _applyOverride(color) {
    this._applyColor(color);

    const { red, green, blue } = Main.panel
      .get_theme_node()
      .get_background_color();
    this._setLightBackground(isLight([red, green, blue]));
  }

  async _sampleTopEdge(window, generation) {
    const screenshot = this._screenshot;
    const rect = window.get_frame_rect();
    const y = rect.y + SAMPLE_Y_OFFSET;
    const points = [];

    for (const fraction of SAMPLE_X_FRACTIONS) {
      if (generation !== this._generation) throw new Error("cancelled");

      const x = Math.round(rect.x + rect.width * fraction);
      const monitor = Main.layoutManager.primaryMonitor;
      if (
        !monitor ||
        x < monitor.x ||
        x >= monitor.x + monitor.width ||
        y < monitor.y ||
        y >= monitor.y + monitor.height
      )
        continue;
      const result = await screenshot.pick_color(x, y);
      const color = Array.isArray(result) ? result[result.length - 1] : result;
      points.push([color.red, color.green, color.blue]);
    }

    return points.length > 0 ? dominantColor(points) : null;
  }

  _setLightBackground(isLight) {
    if (isLight) {
      Main.panel.add_style_class_name(LIGHT_BACKGROUND_CLASS);
      Main.panel.remove_style_class_name(DARK_BACKGROUND_CLASS);
    } else {
      Main.panel.add_style_class_name(DARK_BACKGROUND_CLASS);
      Main.panel.remove_style_class_name(LIGHT_BACKGROUND_CLASS);
    }
  }

  _applyColor(color) {
    this._style = color ? `background-color: ${color};` : this._originalStyle;
    this._setPanelStyle(this._style);
  }

  _setPanelStyle(style) {
    this._applying = true;
    try {
      Main.panel.set_style(style);
    } finally {
      this._applying = false;
    }
  }

  _enforceStyle() {
    if (this._applying) return;

    if (this._style === this._originalStyle) return;

    if (Main.overview.visible || Main.overview.animationInProgress) return;

    if (Main.panel.get_style() === this._style) return;

    this._setPanelStyle(this._style);
  }
}
