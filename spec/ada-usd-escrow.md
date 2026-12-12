# Archived: ADA/USD single-deliverable escrow

> This was the initial product direction. The active MVP now uses
> ContractsLibrary Linear Vesting for time-based service payments; this escrow
> specification is retained as history and is not the current delivery scope.

This document describes the first protocol slice in code. It is a test-network
demo, not a production-ready escrow. Dispute resolution and a safe terminal
path for a disputed or abandoned agreement remain unresolved.

## Actors and assets

- Client: creates and funds the escrow, approves release, or requests a refund
  after the deadline.
- Worker: records delivery evidence.
- Oracle: publishes an ADA/USD price in an inline datum on a UTxO carrying the
  configured oracle NFT.
- Asset held: ADA only. The validator rejects escrow inputs containing native
  assets.

The client and worker are payment verification-key hashes in the inline datum,
along with a positive USD amount in cents, a POSIX-millisecond deadline, and a
state (`Locked` or `Delivered`). The oracle datum contains a positive price in
USD micros and its POSIX-millisecond update time.

## Transactions

1. **Create:** the off-chain MeshJS builder makes an unsigned transaction that
   locks ADA at the parameterized validator address. The client wallet must
   sign and submit it. The helper does not claim a confirmation until a caller
   observes it on chain.
2. **Deliver:** only the worker may spend a `Locked` escrow with a 32-byte
   SHA-256 delivery hash. The transaction must recreate the same value at the
   validator with state `Delivered`. Delivery alone does not pay either party.
3. **Release:** only the client may spend a `Delivered` escrow. The transaction
   must reference a UTxO carrying exactly one configured oracle NFT, with a
   positive inline price no older than five minutes at the finite upper bound
   of a transaction interval no wider than fifteen minutes. Lovelace required
   for the USD price is `amount_usd_cents * 10_000_000_000 / price_usd_micros`,
   using integer division. The fee is zero for this MVP. If escrow is
   insufficient, release fails with no partial payment. If sufficient, outputs
   must pay the worker the required amount and return all surplus ADA to the
   client. It may not create outputs at the escrow script address in the same
   transaction, preventing the spent `Delivered` datum from being reused.
4. **Top up:** the client may add ADA to an existing escrow while preserving
   its exact datum and state. The transaction spends the existing escrow UTxO
   and creates exactly one larger ADA-only continuation, so the same escrow
   cannot be duplicated into multiple payout UTxOs. A `Delivered` escrow stays
   delivered and can be released after the oracle is checked again.
5. **Refund:** after the deadline, only the client may spend the escrow. The
   transaction must pay the escrow's full ADA value to the client's payment
   credential and may not recreate the same datum at the script address.

The builders return unsigned transactions. The caller must use the relevant
wallet to sign and submit; the on-chain validator enforces the worker or client
required signer for each action.

## Current limits

- No frontend is included in this repository. The off-chain package exposes
  browser-safe MeshJS builders; an application must provide its wallet, chain
  provider, configured oracle NFT, and confirmation tracking.
- Oracle authenticity depends on the configured NFT policy/name and the
  deployment's oracle publisher. Configure and verify those values for each
  network; a UI quote alone is not trusted by the validator.
- Disputes have no on-chain state or resolution path. A demo must stop when a
  dispute is raised. Do not use real funds until dispute, non-response, and
  deadline recovery are specified and reviewed.
- No protocol fee is charged. Any future fee requires an explicit product
  decision and corresponding validator tests.
- The USD amount and datum creation are supplied by the caller. A user-facing
  app must display and verify the datum, addresses, oracle reference, outputs,
  and validity range before requesting a signature.
