# Team Feature Backlog

This backlog turns the [product brief](../product/PRODUCT.md) and
[escrow protocol](../protocol/ada-usd-escrow.md) into assignable work. Claim an
owner in the table, keep the status current, and attach test or deployment
evidence before marking a feature done. The [testing and Preprod runbook](../runbooks/testing-and-preprod.md)
owns the commands and network procedure.

## Product boundary

Build an ADA-only escrow for **one freelance service and one deliverable**. The
client deposits ADA against a USD price; the worker records delivery; the client
releases after checking the agreed settlement; the client can top up if the
deposit is insufficient or reclaim funds after the deadline. Keep the fee at
zero unless the product decision changes.

Marketplace, tangible-goods, stablecoin, milestone, lending, and yield flows are
outside this MVP. The current interface is a demo. Do not use real funds.

## Current evidence snapshot

- `just build` passes. Aiken 1.1.24 reports 17/17 validator tests passing.
- Off-chain tests report 10 passing; the existing GiftCard devnet integration
  is skipped when no devnet is configured.
- Frontend type-check and production build pass. Escrow transaction actions are
  disabled and do not submit wallet transactions.
- Escrow builders exist in `off-chain/src/escrow.ts`, but their tests use mocked
  transaction composition; they are not wired to the frontend wallet flow.
- The validator implements Deliver, Release, Refund, and TopUp. Direct spend
  handler tests cover delivery, unauthorized delivery, early-refund rejection,
  and fresh-oracle release; helper tests cover arithmetic and continuation
  constraints. Adversarial handler coverage remains incomplete.
- Oracle read/publish code and a manual GitHub Actions workflow exist. The
  workflow has no schedule. No current Preprod oracle UTxO, policy ID, or escrow
  deployment IDs have been verified.
- The current devnet integration exercises GiftCard, not escrow. The last
  Windows `just test` attempt could not start Yaci (unsupported npm install and
  Docker port 3001 conflict); the aggregate devnet check is still outstanding.
- Preprod is not ready: there is no enabled CIP-30 transaction flow or verified
  deployment evidence.

## Claim a feature

| ID | Workstream | Current state | Depends on | Owner |
|---|---|---|---|---|
| D0 | Product and protocol decisions | Open; blocks conflicting implementation | — | Unclaimed |
| T0 | Hackathon tooling evidence | `cardano-init` scaffold confirmed; ContractsLibrary evaluated but not used | Organizer approval evidence | Unclaimed |
| F1 | Validator security | Core actions implemented; handler coverage partial | D0 | Unclaimed |
| F2 | Off-chain escrow builders | Builders and mocked tests exist; app integration missing | D0 | Unclaimed |
| F3 | Oracle integration | Code and manual workflow exist; live Preprod state unverified | D0 | Unclaimed |
| F4 | CIP-30 frontend flow | Demo only; transaction actions disabled | D0, F2, F3 | Unclaimed |
| F5 | Escrow devnet E2E | Missing; current E2E is GiftCard only | F1, F2, F3, F4 | Unclaimed |
| F6 | Preprod rehearsal and release | Not ready; no verified script/oracle IDs | F1–F5, T0 | Unclaimed |
| F7 | Product validation and pitch evidence | Pitch PDF exists; no customer interviews verified | Parallel | Unclaimed |

## D0 · Resolve product and protocol decisions

- [ ] **Worker acceptance:** The product brief says the worker checks the deposit
  and accepts; the protocol currently has `Locked`/`Delivered` states and no
  `Accept` redeemer. Decide whether acceptance is an off-chain acknowledgement
  or requires a new on-chain state. Update both documents before implementing
  UI copy or transaction rules.
- [ ] **Disputes and abandonment:** Define the safe behavior for disputes,
  non-response, and an expired agreement. Until a safe terminal path is designed
  and reviewed, stop the demo flow on dispute and do not use real funds.
- [ ] **USD quote:** Decide whether the displayed quote is simulated or
  authenticated. If simulated, label it as demo data. If authenticated, record
  source, units, freshness, rounding, and behavior when the quote changes
  between preview and wallet signature; align it with the validator's oracle NFT
  requirement.
- [ ] **Fees:** Keep the protocol fee at zero for this MVP. Any fee change needs
  a product decision, explicit payout arithmetic, and validator tests.

**Acceptance:** Product and protocol docs agree on worker acceptance, dispute
limits, and quote semantics. No implementation uses an unapproved behavior.

## T0 · Close the hackathon tooling evidence gate

- [ ] Keep the `cardano-init` scaffold and its first commit intact; record the
  verified scaffold evidence in the README.
- [ ] The repository records that ContractsLibrary 0.2.0 was evaluated but not
  integrated because the available vesting pattern does not model this escrow.
  Attach or link the organizer's written approval for the alternative stack to
  the team's delivery evidence. If that approval cannot be verified, ask the
  organizer before claiming the tooling requirement is satisfied.

**Acceptance:** The final README states exactly which tools are used, and the
team can point to the organizer's written stack approval or a compliant
integration. Do not claim ContractsLibrary is integrated when it is not.

## F1 · Finish validator security coverage

- [ ] Add direct handler tests for release authorization, wrong payout/change
  destinations, invalid delivery evidence, and unauthorized top-up.
- [ ] Cover missing, wrong, stale, and future oracle data plus invalid or overly
  wide transaction validity intervals.
- [ ] Add a successful client refund after the deadline and negative cases for
  refund before the deadline and any recreated escrow continuation.
- [ ] Keep tests for insufficient settlement, single continuation on top-up,
  duplicate escrow inputs, and zero partial payouts.

**Acceptance:** `just test-on-chain` passes. Each product invariant has a
positive or negative validator test, and no failing transaction can release a
partial payment.

## F2 · Connect off-chain builders to the application

- [ ] Connect `create`, `deliver`, `release`, `refund`, and `topUp` builders to
  the generated escrow blueprint and the configured chain provider.
- [ ] Read and validate the escrow UTxO, inline datum, ADA value, role, oracle
  reference, outputs, and validity interval before requesting a signature.
- [ ] Add provider-backed tests for the off-chain flow. Do not report a
  transaction as confirmed until the provider observes it on chain.

**Acceptance:** Builders use the blueprint produced by `just build`; invalid or
stale inputs fail before signing; status changes only after provider
confirmation.

## F3 · Verify the oracle path

- [ ] Align the publisher's policy ID, asset name, datum units, and freshness
  with the active validator and environment examples.
- [ ] Keep signing material server-side. Review the manual
  `oracle-publisher` workflow before running it; do not add a schedule without a
  team decision on update cadence and freshness.
- [ ] On Preprod, verify the oracle NFT UTxO and inline datum through the
  configured provider. Record the observed policy ID and asset name only after
  verification; historical values in the oracle note are not deployment
  evidence.

**Acceptance:** A fresh, correctly configured oracle UTxO is observable on the
target network, and release rejects missing, mismatched, or stale oracle data.

## F4 · Implement the CIP-30 service-escrow experience

- [ ] Connect client and worker wallets with clear role checks.
- [ ] Build the create/fund, worker delivery, client release, top-up, and
  post-deadline refund screens around the F2 builders.
- [ ] Show the USD price, current quote, required ADA, surplus or shortfall, and
  the exact transaction outputs before asking the client to sign.
- [ ] Remove fake success states for escrow transactions. Show pending, failed,
  and confirmed status from the provider; keep disputes blocked until D0 defines
  a safe resolution.
- [ ] Document one frontend command and required provider variables in
  `.env.example`; never expose provider keys or signing secrets in Vite
  `VITE_` values.

**Acceptance:** Two test wallets can reach each supported state in the UI; a
confirmed state requires provider observation. Marketplace, tangible-product,
and stablecoin demo screens do not enter the escrow flow.

## F5 · Add escrow devnet end-to-end coverage

- [ ] Add a Yaci scenario for create/fund → worker delivery → client release
  using a fresh oracle reference.
- [ ] Cover insufficient deposit → top-up → rechecked release, and refund after
  deadline. Include at least one wrong-role or stale-oracle rejection.
- [ ] Make the escrow scenario part of `just test` and require the devnet to be
  live; a skipped scenario must not count as passing evidence.
- [ ] Run it in a supported Linux, WSL2, or Docker environment and record the
  exact command and result. The previous Windows Yaci attempt failed at startup.

**Acceptance:** A clean supported environment runs `just test` with the escrow
E2E executed and passing; no devnet test is silently skipped.

## F6 · Rehearse and document Preprod

- [ ] After F1–F5 pass, deploy the active validators and verify the current
  script addresses, oracle policy ID, and asset name on Preprod.
- [ ] Use two test wallets and test ADA only to exercise create/fund, delivery,
  release with a fresh oracle, shortfall/top-up, and deadline refund.
- [ ] Verify the documented one-command frontend startup, `.env.example`, and
  externally supplied Preprod provider key from a clean checkout.
- [ ] Add only verified script addresses, policy IDs, and relevant transaction
  IDs to the README. Never copy the historical unverified values.
- [ ] Record tool versions, commands, network, test results, and commit SHA for
  the exact delivery candidate. Keep secrets out of the repository.

**Acceptance:** The complete test-network flow is reproducible from documented
steps, all required IDs are verified and listed, and the final README does not
claim untested behavior.

## F7 · Validate the service use case and pitch (parallel)

- [ ] Interview freelancers or small agencies about a recent service payment
  and whether conditional ADA settlement solves a real problem. Capture
  anonymized findings only if the interviews actually happen.
- [ ] Recheck the existing pitch against the product's zero-fee MVP and label
  revenue figures as hypothetical until costs and customer demand are
  validated.

**Acceptance:** The team can distinguish evidence from assumptions; no README or
pitch claims interviews, users, or revenue validation without supporting
evidence.

## Suggested order

Resolve D0 and T0 first. F1, F2, and F3 can then progress in parallel. F4
depends on the builders and oracle interface; F5 follows the integrated flow;
F6 follows a passing devnet E2E. F7 can run in parallel without blocking the
technical flow.
