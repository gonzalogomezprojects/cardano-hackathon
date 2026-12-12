# Frontend integration handoff

## Current state

The migrated React app is a local demo. Its transaction actions are disabled; the old code used a separate validator ABI and allowed local confirmation callbacks to create fake transaction state. Keep the demo banner and do not re-enable those callbacks.

The supported ADA/USD contract is `on-chain/validators/escrow.ak`. Its compiled script must come from `blueprint/plutus.json`, and the browser-safe transaction API is exported by the built `off-chain` package as `EscrowContract`. Do not import Aiken source or the archived compiled validator constants into the frontend.

At this checkout, the generated blueprint has no `*.escrow.spend` validator. Aiken CLI and Bun are not installed, and the frontend has no dependencies installed. The old UI model also does not retain a canonical datum and current script UTxO reference. These are the blockers to a real wallet flow.

## Work sequence

1. Install the project-pinned Aiken and Bun versions on the development machine. From the repository root, run `just build-on-chain`; verify the generated blueprint contains a validator title ending in `.escrow.spend`.
2. Build and test the browser-safe package with `just -f off-chain/Justfile build` and `just -f off-chain/Justfile test`. Confirm `getBundledEscrowValidator()` resolves the newly generated blueprint before enabling the UI.
3. Add `cardano-off-chain` as a frontend dependency through its built package interface and update the Bun lockfile. Preserve the root build order: on-chain, off-chain, then frontend. Do not import `off-chain/src/**` directly.
4. Add a server-owned public chain configuration endpoint that reads `CARDANO_NETWORK` and the available root `.env` connection keys. Keep Blockfrost credentials server-side and use the existing allowlisted proxy; never expose secrets through `VITE_` variables.
5. Add a focused CIP-30 escrow panel for ADA only. Create records the client and worker payment key hashes, agreed USD cents, deadline, latest escrow transaction hash/output index, and status. Delivery requires the worker wallet; release and refund require the client wallet. Top-up must preserve the same datum and use the validator's single-UTxO continuation rule.
6. For release, fetch the exact oracle reference UTxO that contains the configured policy/name NFT and pass its datum price to the builder. Public or simulated price feeds are display-only. The validator remains the authority for NFT identity and freshness.
7. Sign with the connected CIP-30 wallet, submit, wait for provider inclusion, and only then update the visible agreement status/hash. On provider errors or missing/stale oracle data, leave the agreement unchanged.

## Acceptance checks

- Client can create an ADA escrow and the provider can find its inline datum at the script address.
- Worker can register a 32-byte delivery hash; the UTxO remains locked and keeps the datum/value.
- Client release pays the agreed USD value in ADA and returns every surplus lovelace. An insufficient balance creates no partial settlement; top-up consolidates one script UTxO and release rechecks the oracle.
- Refund after the deadline pays the full escrow to the client.
- Wrong signer, stale/missing oracle NFT, duplicate top-up continuation, and recreated release output are rejected by the validator.
- UI state changes only after the submitted transaction is observed in the provider.
