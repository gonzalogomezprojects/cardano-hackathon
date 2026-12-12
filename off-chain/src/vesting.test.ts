import { describe, expect, it } from "vitest";
import { createServiceVesting, getServiceVestingParts } from "./vesting.js";

const BENEFICIARY = "a".repeat(56);
const LOCKER = "b".repeat(56);

describe("ContractsLibrary service vesting", () => {
  const agreement = {
    beneficiaryPkh: BENEFICIARY,
    lockerPkh: LOCKER,
    amountLovelace: 120_000_000n,
    startTime: 1_800_000_000_000,
    endTime: 1_800_086_400_000,
    recoveryTime: 1_800_172_800_000,
    networkId: 0,
  };

  it("creates an ADA-only schedule with valid service and recovery dates", () => {
    const vesting = createServiceVesting(agreement);
    expect(vesting.datum.vesting).toEqual([
      { policyId: "", assetName: "", total: 120_000_000n },
    ]);
    expect(vesting.datum.beneficiary).toEqual({ kind: "key", hash: BENEFICIARY });
    expect(vesting.datum.locker).toEqual({ kind: "key", hash: LOCKER });
    expect(vesting.scriptAddress).toMatch(/^addr_test/);
  });

  it("rejects malformed roles, non-positive amounts, and invalid timelines", () => {
    expect(() => createServiceVesting({ ...agreement, amountLovelace: 0n })).toThrow();
    expect(() => createServiceVesting({ ...agreement, beneficiaryPkh: "bad" })).toThrow();
    expect(() => createServiceVesting({ ...agreement, endTime: agreement.startTime })).toThrow();
    expect(() => createServiceVesting({ ...agreement, recoveryTime: agreement.endTime })).toThrow();
  });

  it("returns official ContractsLibrary transaction parts for lock, claim, and recovery", () => {
    const vesting = createServiceVesting(agreement);
    const utxo = {
      input: { txHash: "c".repeat(64), outputIndex: 0 },
      output: {
        address: vesting.scriptAddress,
        amount: [{ unit: "lovelace", quantity: agreement.amountLovelace.toString() }],
        plutusData: "d87980",
      },
    } as never;

    expect(vesting.lockParts.length).toBeGreaterThan(0);
    expect(getServiceVestingParts({ action: "claim", vesting, utxo, validFrom: agreement.endTime }).length).toBeGreaterThan(0);
    expect(getServiceVestingParts({ action: "recover", vesting, utxo, validFrom: agreement.recoveryTime }).length).toBeGreaterThan(0);
  });
});
