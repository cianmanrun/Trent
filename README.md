# Toly & Trent

Independent parody and Solana market observer. The deployed application is in docs/. The historical source snapshot outside docs/ is not the production application. Do not run legacy build_pages.py over the site.

## Run

Use Node 22+ for `npm test`. The site and observer have no build step or npm runtime dependencies. Serve the site with `python -m http.server 8080 --directory docs`. Pages serves main /docs.

## Market publication

The separate oracle branch stores config.json and feed.json. An authenticated operator with GitHub CLI and Python (solders 0.27.1) can run `python ops/publish.py --check MINT` and then `python ops/publish.py MINT`. Use `--x HANDLE` for the social account. Publication checks the mainnet cluster, initialized mint, token program, supply and Pump bonding curve. It refuses silent mint replacement and uses a GitHub blob SHA to detect conflicts. It publishes no trading instructions. No wallet material belongs on GitHub.

Open pages check the public Contents API rapidly for the first 50 seconds before launch, then periodically and on focus. A raw branch copy provides a slower fallback. GitHub rate limits, browser background throttling, indexer delay and CDN caching can delay updates. No guaranteed propagation time.

## Observations

The browser discovers the most active indexed base-token market. It rejects mismatched mints and incomplete or zero-volume candles. Each qualifying closed minute contributes one event. A +/-5% move triggers the character, not a purchase. Market data is reported by GeckoTerminal, not independently audited tick data.

The Transactions desk checks finalized Solana transactions against a pinned reserve. Direct transfers are funding, not evidence of creator earnings. A claim counts net native balance change before network fees. A buy requires a recognized Pump purchase, wallet signature, native debit and matching token gain. SOL debit can include rent. A lock requires a matching Meteora V2 escrow credit, 36,500-day immutable cliff, reserve as beneficiary and matching token debit. Unknown instructions are excluded. This report is not a complete wallet tax statement.

The public observer refreshes the archive on workflow dispatch and a best-effort five-minute schedule. To run once, check out oracle separately and run `node ops/collect.mjs PATH_TO_ORACLE`. Configure SOLANA_RPC privately in the observer environment for dedicated capacity. Never add secrets to docs/ or the public journal. The open dashboard also refreshes the wallet directly. Always inspect timestamps and transaction links before making decisions.

## Custody

No signing keys, trading permission or withdrawal capabilities are distributed with this site. Publishing a contract address cannot authorize spending or token locks. The reserve is shown independently from the issuer. Do not send assets without first verifying owner recovery.


## Reserve reconciliation

Reserve reads both the Pump creator vault and the PumpSwap wrapped SOL account for the reserve public key. Verify the address derivations with `python ops/verify_vaults.py`. Pump rent is excluded. These balances cannot be attributed to an individual mint if the wallet is shared. A separate issuing account must send SOL to the reserve for that funding to appear. Bought less locked compares observed trades with matched lock receipts, not arbitrary token deposits.


## Optional operator preflight

This isolated CLI runs no payment service. It is not bundled with Pages or installed by Actions. On a separate, keyless environment use `npm ci --prefix ops --ignore-scripts`, then `node ops/preview.cjs PATH_TO_CONFIG_JSON 0 --watch`. Use a local copy of oracle/config.json from a trusted checkout. The watcher reads the file every cycle and refuses a different live mint until restarted. It reads finalized balances and rechecks every five seconds plus RPC latency. It regenerates previews on changed wallet state or after one minute. RPC errors leave the reserve untouched.

A nonzero second argument is the upper quote amount in integer lamports to test against available balance, excluding network fees and rent. It is never an authorization. A 1% quote cushion applies only to this preflight. The market route follows the SOL bonding curve or canonical PumpSwap pool. The tool checks claimable creator fees and previews the entire unmatched purchased balance for an immutable Meteora cliff. These independent previews run against current state, so a hypothetical buy does not produce spendable tokens.

The tool generates no reserve signatures and never broadcasts. A dry run cannot prove a future transaction will land. An unattended payment service would still require explicit approval, an isolated policy signer, durable pending transaction reconciliation, funding rules, rent reserve, slippage and lock batch policy. No original private backend or private policy is included.

The optional SDK tree imports legacy transitive packages flagged by npm audit. Keep package scripts disabled and never run this preview with wallet credentials. The browser and the automated journal do not depend on this tree.
