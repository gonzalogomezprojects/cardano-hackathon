# Documentation index

Use this page to find the right source before changing behavior, implementation,
or deployment steps.

## Sources of truth

| Topic | Canonical source | What it owns |
|---|---|---|
| Product intent and acceptance | [Product brief](product/PRODUCT.md) | Users, scope, acceptance criteria, open decisions |
| Escrow behavior | [Escrow protocol](protocol/ada-usd-escrow.md) | Actors, datum, validator rules, transaction invariants |
| Verified project status | [Root README](../README.md#current-status) | Current implementation and test evidence, team, provenance |
| Build, test, devnet, and Preprod procedure | [Testing and Preprod runbook](runbooks/testing-and-preprod.md) | Commands, prerequisites, security checks, delivery evidence |
| Oracle integration | [Oracle integration note](integrations/oracle.md) | Active contract interface and clearly labeled historical notes |
| Frontend implementation handoff | [Frontend handoff](handoffs/frontend-integration.md) | Current UI limits and the next integration steps |
| Scaffold example | [Gift card reference](reference/giftcard-scaffold.md) | Generated example only; not the product protocol |
| Planificación del equipo | [Backlog por features (español)](plans/team-feature-backlog.md) | Tareas con ID, responsable, estado, dependencias y criterio de aceptación |

When sources disagree, use the product brief for intent, the protocol document
for intended on-chain rules, and the active source plus passing tests for
implemented behavior. Report the mismatch and update the relevant document in
the same change. A runbook describes how to verify a result; it does not prove
that the steps have passed.

## Read by task

| If you are… | Read first |
|---|---|
| Changing product scope or acceptance | Product brief, then root README status |
| Changing a validator or transaction builder | Escrow protocol, relevant source, tests, then testing runbook |
| Running unit tests, devnet, or Preprod | Testing and Preprod runbook; for Yaci commands, also the [devnet guide](../devnet/README.md) |
| Changing the wallet UI or API seam | [Frontend guide](../frontend/README.md), frontend handoff, escrow protocol |
| Working on oracle data | Oracle integration note, escrow protocol, then testing runbook |
| Reviewing the generated GiftCard sample | Gift card reference; do not treat it as the service escrow spec |
| Preparing a delivery | Root README, testing runbook, product brief |
| Repartir el trabajo del equipo | [Backlog por features](plans/team-feature-backlog.md), luego el Product y el runbook correspondiente |

## Component guides

- [Frontend](../frontend/README.md): UI/API responsibilities, current demo limits, component commands.
- [Devnet](../devnet/README.md): Yaci DevKit lifecycle and local connection variables.
- [Agent instructions](../AGENTS.md): repository invariants and implementation workflow.
- [Legacy source archive](../legacy-source/ADA-Escrow/README.md): provenance only; archived files are not build inputs.
