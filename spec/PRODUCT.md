# Cardano service payment vesting

## Product direction

The MVP helps a client pre-fund a single service agreement in ADA and release
payment to the service provider gradually over an agreed time window. The
on-chain vesting schedule is enforced by the Linear Vesting contract from
IOG's ContractsLibrary. The beneficiary can claim vested ADA as time passes;
after the recovery time, the client can recover the remaining balance.

This replaces the earlier ADA/USD escrow proposal. It does not hold payment
until client approval, verify delivery evidence, use an oracle, resolve
disputes, or support partial service milestones. The payment becomes
time-claimable according to the schedule whether or not the client confirms
delivery. Users must understand this before signing.

## Service flow

1. Client and provider agree on the service, ADA amount, vesting start/end, and
client recovery time. Require `start < end < recovery`.
2. Client funds the ContractsLibrary vesting script with the exact ADA amount.
3. Provider claims the vested share over time. ContractsLibrary builds the
   continuation output and enforces the schedule on chain.
4. After recovery time, the client may cancel and recover the remaining ADA.

MVP limitations: one ADA asset, one beneficiary, one locker, linear schedule,
no fee, no USD denomination, no dispute arbitration, and no production funds.

## ContractsLibrary use

The off-chain package pins `@contracts-library/meshjs` 0.2.0 and uses its
`lockParts`, `claimParts`, `cancelParts`, `vestingScriptAddress`, and published
vesting validator implementation. The product-specific adapter only validates
service roles and dates, constructs the ADA-only datum, and delegates
transaction parts to the library. The earlier custom ADA/USD escrow remains
archived and is not the active product contract.

## Hackathon evidence

| Criterion | Evidence required | Status |
|---|---|---|
| Technical execution | Clean build, tests, and vesting devnet E2E | Off-chain build/typecheck pass; 13 off-chain tests pass; devnet E2E pending |
| Innovation | Service payment schedule demo and user evidence | MVP direction defined; user validation not recorded |
| Completion | One-command frontend flow on Preprod | Pending CIP-30 integration and Preprod rehearsal |
| Security | Library validator, adversarial scenarios, test-network proof | Uses published ContractsLibrary validator; project-specific devnet/Preprod tests pending |
| Required tools | `cardano-init` scaffold and meaningful ContractsLibrary use | Scaffold commit `15923e4`; ContractsLibrary MeshJS package pinned and called by the service adapter |

The historical frontend migration and archived source are pre-existing work;
only the new service-vesting adapter, its product integration, and verified
tests should be presented as hackathon functionality.
