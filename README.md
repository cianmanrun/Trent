# Toly & Trent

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

The Transactions desk checks finalized Solana transactions against a pinned reserve. Direct transfers are funding, not evidence of creator earnings. A claim counts net native balance change before network fees. A buy requires a recognized Pump purchase, wallet signature, native debit and matching token gain. SOL debit can include rent. A burn requires a successful SPL Token or Token-2022 Burn or BurnChecked instruction with the pinned mint, reserve signature and authority, and matching debits on the source accounts. Unknown instructions are excluded. This report is not a complete wallet tax statement.

The public observer refreshes the archive on workflow dispatch and a best-effort five-minute schedule. To run once, check out oracle separately and run `node ops/collect.mjs PATH_TO_ORACLE`. Configure SOLANA_RPC privately in the observer environment for dedicated capacity. Never add secrets to docs/ or the public journal. The open dashboard also refreshes the wallet directly. Always inspect timestamps and transaction links before making decisions.

## Custody

No signing keys, trading permission or withdrawal capabilities are distributed with this site. Publishing a contract address cannot authorize spending or burns. The reserve is shown independently from the issuer. Do not send assets without first verifying owner recovery.


## Reserve reconciliation

Reserve reads both the Pump creator vault and the PumpSwap wrapped SOL account for the reserve public key. Verify the address derivations with `python ops/verify_vaults.py`. Pump rent is excluded. These balances cannot be attributed to an individual mint if the wallet is shared. A separate issuing account must send SOL to the reserve for that funding to appear. Pending burn equals finalized purchases minus finalized reserve burns, in integer token units. Burn coverage compares the latter to the former. Missing history or excess burns suppress the pending amount.


## Optional operator preflight

This isolated CLI runs no payment service. It is not bundled with Pages or installed by Actions. On a separate, keyless environment use `npm ci --prefix ops --ignore-scripts`, then `node ops/preview.cjs PATH_TO_CONFIG_JSON 0 --watch`. Use a local copy of oracle/config.json from a trusted checkout. The watcher reads the file every cycle and refuses a different live mint until restarted. It reads finalized balances and rechecks every five seconds plus RPC latency. It regenerates previews on changed wallet state or after one minute. RPC errors leave the reserve untouched.

A nonzero second argument is the upper quote amount in integer lamports to test against available balance, excluding network fees and rent. It is never an authorization. A 1% quote cushion applies only to this preflight. The market route follows the SOL bonding curve or canonical PumpSwap pool. The tool checks claimable creator fees and previews the entire unmatched purchased balance for a checked burn targeting 100% of bought units. These independent previews run against current state, so a hypothetical buy does not produce spendable tokens.

The preview never signs or broadcasts. Keep the SDK separate from wallet credentials. It proposes unsigned instructions, which the operator parses and simulates independently.

## W1 operator

Only the owner-run Windows console in ops/w1_console.py can open a signing session. This checkout does not contain wallet files. A new installation needs its own independently reviewed wallet integration. The current adapter expects the owner's existing local wallet panel with a pinned file digest, the matching Windows account, Python with solders 0.27.1, pywin32 and pycryptodome, and Node 22 or later with the locked dependencies under ops. Never publish wallet data or the local journal. Do not run the console from unreviewed code.

While the public release is TBA, the owner can opt in before creation. This requires an affirmative local confirmation. The clock starts at approval and includes the wait. Keep the console open and wait for its armed status before creating the coin. Only a newer local publication from ops/publish.py, the matching immutable public release, a new finalized direct Pump create or create_v2 signed by W2 with ticker TTMM, and the matching onchain creator and SOL market can activate the session. It checks the latest 64 finalized W2 signatures and fails closed if proof is absent. No wallet is invoked during standby. A web update alone cannot start trading. After launch the owner can also enter the exact mint and approve locally.

With an empty optional limit field, the maximum buy quote is the smaller of the W1 SOL balance and confirmed direct deposits from approved sources less prior quote ceilings, minus the 0.016 SOL headroom, bounded by 0.5 SOL per order. This includes further approved funding during the approved session. An optional additional lifetime quote ceiling includes previously finalized sessions. Exhausting currently available deposits waits for new funding. A sub-threshold batch remains pending until it reaches the mark or an explicit ceiling is exhausted. The window must stay open and the computer awake. The session ends on stop, close, an unreconciled discrepancy, exhausted allowance or after 24 hours. Startup and relaunch are read-only. Stop cannot recall an already submitted transaction. Network fees and account rent are outside the quote allowance.

W2 collects fees manually. The W1 engine recognizes finalized direct SOL transfers signed by W2 or by one additional funding wallet. Its public address is configured on the operator computer in Trent-Reserve/w1-extra-funder.txt. The console shows and freezes the list for the approved session. Editing that file cannot change a running session. Only W2 may sign the approved mint creation. It cannot collect from either creator vault, sell, or access W2. Funding can include non-fee deposits, so it never substitutes for creator earnings. The dashboard derives those from mint-specific fee credits and payouts. The W2 creator constraint also blocks an accidental public release of the wrong mint.

Two-second idle polling, 0.005 SOL minimum, 0.5 SOL maximum and 0.25 SOL batch mark are adapted from the reference frontend practice settings. The private reference server is unavailable. An up or down candle does not gate a buy. Each quote is bounded by remaining signed-off allowance, eligible deposits less prior ceilings and available SOL less 0.010 reserve and 0.006 overhead headroom. Rounding and quote savings do not replenish allowance. The trigger uses the SOL value at the curve or canonical pool reserve ratio, not sale proceeds. An entire reconciled batch burns on reaching the mark or on remaining allowance below the minimum. A smaller position can remain pending if funding dries up. The operator stops on unrelated W1 inventory. W2 trades and burns remain manual.

The engine uses a single writer and SQLite to record the signed public transaction ID before submission. After a crash it queries finalized status first. An unresolved expired signature stops the session for manual reconciliation. Preserve the database across launches. A successful broadcast is not treated as a finalized receipt. W1 never acts on website balances. Only the official SOL curve and canonical PumpSwap route are supported.

Run python ops/test_w1.py for policy, funding, confirmation and recovery checks with disposable keys. No test authorizes mainnet.

Linux CI uses LiteSVM, disposable in-memory accounts and both token programs.
Run `npm ci --prefix ops --ignore-scripts` followed by
`node --test ops/burn-svm.test.cjs` on Linux with Python 3.12 and solders 0.27.1.

## Two-wallet monitoring

W1 remains the sole reserve. W2 (Cj2xZPNrcULHUMmBWjrRvBi3NXCcs8obUE2Sk9TQSnaL)
is a read-only source of token buys, burns and holdings. Both panels use the
same mint. External funding and generic claim receipts are W1 only.
Use ops/publish.py to publish a verified SOL-quoted Pump mint after launch.
It derives the canonical pool, both associated token accounts and the creator
vaults from the mint and on-chain curve. No operator wallet changes.

The browser subscribes to finalized notifications and coalesces wakeups.
It re-reads RPC independently every 12 seconds while visible. Callbacks and the
scheduled observer share the receipt decoder. A delayed node can serve older
snapshots. The UI shows the last read or a retry status. The observer discovers
noncanonical token accounts, and the browser refreshes those and the two ATAs.
Wallet history for W2 and fee attribution start at prelaunch slot 488089884.
Do not reuse this journal for a previously launched mint.

Creator totals use Pump and PumpSwap SOL counters plus recognized per-mint fee
sweeps and legacy trading credits. A vault move is not a payout. An identified
collection settles outstanding credits for that vault, including a matching
shared-vault distribution. Keyed credits stop other mints' payouts from being
reported as new earnings. Unknown creator changes or unsupported quote assets
need a fresh audit. The feed does not account for arbitrary AMMs, off-chain
trades, unrelated token transfers as buys, or exchange deposits as burns.
Wallet filters affect the transactions list only. Settlement stays W1-only.
