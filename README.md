# Toly & Trent

[Open the desk](https://cianmanrun.github.io/Trent/)

An independent parody with a continuously animated original Y2K arcade cast, a separate static portrait and fictional dialogue. This is a browser-only preview. It does not measure real people or Discord activity, connect a wallet, execute trades, lock tokens, or report live market statistics. The contract and social handle are pending.

## Try it

Serve the published directory with `python -m http.server 8080 --directory docs` and visit http://localhost:8080/. No dependencies are needed for the frontend.

- Pump or dump the price index, or trigger a test buy. No RPC requests are made.
- Select a marker or event to replay its desk reaction. Replay does not affect the counters.
- One sandbox minute per step, starting at index 100. At least 5% absolute close-to-open movement triggers one F-bomb. Rage equals the absolute percentage move times ten rounded to an integer, capped at 100. The window contains 60 candles.
- The Transactions view is reserved for verified fee claims, buybacks and locks. No example transactions enter that view.
- The portrait is a static WebP with an independent price replay widget. Click its small chart to pause or resume. The default 3D arcade uses WebGL 2 and honors reduced motion. The pause/play button controls the characters. A silent loop of the original cast loads on devices without WebGL 2. Only the 3D renderer responds to pointer movement and actions with poses. The last view preference is stored locally. Neither view adds sandbox events on its own.

## Source

GitHub Pages serves only `docs/` on main. The previous imported site outside that directory is retained as provenance. Do not serve the repository root as the new site. The preview uses `docs/toly-trent.webp`, `docs/main.js`, `docs/index.html` and `docs/style.css`. The view switch and price replay live in `docs/desk.js`. The arcade imports `docs/office.js` on demand. The original characters and articulated props are modeled in `docs/cast.js` and `docs/props.js`.

Before launch, wire a verified data source to the correct mint and replace the sandbox with confirmed candle and transaction records. Setting the header fields alone does not activate a market maker.
