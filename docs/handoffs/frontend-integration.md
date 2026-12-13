# Frontend integration handoff

> **Current state:** the React app is a demo. Its transaction actions are
> disabled, and it is not a live ADA/USD escrow frontend. The root README owns
> current project status; this document records the integration boundary and
> remaining implementation work.

## Integration boundary

- The active validator is in **on-chain/validators/escrow.ak**.
- Its build output is the generated CIP-57 blueprint at **blueprint/plutus.json**.
  Do not use a blueprint from the upstream project; build from the active Aiken
  source, and do not import Aiken source into the frontend.
- Browser-safe transaction builders belong to the built **cardano-off-chain**
  package. Keep component boundaries intact; do not import **off-chain/src/**.
- The current UI state, sample balances, price shocks, and confirmation text
  are illustrative. They do not represent wallet signatures, submitted
  transactions, or chain state.
- The oracle display is read-only. See the [oracle integration note](../integrations/oracle.md);
  the validator, not the displayed quote, decides whether settlement is valid.

## Work sequence

1. Read the [product brief](../product/PRODUCT.md) and
   [escrow protocol](../protocol/ada-usd-escrow.md) before implementing a flow.
2. Connect CIP-30 wallets for the client and worker roles. Build transactions
   through the package API and have the connected wallet sign them.
3. Implement create, worker delivery, client top-up, client release, and
   deadline refund. Preserve the datum and the validator's single-continuation
   rules.
4. For release, include the configured oracle NFT reference input and the
   corresponding inline datum. Treat public or simulated prices as display
   data only.
5. Submit transactions through the configured provider and wait for provider
   inclusion before showing an agreement-state change or transaction hash.
6. Keep provider API keys and signing material server-side or in ignored local
   environment files. Document variable names in the appropriate
   **.env.example**; never expose secrets through Vite **VITE_** variables.

## Acceptance checks

- Client creates an ADA-only escrow and the worker can locate its inline datum.
- Worker delivery records a 32-byte hash while funds remain locked.
- Client release pays the agreed amount and returns surplus; an insufficient
  balance cannot result in partial settlement.
- Top-up preserves the agreed datum and consolidates one escrow UTxO.
- Client refund is accepted only after the deadline.
- Wrong roles, invalid delivery hashes, stale or missing oracle NFTs, duplicate
  continuations, and recreated release outputs are rejected.
- The UI reports success only after the provider observes the submitted
  transaction.

Before a user-facing Preprod rehearsal, follow the
[testing and Preprod runbook](../runbooks/testing-and-preprod.md). The current
escrow-specific devnet end-to-end scenario and live Preprod flow are pending.
