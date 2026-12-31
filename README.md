# Toly & Trent | MM

Independent parody and Solana market observer. The deployed application is in docs/. The historical source snapshot outside docs/ is not the production application. Do not run legacy build_pages.py over the site.

## Run

Use Node 22+ for `npm test`. The site and observer have no build step or npm runtime dependencies. Serve the site with `python -m http.server 8080 --directory docs`. Pages serves main /docs.

## Market publication

The separate oracle branch stores config.json and feed.json. An authenticated operator with GitHub CLI and Python (solders 0.27.1) can run `python ops/publish.py --check MINT` and then `python ops/publish.py MINT`. Use `--x HANDLE` for the social account. Publication checks the mainnet cluster, initialized mint, token program, supply and Pump bonding curve. It refuses silent mint replacement and uses a GitHub blob SHA to detect conflicts. It publishes no trading instructions. No wallet material belongs on GitHub.

Visible prelaunch tabs keep a renewable 42-second long poll open. The isolated Supabase function returns only a revision and commit hash. The browser fetches the actual settings from that immutable commit in this repository, verifies the revision, then starts market, wallet and fee reads in parallel. Branch and Contents reads remain independent fallbacks. A closed minute and an indexed market are required for the first candle. No guaranteed propagation time.

## Launch notification operations

For an existing installation, use an authenticated Supabase CLI with db query support, in addition to gh. Set SUPABASE_CLI to the absolute executable path to skip npx startup. Run the check and publish commands above. A successful GitHub write triggers the observer via push. If notification fails, run `python ops/notify_launch.py` to mirror the latest config commit without rewriting the journal. Only a higher revision or an identical retry can update the pointer. A publication never enables signing or spending.

For a new installation, create the isolated table once with ops/trent-config.sql, deploy only trent-head with JWT verification disabled for public GET, then run the notification command. Set the matching project ref in ops/notify_launch.py and endpoint in docs/launch.js. The function uses the runtime anonymous key and table SELECT only. It has no client-controlled database query. Keep CLI credentials out of the repository. Shared service quotas and downtime can affect notification. After activation the long poll stops. To disable it, remove only this function and the isolated table. The GitHub fallback continues to operate.

The fee scan skips pre-mint vault history only after checking a finalized SPL mint initialization for this exact mint. A missing proof keeps the full configured scan window. Never infer total earnings from an intermediate page.

## Observations

The browser discovers the most active indexed base-token market. It rejects mismatched mints and incomplete or zero-volume candles. Each qualifying closed minute contributes one event. A +/-5% move triggers the character, not a purchase. Market data is reported by GeckoTerminal, not independently audited tick data.

The Transactions desk checks finalized Solana transactions against a pinned reserve. Direct transfers are funding, not evidence of creator earnings. The dashboard shows gross Pump distribution events. The execution budget uses the smaller of each verified payout and the net SOL increase after fees. A buy requires a recognized Pump purchase, wallet signature, native debit and matching token gain. SOL debit can include rent. A burn requires a successful SPL Token or Token-2022 Burn or BurnChecked instruction with the pinned mint, reserve signature and authority, and matching debits on the source accounts. Unknown instructions are excluded. This report is not a complete wallet tax statement.

The public observer refreshes the archive on workflow dispatch and a best-effort five-minute schedule. To run once, check out oracle separately and run `node ops/collect.mjs PATH_TO_ORACLE`. Configure SOLANA_RPC privately in the observer environment for dedicated capacity. Never add secrets to docs/ or the public journal. The open dashboard also refreshes the wallet directly. Always inspect timestamps and transaction links before making decisions.


## TTMM single reserve

Issuer **6fPQCxC9Q4hy2pHJCupRbKfvqnymwftsCzvQqw4UPr2o** signs creation only. Assign exactly 100% to **2tUCxbL6RPZUtuxaRBjRQLSD6ETHq3mNoW2WFMY3bx6r** via Pump fee sharing. Verify the recipient's independent recovery backup first. Never use a program-derived vault as the beneficiary. This configuration expects a finalized SOL pair and a locked one-shareholder split. Do not publish another mint or use the old Trent wallet.

## Local operation

Install locked packages with npm ci --prefix ops. The Windows operator requires the separately installed TTMM owner wallet, a system-account SOL fee balance and the local approval dialog in python ops/ttmm_console.py. No key, local wallet app or approval is included in this repository. A fresh session is required after 24 hours, closing or stopping. The GitHub observer only reads data. A CA update alone cannot authorize trades.

The local process validates the Pump creation, launch revision, mint, bonding curve, token program and mint-specific sharing account. It sweeps outstanding SOL fees and consolidates the PumpSwap vault when applicable. Distribution must simulate a net receipt of at least 0.005 SOL. Another payer can also distribute. The budget excludes transfers, unrelated mints and unconfirmed payouts. A purchase has a 0.005–0.5 SOL ceiling per order, an optional cumulative limit and a 0.016 SOL balance buffer. A confirmed purchase is followed by a separate checked burn of the purchased units. The journal conservatively charges the quoted ceiling even when execution costs less. Keep the local journal across restarts. An unresolved signature, mismatched holdings or invalid receipt blocks further operations pending review.

Run python ops/test_w1.py, node --test ops/sharing.test.cjs, node --test tests/*.test.mjs and python ops/verify_vaults.py. These tests do not spend funds. The last check concerns direct vault derivation only. Actual TTMM rewards use the mint-specific sharing account.
