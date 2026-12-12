# ADA Escrow frontend

React/Vite demo, Express API, oracle display, and migrated browser-extension
source. Run commands from the repository root. This component is not a live
escrow wallet.

## Run locally

Install frontend dependencies with Bun, then use the component tasks:

- Build: just -f frontend/Justfile build
- Type-check: just -f frontend/Justfile test
- Development server: just -f frontend/Justfile dev

The root just build and just test also include the frontend.

## Current limits

Agreement state, sample balances, price movements, transaction previews, and
confirmation text are illustrative browser state. They do not create or confirm
Cardano transactions. CIP-30 transaction actions are disabled pending an
integration with the built off-chain package and the active escrow blueprint.
The API's oracle route is read-only and does not authorize settlement.

The migrated marketplace, tangible-product, and stablecoin views remain in the
demo UI but are outside the ADA-only service escrow MVP and its on-chain
protocol.

The legacy embedded-wallet approval flow and old Preprod transaction path must
not be used as real signatures. Provider keys and signing material stay outside
Vite client variables.

The browser-extension source is under **frontend/browser-extension/**. The
checked-in ZIPs are retained demo archives; the source directory is the
extension source of truth.

## Related documentation

- [Documentation index](../docs/README.md)
- [Frontend integration handoff](../docs/handoffs/frontend-integration.md)
- [Oracle integration note](../docs/integrations/oracle.md)
- [Escrow protocol](../docs/protocol/ada-usd-escrow.md)
- [Testing and Preprod runbook](../docs/runbooks/testing-and-preprod.md)
