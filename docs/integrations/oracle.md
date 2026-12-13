# Oracle integration

> **Status (verified 2026-12-12, Cardano Preprod).** The oracle NFT exists, the
> publisher script was run successfully against Preprod, and the resulting UTxO
> was checked on-chain. **No scheduled publisher is running yet**: the GitHub
> Actions workflow is disabled (see [Automation](#automation)), so the on-chain
> price is only as fresh as the last manual run.

## What this is

A team-operated price oracle for ADA/USD, published as a UTxO on Preprod.
The escrow validator reads it as a **reference input**
([CIP-31](https://cips.cardano.org/cip/CIP-31)): the UTxO is read, not spent.
CIP-31 is the mechanism for reading it; it is not an oracle standard. In this
hackathon the price feed is signed and published by the team, so the oracle is
a trusted party. A decentralized feed is out of scope.

The active validator is [`on-chain/validators/escrow.ak`](../../on-chain/validators/escrow.ak).
It is authoritative: a price shown in the UI never authorizes a release.

## On-chain contract

| Item | Value |
|---|---|
| Network | Cardano Preprod |
| Oracle address | `addr_test1vpe6he8aklc9ckxaguxpwwcaf5n9cluqd8fzzc640acz6kc8l2cyc` |
| NFT policy ID | `a89ad2381ac6dd6bad359827fc4a5ee0f5ec92f1d838e0441aac71c5` (native script, one signing key) |
| Asset name | `ADA_USD_ORACLE` |
| Asset name (hex) | `4144415f5553445f4f5241434c45` |
| Quantity | exactly 1 |
| Mint transaction | `c0e11feeb66e7bcba6a261994eeb675a7df9678970a8d796515c9ec789a280c5` (2026-12-11 17:57 UTC) |

**Datum** (inline, `Constr 0`, two integers in this order):

| Field | Type | Unit |
|---|---|---|
| `price_usd_micros` | Int | micro-USD per 1 ADA (`$0.75` = `750000`) |
| `updated_at_posix` | Int | POSIX **milliseconds** when the price was taken |

CBOR example (from the verified publication below):
`d8799f1a0001e4bf1b000001a26bfe60ecff` = price `124095`, timestamp `1797108162796`.

The UTxO holds 2 ADA plus the NFT. Each update **spends the previous oracle UTxO
and creates a new one**, so a transaction that references the old UTxO fails
once a new price is published. Build and submit a release soon after the
latest publication and look up the UTxO by NFT, not by a stored reference.

## Verified publication

| Item | Value |
|---|---|
| Transaction | `b07a71eee3dd8f7cc05c977b19b1a45c161e179a6a53b8970016ef0864e3cb8f` |
| Block | 5521810 (2026-12-12 20:43 UTC) |
| Oracle output | index `0`, inline datum, NFT quantity 1 |
| Published price | `124095` micro-USD (about `$0.124095`) |

Reproduce the check (requires a Blockfrost Preprod key in `$BLOCKFROST_PREPROD_API_KEY`):

```bash
curl -s -H "project_id: $BLOCKFROST_PREPROD_API_KEY" \
  "https://cardano-preprod.blockfrost.io/api/v0/addresses/addr_test1vpe6he8aklc9ckxaguxpwwcaf5n9cluqd8fzzc640acz6kc8l2cyc/utxos/a89ad2381ac6dd6bad359827fc4a5ee0f5ec92f1d838e0441aac71c54144415f5553445f4f5241434c45"
```

`inline_datum` must be non-null and decode to the two fields above.

## Price feed

[`frontend/scripts/oraclePriceFeed.ts`](../../frontend/scripts/oraclePriceFeed.ts)
queries Binance (ADA/**USDT**), Kraken, Coinbase and CoinGecko (ADA/USD), takes
the median, discards sources more than 5% away from it, and aborts unless at
least 3 valid sources remain. The timestamp is the moment the feed finished
collecting prices (`Date.now()`), not a timestamp reported by an exchange.

Not verified: that all four sources answer from GitHub Actions runners. Binance
may reject requests from US-hosted IPs and CoinGecko rate-limits unauthenticated
requests. If fewer than 3 sources answer, the run fails and publishes nothing.

## Publishing

[`frontend/scripts/oraclePublisher.ts`](../../frontend/scripts/oraclePublisher.ts)
publishes once and exits: it fetches the price, spends the current oracle UTxO,
creates the new one with the datum, submits, and waits up to 120 s for on-chain
confirmation. It exits with code 1 on any failure.

- Normal run, from `frontend/`: `bun scripts/oraclePublisher.ts`
- `--init` mints the NFT. It is run once, by hand, and the script refuses to
  run it if the NFT already exists. In normal mode, if the oracle UTxO is not
  found it fails instead of minting.
- Required environment: `BLOCKFROST_PREPROD_API_KEY`, `ORACLE_PRIVATE_KEY`.
  Keep them in an untracked file or in repository secrets. **Never commit them.**

## Automation

[`.github/workflows/oracle-publisher.yml.disabled`](../../.github/workflows/oracle-publisher.yml.disabled)
runs the publisher on a schedule. It is disabled until the team decides where
the bot runs and the repository secrets are configured. Notes:

- GitHub only runs `schedule` triggers from the default branch.
- Only one publisher should be active at a time. Two bots using the same key
  would try to spend the same oracle UTxO.
- Freshness must match the validator: `escrow.ak` currently accepts prices up to
  **5 minutes** old (`oracle_max_age_ms`). A 30-minute schedule would leave the
  price stale most of the time unless that limit is raised.

Publication history for the oracle address (2026-12-11 to 2026-12-12) shows
short manual bursts only, with no scheduled cadence.

## Frontend

`GET /api/oracle/latest` reads the on-chain oracle through Blockfrost and needs
`ORACLE_NFT_POLICY_ID` and `ORACLE_NFT_ASSET_NAME_HEX` in the root `.env`
(values above); without them it returns 503. The price ticker in
`frontend/src/hooks/useAdaOracle.ts` currently displays exchange prices
(REST and WebSocket) and only uses the on-chain value when it is fresh, so the
number on screen is not necessarily the one the validator will read.

## Known limitations

- Trusted, single-signer oracle; no aggregation on-chain.
- No automated publication running at the time of writing.
- Update frequency, validator freshness limit and feed sources from CI are
  pending team decisions and verification.

### Verified run from GitHub Actions

The publisher was run from the `Oracle Publisher (Preprod)` workflow
(`workflow_dispatch`, branch `main`), with no local machine involved.

| Item | Value |
|---|---|
| Date | 2026-12-13 00:52 UTC |
| Tx | `0e871951e820002ab8d3bb2fd0ea14740e8676bf6564fbde04efdfed564575b9` |
| Block | 5522445 |
| Previous publication | `0ac38eded6693506ace7fff412e98261d2bcca6ac5021465e69098749b03d74a` |
| Oracle UTxO | `0e871951…75b9#0` (2 ADA + `ADA_USD_ORACLE`) |
| Datum | `d8799f1a0001e4ab1b000001a26ce2e610ff` = price 124075 micros ($0.124075), updated_at 1797123139088 ms |
| Sources used | Kraken, Coinbase, CoinGecko |
| Duration | 1m 17s (includes confirmation wait) |

After this run the oracle address holds exactly one UTxO with the NFT.
Binance did not contribute from the GitHub runner and was discarded by
the feed. With 3 valid sources the minimum is met but there is no spare
margin: if one more source fails, the run aborts with
`Faltan fuentes válidas` and nothing is published.

The cron stays disabled until the team agrees on the freshness window
and on which single bot publishes.
