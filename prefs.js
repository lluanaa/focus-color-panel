import Adw from "gi://Adw";
import Gtk from "gi://Gtk";
import GLib from "gi://GLib";

import { ExtensionPreferences } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";

export default class FocusColorPanelPreferences extends ExtensionPreferences {
  fillPreferencesWindow(window) {
    const page = new Adw.PreferencesPage();
    const group = new Adw.PreferencesGroup({ title: "Colors" });
    const addGroup = new Adw.PreferencesGroup({ title: "Add Override" });

    const settings = this.getSettings();
    const colors = settings.get_value("colors").deep_unpack();

    const newAppEntry = new Gtk.Entry({ placeholder_text: "wm_class" });
    const newColorEntry = new Gtk.Entry({ placeholder_text: "color" });
    const addButton = new Gtk.Button({ label: "Add" });

    const addRowBox = new Gtk.Box({
      orientation: Gtk.Orientation.HORIZONTAL,
      spacing: 6,
    });
    addRowBox.append(newAppEntry);
    addRowBox.append(newColorEntry);
    addRowBox.append(addButton);

    addGroup.add(addRowBox);

    addButton.connect("clicked", () => {
      const wmClass = newAppEntry.text.trim();
      const color = newColorEntry.text.trim();
      if (!wmClass || !color) return;

      colors[wmClass] = color;
      settings.set_value("colors", new GLib.Variant("a{ss}", colors));

      addRow(wmClass, color);

      newAppEntry.text = "";
      newColorEntry.text = "";
    });

    const addRow = (wmClass, color) => {
      const row = new Adw.EntryRow({
        title: wmClass,
        text: color,
        show_apply_button: true,
      });
      group.add(row);

      const deleteButton = Gtk.Button.new_from_icon_name("user-trash-symbolic");
      deleteButton.add_css_class("flat");
      deleteButton.add_css_class("circular");
      deleteButton.add_css_class("destructive-action");

      row.add_suffix(deleteButton);

      row.connect("apply", () => {
        colors[wmClass] = row.text;
        settings.set_value("colors", new GLib.Variant("a{ss}", colors));
      });

      deleteButton.connect("clicked", () => {
        delete colors[wmClass];
        settings.set_value("colors", new GLib.Variant("a{ss}", colors));
        group.remove(row);
      });
    };

    for (const [wmClass, color] of Object.entries(colors)) {
      addRow(wmClass, color);
    }

    page.add(group);
    page.add(addGroup);
    window.add(page);
  }
}
