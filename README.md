# xmmbridge tools

Small bridge tools for tools.xmmbridge.club. Plain HTML, CSS and JavaScript with no build step: Netlify serves the `public` folder as it is.

| Path | What it is |
| --- | --- |
| `public/index.html` | Home page, with one card per tool |
| `public/synrey/` | Synrey to LIN converter |
| `public/shared/` | Logo, icon and fonts used across the site |
| `netlify.toml` | Publish folder and security headers |

## Adding a tool

1. Make a folder in `public`, such as `public/my-tool/`, with its own `index.html`. Keep scripts in separate `.js` files, because the security headers block inline scripts.
2. Copy the `<li>` block in `public/index.html` and change its link, picture and text.
3. Push to a branch, check the Netlify preview, then merge to `main` to go live.

The security headers also block loading from, or sending to, other websites. A tool that needs one must add it to `netlify.toml`.

## Synrey to LIN

- `engine.js` finds the cards, auction, dealer and vulnerability in each video frame and works out the play.
- `templates.js` holds the symbol pictures it matches against.
- `app.js` runs the page: reading videos, editing hands and writing LIN.

Videos are read in the browser and never uploaded. Hands are saved in that browser only.

It was built from one portrait phone recording. Minor-suit bids, bids from the 5 level up, doubles and redoubles have only been tested on mock-ups.

## Run it locally

    python3 -m http.server -d public 8000

Then open http://localhost:8000.
