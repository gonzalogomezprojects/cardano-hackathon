# Protocol specification

This folder holds the protocol and product specifications for cardano. These
Markdown documents describe product intent, acceptance criteria, and protocol
rules; they are not executed or built.

Use the product brief to guide scope and acceptance. Treat its criteria as
unverified until implementation and evidence show they pass. Use the protocol
specifications to design validator changes and review them against code. If
code and a specification disagree, flag the discrepancy instead of silently
choosing one.

## Conventions

- Keep one document per protocol or feature.
- Each protocol document should describe actors, assets, validators,
  transactions, and invariants.
- Keep protocol specifications in step with validator changes.
- Formal, machine-checked specifications belong to the formal-methods
  component, not here.

## Documents

- [`PRODUCT.md`](PRODUCT.md): current ContractsLibrary linear-vesting service
  payment scope and hackathon evidence checklist.
- [`ada-usd-escrow.md`](ada-usd-escrow.md): archived first product direction;
  not the active protocol or deployment target.
- [`giftcard.md`](giftcard.md): the gift-card example protocol shipped with the
  generated project; retained as scaffold reference, not the product target.
