# Archived ADA-Escrow source reference

This folder preserves the source Aiken modules and the former Preprod service
implementation from local source checkout commit `4ce0051`. It is archival
reference only: it is not a build component and must not be used as the
contract authority. The active protocol is under the repository's root
`on-chain/` and `off-chain/` components.

The compiled `plutus.json`, prebuilt contract ZIP, and embedded compiled
validator constants were intentionally excluded. Rebuild the canonical
blueprint with the root Aiken component.
The generated compiled validator summary is archived as `.disabled` only for historical completeness. Do not import it or use it to deploy scripts; the active ABI comes from `blueprint/plutus.json` built by the root Aiken component.
