# Mr. Market

[Dashboard](https://cianmanrun.github.io/Trent/) · [Stream layout](https://cianmanrun.github.io/Trent/?stream=1)

GitHub Pages serves the dated snapshot supplied with the original local viewer. The scene is animated, but its market data and Solscan links are from the capture. No trading process runs here.

## Local viewer

Run `python server.py --open` (Python 3.9+) for the original read-only feed from mmarket.fun with snapshot fallback, or `python server.py --offline --open` to use the bundled capture. On Windows the original launchers are included.

## Publishing

`python build_pages.py` verifies the original checksums and builds the static edition in `docs/`. GitHub Pages publishes that directory from main. WebGL 2 is required for the 3D room. Other browsers get the bundled portrait.
