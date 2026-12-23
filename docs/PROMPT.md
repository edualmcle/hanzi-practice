# Build prompt: Chinese handwriting practice app

Edit the answers in section 1, then give this whole file to Claude Code.
Every answer already has a default, so change only what is wrong.

---

## 1. About the learner (edit this part)

| Question | Answer |
|---|---|
| Simplified or traditional characters? | Both |
| Current level | Beginner (HSK 1) and intermediate |
| Textbook or course she follows | None: use HSK 1 words |
| Her own word list, if she has one | None yet: she can add words in the app |
| iPad model and iPadOS version | Make accessible for any iPadOs that is currently still used |
| Apple Pencil model | make accessible for any type |
| Language for menus, hints and translations | English |
| Typical revision session | arbitrary |
| What she finds hardest | Unknown: treat stroke order, proportions and recall as equally important |
| App name | Hanzi Practice |

## 2. What to build

Build an iPad app a learner can use to revise written Mandarin with an Apple Pencil. The app shows her a word, she writes it by hand, and it gives her specific, useful hints about how to improve her writing.

What matters most is the quality of the hints. "Stroke 3 should go left to right" helps her; "Wrong, try again" or a bare score does not. When time is short, improve the hints before adding features.

The app always knows which character she is trying to write. It therefore needs to compare her strokes with a known model, not recognise arbitrary handwriting.

## 3. How a practice session works

1. She opens the app and taps one button to start today's revision.
2. She sees the pinyin and the meaning, but not the character.
3. She writes it in a large square with practice guide lines, one square per character.
4. She gets feedback (section 4), then can retry, watch the stroke animation, or continue.
5. The session ends with a short summary of what went well and which characters to revisit.

Three levels of support, chosen by her or suggested by the app:

- **Trace:** the character is faintly visible, and she writes over it.
- **Guided:** the square is empty, and hints appear after each stroke.
- **From memory:** the square is empty, and feedback comes only when she says she is finished.

A "Hint" button gives help in steps: first the number of strokes, then where the next stroke starts, then the full next stroke.

## 4. The hints

Check each of these, comparing her strokes with the reference strokes:

| Check | Example hint |
|---|---|
| Missing or extra strokes | "One stroke is missing: the dot at the top right." |
| Stroke order | "Write the horizontal stroke before the vertical one." |
| Stroke direction | "Right stroke, but draw it from top to bottom." |
| Stroke shape | "This stroke needs a small hook at the end." |
| Position | "The left part sits too low." |
| Length and proportion | "Make the bottom horizontal line longer than the top one." |

Rules for hints:

- Show at most two hints per attempt, most important first. Structural mistakes (missing strokes, order, direction) come before appearance (position, proportion).
- Point to the problem on the canvas: highlight her stroke and show the correct one next to or beneath it.
- Always keep her original ink visible. Do not silently replace it with a perfect stroke.
- Accept natural handwriting. Overall size, a small offset and slight slant are not mistakes.
- If the app is unsure which stroke she meant, say something more general rather than a confident wrong hint.
- Say what was good when something was good, without exaggerating.
- Keep strictness thresholds in one file, and give her a relaxed / normal / strict setting.

Do the checking with ordinary geometry code on the device. Do not use an AI service for it: hints must be instant, consistent, free and available offline.

## 5. Revision features

- **Spaced repetition:** characters she struggles with return sooner. Use a simple, established algorithm. Suggest a rating from her attempt, and let her override it.
- **Word lists:** a starter list for the level in section 1, plus lists she creates by typing or pasting words. Tell her clearly if a character has no stroke data.
- **Progress:** characters learned, characters due, and her most frequent kinds of mistake.
- **Sound:** play the pronunciation using the device's built-in Chinese voice. If there is none, hide the button.
- **Backup:** export and import her lists and progress as a file.

## 6. Technical direction

Build an installable web app (PWA) that she opens in Safari and adds to her Home Screen. The reason is that it needs no Xcode, App Store or paid Apple developer account. If testing shows that the Pencil experience in Safari is not good enough, do not switch to a native app: finish the web version as well as possible and tell me in the morning.

- **Stack:** TypeScript, Vite, and a light UI framework or none. No backend and no accounts.
- **Drawing:** HTML canvas with Pointer Events. Use pressure for line width. Ignore touch input on the canvas while the Pencil is in use, so a resting palm leaves no marks. Prevent page scrolling, zooming, text selection and Scribble from interfering. Use coalesced events only if the browser supports them.
- **Stroke data:** Make Me a Hanzi or `hanzi-writer-data`, which contain the stroke outlines and centre lines in order. Check how their coordinate system maps to the screen; the vertical axis is flipped.
- **Hanzi Writer library:** fine for stroke animations. Check whether its quiz mode is detailed enough before relying on it for feedback. I expect the checks in section 4 will need our own code.
- **Offline:** everything needed for practice works without internet after the first visit.
- **Storage:** save progress on the device in IndexedDB. No analytics or tracking.
- **Licences:** the stroke data, dictionary data and library code have different licences. Verify each one and include the required notices in the repository and in an "About" screen.

Keep the stroke-checking code separate from the interface, so it can be tested on its own.

## 7. Design

- Designed for iPad in landscape and portrait, usable by a left- or right-handed writer.
- The writing square is the largest thing on the screen. Large buttons, few words, no clutter.
- Calm and encouraging: no lives, no guilt about missed days, no pop-ups.
- Do not rely on red and green alone to show right and wrong.
- Use a font suited to the character set in section 1, so that shapes match what she is taught.

## 8. Order of work

Work in these stages without waiting for me between them. Test each one before starting the next.

1. **Writing test:** one character on the canvas, with good Pencil ink and palm handling. This is the riskiest part, so it comes first.
2. **Hints:** the checks in section 4, working on about 20 varied characters.
3. **Practice session:** the three support levels, step-by-step hints and stroke animations.
4. **Revision:** word lists, spaced repetition, progress and backup.
5. **Finish:** offline use, Home Screen installation, licence notices and a short README.

## 9. How to know it works

- Automated tests cover the stroke checker with: a correct character, wrong order, reversed stroke, missing stroke, extra stroke, badly placed stroke, and a correct character written smaller and off-centre.
- Include look-alike characters, where small differences matter: 土 / 士, 未 / 末, 人 / 入, 己 / 已.
- The reference strokes for every starter character pass their own check with no hints.
- Hints appear with no noticeable delay after a stroke.
- You have run the app in a browser and looked at it, not only run the tests.
- Say plainly what you could not verify. Real Pencil feel and palm handling can only be confirmed on the iPad, so give me a short checklist for that.

## 10. Not in the first version

Accounts, syncing between devices, social features, free-form handwriting recognition, speaking practice, grammar lessons, App Store release.

## 11. Working together

- Work independently overnight. I cannot answer questions until morning, so choose sensibly, keep going, and record each notable decision in `DECISIONS.md`.
- If something is blocked, finish everything that does not depend on it and tell me in the morning exactly what is left.
- By morning, deliver a fully working first version in a public GitHub repository, with a README that explains how to install and use it.
- I may not know Chinese. Do not ask me to judge whether a character is correct; use the reference data, and list anything the learner should check.
- Commit after each working stage with a clear message.
- Never put private information (email addresses, details about the learner, local file paths, keys) in the repository.
