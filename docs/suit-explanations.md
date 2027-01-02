# Explaining a wrong line in a suit combination

A guide for adding the "why" explanation to another app, such as the homework app (`xmmbridge/bridge-learn`). It is already used by Daily Suit and the suit combination trainer on tools.xmmbridge.club.

Written for the Claude that works on that app. Read it all before changing anything, and follow that app's own rules on branches and pushing.

## What the student sees

After a wrong line, in this order:

1. Every card that cost something, the better card each time, and what it cost.
2. Two boxes: the chance of their line and of the best line.
3. **Your line, step by step**: what they played, trick by trick, then when that line wins. Closed by default.
4. **The best line, step by step**: the whole plan, including what to do if a finesse loses or someone shows out, then when it wins. Closed by default.
5. **Why the best line is better**: one sentence that compares how many layouts each line catches, with the chances.
6. One table of every layout that either line wins, with the two lines side by side.

The point is why the right answer is right, not only what it is.

## When to show it

- **Never while the student can still try again.** Before that, show only "Not the best line" and, if wanted, the two chances.
- Show it when the student gives up, or when there are no tries left that matter.
- A suit solved on a later try can show it too, built from the earlier wrong game. Keep that game object.
- Giving up does not change the marks. In the homework app a suit is worth 1 mark on the first try, 0.5 on the second and 0 after that.

## Files to copy

Plain scripts with no libraries and no page code. Load them in this order.

| File | Gives | Job |
|---|---|---|
| `solver.js` | `Suit` | Exact odds and plans for a suit |
| `engine.js` | `Trainer` | Plays the defenders and finds the first mistake |
| `plan.js` | `Plan` | Puts a whole plan into words |
| `explain.js` | `Explain` | Builds the explanation as data |

Take all four together, even if the app already has a `solver.js` or `engine.js`. Older copies of `engine.js` don't keep what the explanation needs (`G.rows`, `G.ideal`, `G.led`). If the app's copies have been changed, compare them first and carry those changes over.

With a module bundler, leave the code alone and add imports at the top and an export at the bottom:

| File | Add at the top | Add at the bottom |
|---|---|---|
| `solver.js` | nothing | `export { Suit };` |
| `engine.js` | `import { Suit } from './solver.js';` | `export { Trainer };` |
| `plan.js` | `import { Suit } from './solver.js';` | `export { Plan };` |
| `explain.js` | `import { Plan } from './plan.js';` | `export { Explain };` |

## Using it

```js
const G = Trainer.game('AJT765', 'Q432', 6);  // dummy, declarer, tricks needed
G.cross();           // optional: move the lead to the other hand with a side entry
G.lead('Q');         // lead from the hand on lead (G.turn). Returns second hand's card, '' if it shows out
G.follow('A');       // the partner's card, '' if that hand has none. Returns the finished trick
// ... until G.over is 'made' or 'failed'

if (G.mistake && gaveUp) {
  const x = Explain.of(G);   // null if there was no mistake or the suit isn't over
}
```

- A right line always makes the target, and a wrong one always fails, so `!G.mistake` means right.
- `Trainer.game` takes a fourth value, a random function. Pass a seeded one if a reload must meet the same cards. Save the cards played and play them again into a new game to get `G` back. Saving the explanation itself isn't needed.
- It's quick enough to run on the page when the student gives up. No server is needed.

## What `Explain.of(G)` returns

A real result, for AJT765 opposite Q432 needing all 6, where the student led the Q and went up with the A:

```json
{
  "mistakes": [
    {"trick": 1, "cost": 0.24, "text": "On trick 1, you played the A from dummy. Better: play the 5."}
  ],
  "yours": {
    "p": 0.26,
    "steps": [
      "You led the Q from your hand and played the A from dummy. The A won.",
      "Then you led the J from dummy and played the 4 from your hand. West won with the K, and East showed out."
    ],
    "when": "This line wins 26% of the time: whenever the K is alone in one hand."
  },
  "best": {
    "p": 0.5,
    "steps": [
      "Lead the Q from your hand and let it run. If West plays the K, play the A instead.",
      "If the K appears, cash the J. If East shows out and the K hasn’t appeared, lead low from your hand and finesse the J. Otherwise, cash the A.",
      "Cash your winners."
    ],
    "when": "This line wins 50% of the time: whenever West has the K."
  },
  "why": "The best line catches 3 layouts (50%), while your line catches 2 layouts (26%).",
  "rows": [
    {"west": "K x", "east": "x", "p": 0.26, "yours": false, "best": true, "kind": "best", "met": true},
    {"west": "K x x", "east": "–", "p": 0.11, "yours": false, "best": true, "kind": "best", "met": false},
    {"west": "x x", "east": "K", "p": 0.13, "yours": true, "best": false, "kind": "yours", "met": false},
    {"west": "K", "east": "x x", "p": 0.13, "yours": true, "best": true, "kind": "both", "met": false}
  ],
  "neither": 0.37
}
```

- `p` is a chance from 0 to 1. Use `Explain.percent(p)` to show it, so every number on the page rounds the same way.
- `mistakes` is in the order played, with at least one entry. The costs add up to the gap between `best.p` and `yours.p`. With one mistake, show the sentence alone. With more, show a list with "Cost: 2.4%" after each.
- `steps` are full sentences. Show them as a numbered list.
- `why` is the full sentence for the top of the comparison. A "layout" here is one row of the table.
- `rows` are in the order to show: only the best line, only theirs, then both. Don't sort or cut them. There can be up to 48.
- `met` marks the layout the student was up against.
- `neither` is the chance that both lines lose.

## Showing it

- **Table columns:** West, East, Your line, Best line. Put the row's chance under each line that wins it, and a dash under one that doesn't. The bottom row is the total, which must equal `yours.p` and `best.p`.
- **Colours:** green for `kind: 'best'`, yellow for `'yours'`, plain for `'both'`. The dashes say the same thing, so colour is never the only sign. Use the app's own colours and check both light and dark mode.
- **Marked row:** `◂` after West's cards, with a line under the table saying what it means.
- **Under the table:** "Neither line wins the other 37%. ◂ is the layout you met. Your line is the cards you played, carried over to the other layouts. Where they don't settle it, best play is assumed." Leave out the first sentence when `neither` is 0.
- **Folding parts:** `<details>` with no `open`, so both start closed.
- Write the ten as T, never 10.
- It must work at 360 px wide. Let long holdings such as `(K or Q) x x` wrap, and keep the percentages on one line.
- Put text on the page as text, not as HTML.

## Words to keep

- "whenever" means every layout of that kind is in the list. "Each time" means they share it, but other layouts do too. Don't swap them.
- "Most often" in the best line means there are rarer cases it doesn't list.
- **How the student's line is judged.** It is the cards they played, carried over to every layout where things had gone the same way. So cashing the A and K and then leading low from Q93 doesn't get credit for the 3-3 breaks. Best play is assumed only where:
  - the tricks left were certain
  - an earlier trick was won by the other side
  - second hand goes in with something higher
  - the card was right for what the student had seen at the table, such as a defender showing out
- Don't ask an AI to rewrite these sentences when the page runs. They come from the solver, and a rewrite can make them wrong.

If a sentence reads badly, fix it in `plan.js` or `explain.js` in `xmmbridge/tools` and copy the file across, so all three places stay the same.

## Checking it

1. Run `node test.js` in the folder with the four files. It should end with "All good".
2. Play AJT765 opposite Q432 for 6 tricks, leading the Q and playing the A when West plays low. The chances should be 26% and 50%. If West covers with the K, the A is right, so start again.
3. Get a suit wrong and choose to try again. Nothing should give the answer away.
4. Give up. The table's totals should match the two boxes.
5. Look at it on a phone, in light and dark mode.
6. Check that giving up hasn't changed the marks or the count of tries.
