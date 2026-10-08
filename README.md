# Focus Color Panel

A GNOME Shell extension that tints the top panel with a color depending on the
currently focused application (e.g. pink for VS Code, purple for Firefox).

Supports GNOME Shell 49.

## Install

```bash
git clone https://github.com/lluanaa/focus-color-panel \
  ~/.local/share/gnome-shell/extensions/focus-color-panel@lluanaa.github.io
```

Log out and back in (required on Wayland for a newly installed extension), then:

```bash
gnome-extensions enable focus-color-panel@lluanaa.github.io
```

## How it works

When the focus changes, the extension samples a few pixels along the top edge
of the focused window and tints the panel with the resulting color. Light
colors switch the panel text to dark so it stays readable.

## Configure

`colors.json` holds optional **manual overrides**. Keys are lowercase window
classes (`wm_class`), values are any CSS color. An override wins over automatic
detection. The special `default` key is used when there is no focused window
or sampling fails (`null` keeps the stock panel).

```json
{
  "org.mozilla.firefox": "rgba(107, 33, 168, 0.9)",
  "default": null
}
```

Apply changes without logging out:

```bash
gnome-extensions disable focus-color-panel@lluanaa.github.io
gnome-extensions enable focus-color-panel@lluanaa.github.io
```

### Finding an app's window class

Open Looking Glass (`Alt+F2`, type `lg`, Enter), go to the **Evaluator** tab,
focus the app you want, and run:

```js
global.display.focus_window.get_wm_class()
```

## Privacy

On each focus change, the extension reads 9 individual pixels along the top
edge of the focused window (via `Shell.Screenshot.pick_color`) to compute an
average color. It never takes or stores a screenshot, writes image data to
disk, or sends anything over the network. The sampled pixels only live in
memory for the few milliseconds it takes to compute the panel color.

## Notes

- If you use Blur my Shell, disable its panel blur while testing, or use
  semi-transparent (`rgba`) colors so both effects can coexist.
- Changes to `extension.js` itself require a logout/login on Wayland.

## License

GPL-2.0-or-later
