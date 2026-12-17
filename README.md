# Focus Color Panel

A GNOME Shell extension that tints the top panel to match the focused window.

![Top panel matching the Firefox window](screenshots/panel.png)

Supports GNOME Shell 49.

## Install from source

```bash
git clone https://github.com/lluanaa/focus-color-panel
cd focus-color-panel
gnome-extensions pack --force
gnome-extensions install --force focus-color-panel@lluanaa.github.io.shell-extension.zip
```

Log out and back in, then:

```bash
gnome-extensions enable focus-color-panel@lluanaa.github.io
```

## How it works

When the focus changes, the extension samples a few pixels along the top edge
of the focused window and tints the panel with the dominant color. The panel
text turns dark on light colors so it stays readable.

With multiple monitors, the panel follows the last used window on the primary
monitor.

## Configure

The panel color is automatic, so no setup is needed. To give an app a fixed
color, open the extension's settings from the **Extensions** app, choose the app
from the list and pick a color.

You can also choose the panel color for when the primary monitor has no open
window.

![Choosing a fixed color in the preferences](screenshots/preferences.png)

## Privacy

The extension reads up to 5 single pixels from the focused window, twice per
focus change, only to compute the panel color. Nothing is saved to disk or sent
over the network.

## License

GPL-2.0-or-later
