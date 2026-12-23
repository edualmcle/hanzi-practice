# Hanzi Practice

An iPad app for revising written Chinese with an Apple Pencil. It shows the pinyin and meaning, you write the word by hand, and it tells you what to improve: "Write the horizontal stroke before the vertical stroke", "The left part sits too low", "This looks more like 士. In 土, the bottom line is the longer one."

**Open it here: https://edualmcle.github.io/hanzi-practice/**

It is free, needs no account, and works without internet after the first visit. Everything you write stays on your device.

## Install it on an iPad

1. Open the link above in **Safari**.
2. Tap the **Share** button, then **Add to Home Screen**, then **Add**.
3. Open **Hanzi** from the Home Screen once while you are online. After that it works offline.

Always open it from the Home Screen. Progress saved there is separate from the Safari tab, and Safari may clear data for sites you have not opened for a while.

It is built for iPadOS 15 and later, and any Apple Pencil. A finger works too.

## Use it

**Start today's revision** is all you need each day. New words go through three steps:

| Step | What you see | When hints appear |
|---|---|---|
| Trace | The pale character, to write over | After each stroke |
| Guided | An empty square | After each stroke |
| From memory | An empty square | When you tap **Check** |

- **Hint** helps in steps: the number of strokes, then where the next one starts, then the whole stroke.
- After writing, tap a hint to see it on your writing. Your stroke gets an orange halo, and the correct one is drawn in blue.
- **Watch strokes** plays the character in the right order.
- At the end, say how well you knew the word. The app suggests an answer. Difficult words come back sooner.

**Word lists** has starter lists for HSK 1 to 4. **New list** lets you type or paste words from your course. Pinyin and meaning are looked up for you.

**Settings** has simplified or traditional characters, how strict the checking is, left- or right-handed layout, and the number of new words per day.

**Back up now and then:** Settings, then **Save a backup**. Progress exists only on the iPad.

### If something is not right

| Problem | Try this |
|---|---|
| The palm leaves marks | Settings, Write with, **Pencil only** |
| A finger no longer writes | Settings, Write with, **Pencil or finger**. Touch is ignored once a Pencil has been used |
| Hints are too fussy, or too lenient | Settings, Checking |
| There is no **Listen** button | Add a Chinese voice in the iPad's Settings, under Accessibility, in the spoken content or read and speak section |

## Good to know

- **Stroke order follows the mainland Chinese standard, for traditional characters too.** Taiwan's standard differs for some characters: 花 has 7 strokes here and 8 in Taiwan. If your course uses the Taiwan standard, follow your course.
- The app checks printed-style writing (楷书). It will object to cursive shortcuts.
- See [what has and has not been tested](docs/IPAD-CHECKLIST.md) and [the decisions behind the app](DECISIONS.md).

## For developers

Requires Node.js 22 or later.

```bash
npm install
npm run dev      # start locally
npm test         # run the tests
npm run build    # build into dist/
```

Pushing to `main` runs the tests and publishes to GitHub Pages.

| Path | Contents |
|---|---|
| `src/checker/` | The stroke checker. No interface code; `check.ts` is the entry point |
| `src/checker/config.ts` | Every strictness threshold |
| `src/ui/` | Screens; `pad.ts` handles the Pencil and palm |
| `data/` | Word lists and look-alike groups |
| `scripts/` | Data import, data build and offline support |
| `tests/writer.ts` | The simulated writer used to test the checker |

## Licences

The code is under the [MIT License](LICENSE). The data is not:

- **Stroke data:** [Make Me a Hanzi](https://github.com/skishore/makemeahanzi) through [hanzi-writer-data](https://github.com/chanind/hanzi-writer-data), derived from Arphic fonts, under the Arphic Public License.
- **Word lists:** [Complete HSK Vocabulary](https://github.com/drkameleon/complete-hsk-vocabulary), MIT.
- **Definitions:** [CC-CEDICT](https://cc-cedict.org), CC BY-SA 4.0. This also covers `data/hsk.json` and `data/lookup.json`.

Full notices are in [public/LICENSES.txt](public/LICENSES.txt).
