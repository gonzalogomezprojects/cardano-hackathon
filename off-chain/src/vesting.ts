import {
  cancelParts,
  claimParts,
  lockParts,
  vestingScriptAddress,
  type VestingDatum,
} from "@contracts-library/meshjs";
import type { PartEntry, UTxO } from "@meshsdk/core";

export type ServiceVestingParams = {
  beneficiaryPkh: string;
  lockerPkh: string;
  amountLovelace: bigint;
  startTime: number;
  endTime: number;
  recoveryTime: number;
  networkId: 0 | 1;
};

export type ServiceVesting = {
  datum: VestingDatum;
  scriptAddress: string;
  lockParts: PartEntry[];
  networkId: 0 | 1;
};

const isPaymentKeyHash = (hash: string) => /^[0-9a-f]{56}$/i.test(hash);

/** Create the official ContractsLibrary ADA vesting schedule for a service agreement. */
export function createServiceVesting(params: ServiceVestingParams): ServiceVesting {
  if (!isPaymentKeyHash(params.beneficiaryPkh) || !isPaymentKeyHash(params.lockerPkh)) {
    throw new Error("Beneficiary and locker must be 28-byte payment key hashes");
  }
  if (params.beneficiaryPkh.toLowerCase() === params.lockerPkh.toLowerCase()) {
    throw new Error("Service beneficiary and client locker must be different wallets");
  }
  if (params.amountLovelace <= 0n) throw new Error("Vesting amount must be positive");
  if (
    !Number.isSafeInteger(params.startTime) ||
    !Number.isSafeInteger(params.endTime) ||
    !Number.isSafeInteger(params.recoveryTime) ||
    params.startTime >= params.endTime ||
    params.endTime >= params.recoveryTime
  ) {
    throw new Error("Vesting dates must satisfy start < end < recovery");
  }

  const datum: VestingDatum = {
    beneficiary: { kind: "key", hash: params.beneficiaryPkh.toLowerCase() },
    locker: { kind: "key", hash: params.lockerPkh.toLowerCase() },
    vesting: [{ policyId: "", assetName: "", total: params.amountLovelace }],
    startTime: params.startTime,
    endTime: params.endTime,
    recoveryTime: params.recoveryTime,
  };

  return {
    datum,
    scriptAddress: vestingScriptAddress(params.networkId),
    lockParts: lockParts({
      datum,
      networkId: params.networkId,
      lockAssets: [{ unit: "lovelace", quantity: params.amountLovelace.toString() }],
    }),
    networkId: params.networkId,
  };
}

/** Build ContractsLibrary claim or post-recovery refund parts for one vesting UTxO. */
export function getServiceVestingParts(params: {
  action: "claim" | "recover";
  vesting: ServiceVesting;
  utxo: UTxO;
  validFrom: number;
}): PartEntry[] {
  if (!Number.isSafeInteger(params.validFrom)) throw new Error("validFrom must be a safe POSIX millisecond value");
  if (params.action === "recover") {
    if (params.validFrom < params.vesting.datum.recoveryTime) {
      throw new Error("Client recovery is unavailable before the recovery time");
    }
    return cancelParts({ vestingUtxo: params.utxo, datum: params.vesting.datum, validFrom: params.validFrom });
  }
  if (params.validFrom < params.vesting.datum.startTime) {
    throw new Error("Beneficiary claims are unavailable before vesting starts");
  }
  return claimParts({ vestingUtxo: params.utxo, datum: params.vesting.datum, validFrom: params.validFrom });
}
