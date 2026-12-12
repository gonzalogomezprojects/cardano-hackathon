# Testing and Preprod Runbook

This guide is for the ADA-only escrow for one freelance service and one
deliverable. It separates local checks from the later public Preprod rehearsal.
It does not claim that the wallet flow or Preprod transaction path is complete.

## Current gate

The generated blueprint is Git-ignored and is not shipped in a fresh clone. The
current Aiken source passes 17 checks and builds `escrow.escrow.spend` alongside
the GiftCard validators; this was verified with Aiken 1.1.24. Run the build
before bundling so the off-chain package consumes this source-generated
blueprint. The escrow UI transaction actions remain disabled, and the current
devnet integration test is a GiftCard round trip, not an escrow test. The
frontend type-check and production build pass, but its CIP-30 transaction flow
is not implemented. The aggregate `just test` has not passed end to end on this
Windows host: Yaci's npm distribution is unsupported, and the Docker fallback
could not bind host port 3001. Do not use the archived legacy blueprint for the
new escrow ABI.

The real-wallet flow can move to Preprod only after the active Aiken source
builds, the generated blueprint contains `.escrow.spend`, the off-chain package
bundles that exact blueprint, and the CIP-30 UI uses that built package. Until
then, the commands below are setup and verification steps, not proof of a live
escrow deployment.

## TODO before final delivery

- [ ] Run `just test` in a supported Linux, WSL2, or Docker environment and
  capture a passing devnet result. On this Windows host, Yaci did not start:
  its npm distribution is unsupported and the Docker attempt could not bind
  host port 3001.
- [ ] Add and pass an escrow-specific devnet end-to-end scenario. Cover client
  funding, worker delivery, client release, and refund after the deadline; the
  current chain integration scenario exercises GiftCard only.
- [ ] Complete the CIP-30 wallet flow in the frontend and verify the service
  escrow actions against the active validators and generated blueprint.
- [ ] Rehearse the complete flow on Preprod with test ADA and a fresh oracle NFT.
  Record verified script addresses, policy IDs, and relevant transaction IDs in
  the project README.
- [ ] Verify the documented single-command Preprod frontend setup and
  `.env.example`, then rerun the build and all tests before selecting the final
  submission commit.

## 1. Prepare a reproducible development environment

Use WSL2 Ubuntu for the full local-chain workflow. On Windows, start Docker
Desktop and wait for its Linux engine before using Yaci. Git Bash can provide the
POSIX shell needed by the generated Justfiles, but Yaci DevKit's npm
distribution does not support Windows; use its Docker distribution or run it
inside WSL2. Install the versions recorded in the root README: Node.js
22.23.1, Aiken 1.1.24, and `just` 1.59.0. Also install Bun for the frontend,
Docker for Yaci DevKit, and the Yaci DevKit 0.12.0 package when running the
persistent local chain.

From a fresh clone, verify the scaffold's toolchain and build in dependency
order:

```bash
cardano-init doctor --json
just build
```

`just build` builds the on-chain component first, bundles the generated
blueprint into the off-chain package, and then builds the frontend. Confirm the
blueprint has a validator title ending in `.escrow.spend` before proceeding.
If that check fails, stop: the current off-chain package cannot build a valid
escrow transaction from the blueprint.

## 2. Run unit and aggregate checks

```bash
just test
```

The aggregate check runs Aiken tests, off-chain tests, frontend type-checking,
and the devnet integration target. To launch the frontend separately, use
`just -f frontend/Justfile dev`; its current transaction controls are disabled,
so launching it does not exercise chain behavior. A skipped integration target is not an
end-to-end pass. To require that the integration target actually starts its
devnet, run this from Bash/WSL:

```bash
CARDANO_INIT_REQUIRE_DEVNET=1 just test-integration
```

The current integration suite exercises GiftCard only. Add and run an escrow
scenario before treating local chain testing as complete.

## 3. Start a persistent local Yaci devnet

Start the devnet from the repository root:

```bash
just -f devnet/Justfile dev
```

The task publishes local connection values to the root `.env`:
`INDEXER_URL`, `INDEXER_PORT`, and `YACI_ADMIN_URL`. The off-chain provider uses
`INDEXER_URL` to select Yaci. Run the available integration check while the
devnet is up:

```bash
CARDANO_INIT_REQUIRE_DEVNET=1 just test-integration
```

Stop the devnet and clear its generated connection values when finished:

```bash
just -f devnet/Justfile clean
```

The expected future escrow scenario on this network is: client creates the
escrow; provider observes its inline datum; worker records a 32-byte delivery
hash; client releases after checking the oracle NFT reference input, or refunds
after the deadline. Add a top-up/retry case for an initially insufficient
deposit. The UI must change state only after the provider observes the submitted
transaction.

## 4. Validator security checks before Preprod

Run `just test-on-chain` after every validator change. The escrow validator
should have passing positive and negative cases for:

- Delivery signed by the worker and rejected for a wrong signer or invalid
  delivery hash.
- Release signed by the client, with payment to the agreed worker and the full
  surplus returned to the client; reject a wrong payout/change destination or
  an amount below the agreed values.
- Release rejection for a wrong/missing oracle NFT, stale or future oracle
  datum, invalid time window, or insufficient escrow; no partial payout.
- Refund rejection before the deadline and full client refund after it.
- Top-up preserving the escrow datum and consolidating exactly one escrow
  script input; reject multiple continuations and multiple escrow inputs.
- `Deliver`, `Release`, and `Refund` rejecting multiple escrow script inputs so
  one output cannot satisfy multiple spends.

Do not proceed to the public testnet while `aiken check` or the blueprint build
is failing or has not run.

## 5. Preprod rehearsal (test ADA only)

Preprod is the final rehearsal after the local build, Aiken tests, escrow devnet
scenario, and frontend build pass. Use two test wallets on Preprod: one client
and one service provider. Fund them from the Preprod faucet with test ADA only.

Configure `CARDANO_NETWORK`, `ORACLE_NFT_POLICY_ID`, and
`ORACLE_NFT_ASSET_NAME_HEX` in the server's root `.env`. Store provider API
credentials and signing material only in ignored local environment files or
the deployment's secret manager. Do not put secret values in this guide, in
Vite `VITE_` variables, or in source control. Required variable names are:

- `CARDANO_NETWORK=preprod`
- `BLOCKFROST_PREPROD_API_KEY`
- `ORACLE_NFT_POLICY_ID`
- `ORACLE_NFT_ASSET_NAME_HEX`
- `ORACLE_PRIVATE_KEY` (oracle publisher only; test key)

Before release testing, provision a fresh oracle NFT UTxO on Preprod using the
team's separately managed publisher process. This runbook does not enable or
run the publisher or submit oracle transactions. The publisher derives its
native-script policy ID from
`ORACLE_PRIVATE_KEY`. The printed policy ID must match
`ORACLE_NFT_POLICY_ID`, and the asset name hex must match
`ORACLE_NFT_ASSET_NAME_HEX`. The publisher workflow is intentionally disabled;
do not enable or run it as part of this guide. Do not expose signing keys or
provider keys to the browser.

Once the canonical escrow UI is enabled, verify `/api/cardano/config` reports
Preprod support and `/api/oracle/latest` returns the live, fresh UTxO carrying
the configured NFT. Then test, in order:

1. Client connects a Preprod wallet and creates a single-service escrow in
   ADA, priced in USD.
2. Wait for provider inclusion and confirm the inline datum, script address,
   and locked lovelace before displaying it as funded.
3. Provider connects and submits delivery evidence; confirm the escrow remains
   locked.
4. Client approves and releases with a fresh oracle reference input. Confirm
   worker payout and full client surplus refund on-chain.
5. Repeat with an insufficient deposit: settlement must be rejected without a
   partial payment; client tops up and retries with a freshly checked oracle.
6. Test deadline refund, wrong wallet role, missing/stale oracle, and provider
   submission errors. The UI must not show success until chain inclusion.

The current `EscrowContract` builder creates the script-address output and
spends it with the script code; this flow has no separate reference-script
deployment step. A separate reference-script deployment is not required by the
current builder.

The Preprod UI actions are currently disabled, so these steps are a future
acceptance checklist, not a completed deployment. Do not use mainnet or real
funds for this MVP.

## 6. Record delivery evidence

For the commit being delivered, record the tool versions, exact commands,
network, test result, transaction IDs for the testnet rehearsal, and any skipped
or blocked checks. Never report a skipped test as passing. Keep mnemonics,
signing keys, provider keys, and `.env` values out of the evidence and the
repository.

## References

- [Aiken installation](https://aiken-lang.org/installation-instructions)
- [Yaci DevKit](https://developers.cardano.org/tools/yaci-devkit/)
- [Cardano local testing guidance](https://developers.cardano.org/docs/get-started/networks/development-networks/yaci-devkit/)
- [Blockfrost API networks](https://docs.blockfrost.io/)
