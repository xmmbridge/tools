# xmmbridge tools

Small bridge tools for tools.xmmbridge.club. Plain HTML, CSS and JavaScript with no build step: Netlify serves the `public` folder as it is.

| Path | What it is |
| --- | --- |
| `public/index.html` | Home page, with one card per tool |
| `public/synrey/` | Synrey to LIN converter |
| `public/suits/` | Suit combination solver |
| `public/trainer/` | Suit combination trainer |
| `public/daily/` | Daily Suit |
| `public/diagrams/` | Hand diagram maker |
| `public/pbn/` | PBN editor |
| `public/timer/` | Teammatch timer |
| `public/dealer/` | Hand dealer |
| `public/scorer/` | Scorer |
| `public/movements/` | Movement planner |
| `public/room/` | Phone scoring |
| `public/shared/` | Logo, icon and fonts used across the site |
| `netlify.toml` | Publish folder and security headers |

## Adding a tool

Always write the ten as T, never 10.

1. Make a folder in `public`, such as `public/my-tool/`, with its own `index.html`. Keep scripts in separate `.js` files, because the security headers block inline scripts.
2. Design for phones and PCs alike: check it at 390px and 1280px wide, and use the extra width on PC to avoid scrolling.
3. In `public/index.html`, copy a tool's `<li>` into the group it belongs to, and change its link, picture and text. Start a new group with a `<section>` when a tool fits none of them.
4. Push to a branch, check the Netlify preview, then merge to `main` to go live.

A card can also link to someone else's site, like Superlegit's BBO match viewer. Credit the maker, add ↗ and open it in a new tab.

The security headers also block loading from, or sending to, other websites. A tool that needs one must add it to `netlify.toml`.

## Synrey to LIN

- `engine.js` finds the cards, auction, dealer and vulnerability in each video frame and works out the play.
- `templates.js` holds the symbol pictures it matches against.
- `app.js` runs the page: reading videos, editing hands and writing LIN.

Videos are read in the browser and never uploaded. Hands are saved in that browser only.

It was built from one portrait phone recording. Minor-suit bids, bids from the 5 level up, doubles and redoubles have only been tested on mock-ups.

## Suit combination solver

- `solver.js` finds the best plan against best defence, for a target or for most tricks on average. The comment at the top explains the method.
- `worker.js` runs it in the background and turns plans into plays.
- `app.js` runs the page. A link such as `/suits/#AJT-432` opens that holding. Clues go on the end, as in `/suits/#AKJ32-T654;ow2;oe5;QW`: cards known in other suits (`ow`, `oe`), length in this suit (`lw`, `le`), and who has a card.
- Clues are switched off for now: set `CLUES` to true in `app.js` to bring the panel and clue links back.
- Clues only change the odds of each layout (`odds` in `solver.js`). The plans stay the same.
- **Try your own line** builds a tree of the user's plays, and `following` fills in the rest with best play. Both are checked with `node tests/explorer.js`.

Checked with `node tests/suits.js`, which plays plans against every layout and defence.

## Suit combination trainer

- `engine.js` plays one suit against the student, using `suits/solver.js`. The hidden cards depend on the student's play: a best line always makes the target and any worse line always fails. The comment at the top explains how. Check it with `node tests/trainer.js`.
- `questions.js` holds the questions, as dummy, declarer and target. `node scripts/trainer-questions.js` picks a new set of 1,200: easy, medium, hard and safety plays, 300 each.
- `table.js` is the playing table and the explanation afterwards. Daily Suit uses it too.
- After a wrong line the better card stays hidden until the player presses Give up. Then the same explanation as in Daily Suit appears.
- `app.js` runs the page. Progress (`log`, `recent`) is saved in the browser and never sent anywhere. A link such as `/trainer/#AJT2/543/2` opens that question.

The lead stays with the hand that won the last trick. The side entry button moves it, as often as the student likes.

## Daily Suit

- Four suits a day, the same for everyone, changing at midnight in Singapore. Day 1 is 2 January 2027.
- `days.js` lists 300 days and then starts again. Don't change a day that has been played. To add days, append lines. `scripts/daily-days.js` made the list; running it again changes every day.
- After a wrong line, `Explain.of(G)` in `trainer/explain.js` gives both lines in words and every layout either line wins, as plain data. `explained()` in `trainer/table.js` draws it. The layouts come from `G.rows` in `trainer/engine.js`. `literal()` there decides what the student's line would do in the other layouts.
- `docs/suit-explanations.md` tells another app how to use the same explanation.
- `trainer/plan.js` turns the solver's plan for the whole suit into words, one step a trick.
- How everyone did: when a day is finished, `everyone.js` sends the day, the four scores and a random id to the database, and gets back the averages. `database/daily.sql` is all of it, in the same Supabase project as Phone scoring; check changes with `database/test_daily.py`. Only days played on their own day count, once per browser. Without the database the page works as before.
- `daily.js` works out dates, points, levels and streaks. Check it with `node tests/daily.js`.
- Every card played is saved in the browser, so a half-played suit carries on after a reload. Changing `trainer/engine.js` can make an old result play back differently.

## Hand diagram maker

- `formats.js` reads and writes PBN, LIN and BBO hand links.
- `reader.js` reads printed diagrams from pictures, using the small character model in `model.js`. Synrey replay screens go to the converter's engine instead.
- `draw.js` draws the diagram. To change the house style, edit the sizes and colours there.
- `app.js` runs the page. Style choices are saved in the browser.

## PBN editor

- `pbn.js` cuts a file into boards and tags but keeps every character, so only edited parts change. Keep it that way: check with `node tests/pbn.js`.
- `extras.js` handles card play, turning boards and LIN files. Check it with `node tests/extras.js`.
- Diagram pictures use `diagrams/draw.js` and its saved style, so they match the Hand diagram maker.
- `app.js` runs the page. It uses `diagrams/formats.js` to work out declarer from the auction.
- `dd-worker.js` runs the double-dummy solver in the background. `dds.js` (also used by the hand dealer) is the npm package `bridge-dds` 1.4.0, bundled with esbuild (Apache License 2.0). It needs `'wasm-unsafe-eval'` in the security headers.
- Changing a hand removes stored double-dummy results, because they belong to the old cards.

## Teammatch timer

- `progress.js` turns a Bridgemate `.bws` file into results per table, and works out the lights. Check it with `node tests/timer.js`.
- `mdb.js` opens the file, which is a Microsoft Access database. It is the npm package `mdb-reader` 4.0.0, bundled with esbuild. Licences are in `mdb-LICENSES.txt`.
- `app.js` runs the page. It re-reads the file every 3 seconds, which needs Chrome or Edge on a computer. Other browsers get a plain timer.

The scorer's Open timer button leaves the session's title, boards, folder and file name in the timer's own browser database, then opens `/timer/#scorer`. The file is allowed not to exist yet.

Times one round. Never commit a real `.bws` file, because it holds players' names.

## Hand dealer

- `deal.js` deals, checks themes, picks the contract a hand is judged on, scores difficulty, and writes PBN and zip files. Check it with `node tests/dealer.js`. Random numbers come from the browser's secure source.
- `worker.js` makes one board at a time in the background, using the solver in `pbn/dds.js` when needed.
- `app.js` runs the page. Settings and saved themes stay in the browser.

Difficulty is a rough guide: game from 24 points, slam from 32. It plays each hand out double dummy and counts how often the side that can succeed has to avoid the textbook card or choose from few good ones. The limits are in `levelOf`.

## Scorer

Scores one to four tables for one round, with Bridgemate or by hand, and hands the games to the results site. Nobody moves. Scores can be compared as teams (tables 1 and 2, then 3 and 4), matchpoints or cross-IMPs, and the choice can change at any time.

- `score.js` holds the rules: scoring, reading a `.bws` file, the member sheet, and the results site's format. Check it with `node tests/scorer.js`.
- `app.js` runs the page. It writes `xmmbridge-session.json` into a folder the scorer chooses, then reads `scores-<id>.bws` from it every 3 seconds. That needs Chrome or Edge on the scoring PC.
- The current session is saved in the browser as it changes. New session moves it to Recent sessions, which keeps the last ten.
- `start-bridgemate.cmd` is the Windows helper, kept in the same folder. It turns the session file into the `.bws` file and opens it in Bridgemate Control Software. Browsers can't do either. It must keep Windows line endings and plain ASCII text.
- Member names come from a Google Sheet whose link is typed into the page and kept in that browser. Only columns A to C are fetched. Never put the link in this repo.
- Upload shows the results site's `/scorer-upload` page (repo `bridge-results`) in a box, which asks for its own password and saves the games. Each one also carries `metadata.Session`, our own record of every table's scores, and `metadata.ScorerId`, so uploading again updates the same game. No keys are kept here.

Never commit a member list, or a real session or `.bws` file, because they hold members' names.

## Movement engine

`public/shared/movement.js` works out who sits where, against whom and with which boards, for 2 to 4 tables of pairs or teams. The movement planner (`public/movements/`) is the first page to use it, and only asks, explains and prints. Everything that needs movements should use it, and none should work out its own.

- `plan` makes a movement, `check` tests one from scratch, `options` lists those that fit the time, and `guide` and `atTable` give one pair's or one table's rounds.
- It knows only pair and table numbers. Names and scores belong to whatever uses it.
- To add a size, add an entry to `everyone`, `mitchell` or `teams`, and its number to `sizes` in `tests/movement.js`.

Check it with `node tests/movement.js`.

## Phone scoring

Players join with a code and use their phones as score sheets. A host opens a room from the movement planner.

- Phones belong to pairs, because the players at a table change every round.
- `database/rooms.sql` is the whole database: its tables, and the `room_` functions that are the only way in. It decides who may see what. A pair gets the hands of a round only after every table has finished it, so never send hands to a phone and hide them there.
- To change the database, load the file into a local Postgres, run `database/test_rooms.py`, then apply the change to the Supabase project `xmmbridge-tools`. `rooms-daily.sql` is the nightly clean-up there.
- A 6-digit host PIN, shown when the room opens, lets the host carry on from another device. The first device keeps working.
- A host can link the member list (a Google Sheet, shared with the scorer through the browser). Numbers and names go to the room, and a phone can look up one name at a time. Never put the sheet's link or any member in this repo.
- The key in `link.js` is meant to be public. Never put a secret key in this repo.
- The host can ask for the auction too. The bidding box uses the rules in `public/diagrams/formats.js`. The database keeps an auction only if it is legal and ends in the score's contract, and a bad one never stops a score. Auctions are written from the dealer, like `1D P 1S X P P P`.
- A database that was set up before auctions needs `database/2027-01-auctions.sql` once. Run it before the page goes live.
- `guide.js` holds the host's and players' guides, at `/room/#host-guide` and `/room/#player-guide`. If you rename a button, change it there too. The test checks.
- `rules.js` works out the standings and the results site's format. Check it with `node tests/room.js`.
- Rooms are deleted after 3 days. Results to keep go to the results site, through the same upload box as the scorer.
- `qrcode.js` is qrcode-generator 2.0.4 by Kazuhiko Arase, under the MIT licence.

## Run it locally

    python3 -m http.server -d public 8000

Then open http://localhost:8000.
