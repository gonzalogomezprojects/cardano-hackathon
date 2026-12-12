# Archived ADA-Escrow source reference

This folder preserves the source Aiken modules and the former Preprod service
implementation from local source checkout commit `4ce0051`. It is archival
reference only: it is not a build component and must not be used as the
contract authority. The active protocol is under the repository's root
`on-chain/` and `off-chain/` components.

The original compiled `plutus.json`, prebuilt contract ZIP, and embedded
compiled validator constants are preserved here for historical completeness.
They are not build inputs and must not be imported or used to deploy scripts.
Rebuild the canonical blueprint with the root Aiken component; the active ABI
comes only from the root `blueprint/plutus.json` generated from the active
validator source.

The generated compiled validator summary is archived as `.disabled`. The
prebuilt contract ZIP remains in `frontend/public/ada-escrow-aiken-contracts.zip`.
