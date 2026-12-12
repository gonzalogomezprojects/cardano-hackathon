# Cardano service payment frontend component

This component carries the React/Vite application, its Express API, visual
assets, oracle-feed scripts, and the browser-extension source migrated from the
`ADA-Escrow` application. The current payment core is the ContractsLibrary
Linear Vesting adapter in `off-chain/`; this legacy screen has not yet been
rewired to that service flow. Run it from the repository root with
`just -f frontend/Justfile dev`; `build`, `test`, and `clean` are standalone
component targets. The root `just build` and `just test` also include this
component. Install dependencies with Bun using the checked-in `bun.lock`.

## Current execution mode

The app is a local product demo. Agreement state, sample balances, transaction
hashes, CBOR preview text, and market-price shocks are illustrative browser
state; they are not Cardano transactions or oracle attestations. The persistent
demo banner is intentional. The old embedded-wallet approval path must not be
used to represent a real signature.

Preprod transaction actions are disabled. The old path bundled a second
validator, trusted a client-provided oracle price, and bypassed the shared
blueprint and the current MeshJS builders. The service now rejects those calls.
The legacy screen does not retain the typed script UTxO, escrow datum, and
worker/client credentials required to safely rebuild each next action. Its
transaction preview also is not a serialized transaction. Until a canonical
CIP-30 screen consumes the built `cardano-off-chain` package, create, deliver,
top-up, release, and refund remain unavailable here; clicking an action does
not create local success state or a transaction hash.
The supported contract source is `on-chain/validators/escrow.ak`; its generated
blueprint is `blueprint/plutus.json`, consumed by the `off-chain` package. A
wallet UI must use the built package API (never import another component's
source), authenticate with CIP-30, include the
configured oracle NFT reference input for release, and wait for provider
confirmation before showing a transaction as confirmed.

The API keeps the legacy Blockfrost proxy and oracle-display route for the
demo. The displayed price may come from a public feed or a read-only on-chain
lookup; neither is used to authorize a release in this UI. Server-only values
belong in the repository root `.env`; do not put provider keys in Vite `VITE_`
variables.

## Oracle publisher

The ADA/USD publisher and multi-source price feed are preserved in
`scripts/oraclePublisher.ts` and `scripts/oraclePriceFeed.ts`. The upstream
workflow remains archived under `legacy-source/ADA-Escrow/.github/workflows/`;
an adapted workflow for this repository is at
`.github/workflows/oracle-publisher.yml.disabled`. Neither workflow runs here.

The publisher signs and submits real Preprod transactions. Before activating
the adapted workflow, verify that the policy ID derived from `ORACLE_PRIVATE_KEY`
matches `ORACLE_NFT_POLICY_ID`, `ORACLE_NFT_ASSET_NAME_HEX`, and the parameters
used by the canonical validator in `on-chain/validators/escrow.ak`. The GitHub
secrets it needs are `BLOCKFROST_PREPROD_API_KEY` and `ORACLE_PRIVATE_KEY`.
Never commit either secret. The bot must be verified against the active
blueprint before it is used.

## Browser extension

`browser-extension/ada-escrow-wallet/` contains the migrated extension source.
`public/ada-escrow-wallet-extension.zip` is the original demo distribution,
retained for compatibility. Rebuild a ZIP from the extension source when it
changes; the bundled distribution is not a separate source of truth.
`public/ada-escrow-aiken-contracts.zip` is retained as an upstream demo
archive only; its validator ABI is not used by the active application or
contract build.

## Retained product areas

Marketplace, tangible-goods, and stablecoin screens are preserved from the
source application for reference and demo navigation. The current on-chain
MVP supports ADA-only, single-deliverable escrows. Those screens do not imply
that commodity or stablecoin escrow contracts are implemented here.
