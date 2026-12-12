# Oracle integration note

> **Status: reference material, not deployment evidence.** The publisher and
> price-feed code were carried over from the public ADA-Escrow project. No
> Preprod oracle UTxO, policy ID, or escrow deployment has been verified for
> this repository. Use the testing runbook for procedures; do not use the
> historical values below as configuration.

## Active protocol interface

The active escrow validator is **on-chain/validators/escrow.ak**. A release
references, but does not consume, an oracle UTxO that carries exactly one NFT
with the configured policy ID and asset name. Its inline datum contains a
positive price in USD micros and an update time in POSIX milliseconds.

The validator enforces a finite transaction interval no wider than 15 minutes,
rejects future or stale prices older than five minutes, and calculates the
required lovelace using integer arithmetic. The [escrow protocol](../protocol/ada-usd-escrow.md)
owns the complete rules. A displayed quote or API response is not authorization
to release funds; the validator is authoritative.

## Application boundary

The frontend API retains a read-only oracle display route at
**GET /api/oracle/latest**. It may show public-feed or indexed on-chain data for
the demo. It does not authorize a transaction, and the current UI transaction
actions remain disabled.

The migrated publisher and feed scripts are **frontend/scripts/oraclePublisher.ts**
and **frontend/scripts/oraclePriceFeed.ts**. The adapted GitHub Actions workflow
is **.github/workflows/oracle-publisher.yml.disabled** and does not run. Do not
enable the workflow or run the publisher until the publisher, policy, asset
name, active validator parameters, credentials, and target network have been
independently reviewed. Never commit signing keys or provider credentials.
The [testing and Preprod runbook](../runbooks/testing-and-preprod.md) is the
only deployment procedure.

## Historical upstream values — unverified

The following table was copied from the upstream project documentation. It is
provided only to make provenance visible; none of these values has been
verified against current Preprod state or the active validator. Do not copy
them into configuration, a submission README, or a transaction.

| Parameter | Historical value |
|---|---|
| Network | Cardano Preprod |
| Oracle address | addr_test1vpe6he8aklc9ckxaguxpwwcaf5n9cluqd8fzzc640acz6kc8l2cyc |
| NFT policy ID | a89ad2381ac6dd6bad359827fc4a5ee0f5ec92f1d838e0441aac71c5 |
| Asset name | ADA_USD_ORACLE |
| Asset name, hex | 4144415f5553445f4f5241434c45 |
| Mint transaction | c0e11feeb66e7bcba6a261994eeb675a7df9678970a8d796515c9ec789a280c5 |
| Initial UTxO | c0e11feeb66e7bcba6a261994eeb675a7df9678970a8d796515c9ec789a280c5#0 |

## Historical design notes — not verified behavior

The upstream design describes a publisher that samples multiple exchanges,
filters outliers, and updates an oracle UTxO on a schedule. These are
migration-era design claims, not a security audit or proof that the publisher
currently produces valid oracles. The publisher workflow remains disabled.
Review the active scripts and add tests before relying on any feed aggregation,
update cadence, or cloud automation behavior.
