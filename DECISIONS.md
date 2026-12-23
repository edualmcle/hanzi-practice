# Decisions

Choices made while building the first version, and why.

**Our own stroke checker, not the Hanzi Writer quiz.** The quiz mode accepts or rejects one stroke at a time and replaces it with a perfect one. Explaining a mistake needs the whole character: which stroke is missing, what came too early, which part sits too low. The app uses only the stroke data and does its own animation, so the library itself is not included.

**How the checker works.** It finds the size, placement and slant that best fit the writing to the model, so those are never counted as mistakes. It pairs each written stroke with a model stroke, then looks at what is left over, out of sequence, reversed or out of place. When the pairing is poor, it says so instead of guessing.

**Look-alikes are compared directly.** For groups such as 土/士 and 己/已, the writing is also matched against the neighbour. If the neighbour fits better, the hint names it.

**Hints during tracing and guided writing accept or decline each stroke.** A declined stroke stays on the page, faded, until it is written again. From memory, nothing is said until **Check**.

**Simplified and traditional have separate schedules**, because knowing 学 does not mean knowing 學. Words with the same form in both share one.

**HSK lists.** The starter lists use the older four-level split (HSK 2.0, levels 1 to 4, about 1,200 words), which covers beginner and intermediate and is the most widely used in textbooks. The dictionary's first meaning is not always the one taught, so readings and meanings of 185 common words were corrected by hand (`scripts/word-overrides.json`).

**Spaced repetition** is a small variant of SM-2, with four answers. A word counts as learned once its interval reaches a week.

**Characters are drawn from the stroke data** wherever shape matters, so they always match the handwritten style she is taught, whatever fonts the iPad has.

**Hosting.** GitHub Pages: free, HTTPS, no server to maintain.

## Measurements

All with a simulated writer (`tests/writer.ts`), which distorts the model strokes of the 1,492 starter characters. **These are not results from real handwriting**, which is messier and will give lower figures.

| Correct writing, normal strictness | Characters given any hint | Given a wrong structural hint |
|---|---|---|
| Tidy | 0.1% | 0% |
| Ordinary | 2.7% | 0% |
| Sloppy | 24.5%, mostly placement and length | 0.2% |

| Deliberate mistake in tidy writing | Right hint for the right stroke |
|---|---|
| Missing, extra or reversed stroke | 100% |
| Wrong order | 99.9% |
| Stroke too short | 99.8% |
| Hook left out | 99.2% |
| Stroke in the wrong place | 95.2% |
| Two strokes joined | 93.8% |

己 and 已 are the hardest pair: the app notices the mix-up in roughly 75 to 90% of samples.
