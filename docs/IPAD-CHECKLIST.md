# iPad checklist

The app was tested at iPad size on a Mac with simulated Pencil and touch events: fully in a Chromium browser, including offline use, and for one writing exercise in WebKit, the engine behind Safari. It has **not** been tested on a real iPad or with a real Apple Pencil, and offline use has not been tested in Safari. These checks take about ten minutes.

## Writing

- [ ] The line follows the Pencil closely, without gaps or a noticeable delay.
- [ ] Pressing harder gives a thicker line.
- [ ] Resting the palm on the screen while writing leaves no marks and does not interrupt a stroke.
- [ ] Writing never scrolls or zooms the page, selects text, or turns into typed text.
- [ ] Quick dots and short strokes are all registered.
- [ ] Turning the iPad keeps the writing in place.

## Hints

- [ ] Ten characters she knows well, written normally from memory, get few or no hints. If not, note the character and the hint, and try **Relaxed**.
- [ ] A deliberate wrong order, a missing stroke and a reversed stroke each get the right hint.
- [ ] The stroke order matches her course, especially for traditional characters.

## App

- [ ] After adding it to the Home Screen and opening it once, it starts in Airplane Mode.
- [ ] Progress is still there after closing and reopening it.
- [ ] **Listen** speaks Mandarin, or the button is absent.
- [ ] **Save a backup** produces a file, and **Restore a backup** reads it.

## For her to check

The meanings and pinyin of common words were adjusted by hand. If one looks wrong, it can be corrected in `scripts/word-overrides.json`.
