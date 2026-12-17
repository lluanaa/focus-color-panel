import Adw from "gi://Adw";
import Gdk from "gi://Gdk";
import Gio from "gi://Gio";
import GLib from "gi://GLib";
import GObject from "gi://GObject";
import Gtk from "gi://Gtk";

import { ExtensionPreferences } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";

const NEW_APP_COLOR = "#f5a9b8";

function createColorButton(css) {
  const rgba = new Gdk.RGBA();
  rgba.parse(css);

  return new Gtk.ColorDialogButton({
    dialog: new Gtk.ColorDialog(),
    rgba,
    valign: Gtk.Align.CENTER,
  });
}

export default class FocusColorPanelPreferences extends ExtensionPreferences {
  fillPreferencesWindow(window) {
    const settings = this.getSettings();
    const colors = settings.get_value("colors").deep_unpack();
    const save = () =>
      settings.set_value("colors", new GLib.Variant("a{ss}", colors));

    const apps = Gio.AppInfo.get_all()
      .filter((app) => app.should_show())
      .sort((a, b) => a.get_display_name().localeCompare(b.get_display_name()));

    const page = new Adw.PreferencesPage();
    const appsGroup = new Adw.PreferencesGroup({
      title: "App Colors",
      description:
        "The panel follows the focused window. Pick an app to give it a fixed color instead.",
    });
    const emptyGroup = new Adw.PreferencesGroup();

    const addAppRow = (id) => {
      const app = apps.find((candidate) => candidate.get_id() === id);
      const row = new Adw.ActionRow({
        title: app?.get_display_name() ?? id,
        use_markup: false,
      });
      row.add_prefix(
        new Gtk.Image({
          gicon:
            app?.get_icon() ?? new Gio.ThemedIcon({ name: "application-x-executable" }),
          pixel_size: 32,
        }),
      );

      const colorButton = createColorButton(colors[id]);
      colorButton.connect("notify::rgba", () => {
        colors[id] = colorButton.rgba.to_string();
        save();
      });
      row.add_suffix(colorButton);

      const deleteButton = new Gtk.Button({
        icon_name: "user-trash-symbolic",
        tooltip_text: "Remove",
        valign: Gtk.Align.CENTER,
        css_classes: ["flat"],
      });
      deleteButton.connect("clicked", () => {
        delete colors[id];
        save();
        appsGroup.remove(row);
      });
      row.add_suffix(deleteButton);

      appsGroup.add(row);
    };

    const model = new Gio.ListStore({ item_type: Gio.AppInfo.$gtype });
    model.splice(0, 0, apps);

    const addRow = new Adw.ComboRow({
      title: "Add App",
      model,
      enable_search: true,
      search_match_mode: Gtk.StringFilterMatchMode.SUBSTRING,
      expression: new Gtk.ClosureExpression(
        GObject.TYPE_STRING,
        (app) => app.get_display_name(),
        null,
      ),
    });
    const addButton = new Gtk.Button({
      icon_name: "list-add-symbolic",
      tooltip_text: "Add",
      valign: Gtk.Align.CENTER,
      css_classes: ["flat"],
    });
    addButton.connect("clicked", () => {
      const id = addRow.selected_item?.get_id();
      if (!id || id in colors) return;

      colors[id] = NEW_APP_COLOR;
      save();
      addAppRow(id);
    });
    addRow.add_suffix(addButton);
    appsGroup.add(addRow);

    for (const id of Object.keys(colors)) {
      if (id !== "default") addAppRow(id);
    }

    const emptyRow = new Adw.ActionRow({
      title: "No Open Window",
      subtitle: "Panel color when the primary monitor is empty",
    });
    const emptyButton = createColorButton(colors.default ?? "transparent");
    emptyButton.connect("notify::rgba", () => {
      colors.default = emptyButton.rgba.to_string();
      save();
    });
    emptyRow.add_suffix(emptyButton);
    emptyGroup.add(emptyRow);

    page.add(appsGroup);
    page.add(emptyGroup);
    window.add(page);
  }
}
