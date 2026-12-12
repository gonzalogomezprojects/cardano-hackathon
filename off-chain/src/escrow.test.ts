import { describe, expect, it, vi } from "vitest";
import type { BuiltTx, TxBuilder, TxWallet, UTxO } from "@meshsdk/core";
import type { GiftCardProvider } from "./contract.js";
import {
  calculateEscrowRelease,
  calculateLovelaceForUsd,
  EscrowContract,
  splitEscrowFunds,
} from "./escrow.js";

vi.mock("@meshsdk/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@meshsdk/core")>();
  return {
    ...actual,
    applyParamsToScript: vi.fn(() => "parameterized-script"),
    output: vi.fn((action: unknown) => action),
    spend: { plutus: vi.fn((action: unknown) => action) },
    guard: { pubKey: vi.fn((action: unknown) => action) },
    referenceInput: vi.fn((action: unknown) => action),
    validity: vi.fn((action: unknown) => action),
  };
});

const SCRIPT_ADDRESS = "addr_test1_script";
const CLIENT_ADDRESS = "addr_test1_client";
const WORKER_ADDRESS = "addr_test1_worker";
const ORACLE_POLICY_ID = "a".repeat(56);
const ORACLE_ASSET_NAME_HEX = "4144415f5553445f4f5241434c45";
const CLIENT_PKH = "b".repeat(56);
const WORKER_PKH = "c".repeat(56);
const ESCROW_DATUM_CBOR = "d87980";

function makeEscrowUtxo(overrides: Partial<UTxO["output"]> = {}): UTxO {
  return {
    input: { txHash: "1".repeat(64), outputIndex: 0 },
    output: {
      address: SCRIPT_ADDRESS,
      amount: [{ unit: "lovelace", quantity: "250000000" }],
      plutusData: ESCROW_DATUM_CBOR,
      ...overrides,
    },
  } as UTxO;
}

function makeContract() {
  let lastActions: unknown[] = [];
  const builder = {
    scriptAddress: vi.fn(() => SCRIPT_ADDRESS),
    build: vi.fn(async (actions: unknown[]) => {
      lastActions = actions;
      return {} as BuiltTx;
    }),
  } as unknown as TxBuilder;
  const wallet = {} as TxWallet;
  const provider = {} as GiftCardProvider;
  const contract = new EscrowContract(builder, provider, wallet, {
    validatorCode: "source-validator-code",
    oraclePolicyId: ORACLE_POLICY_ID,
    oracleAssetNameHex: ORACLE_ASSET_NAME_HEX,
  });
  return {
    contract,
    builder,
    labels: () => lastActions.map((action) => (action as { label?: string }).label),
  };
}

describe("Escrow ADA/USD calculations", () => {
  it("converts USD cents using integer oracle micros", () => {
    expect(calculateLovelaceForUsd(10_000n, 500_000n)).toBe(200_000_000n);
  });
  it("pays the agreed USD value and returns all surplus", () => {
    expect(splitEscrowFunds(10_000n, 250_000_000n, 500_000n)).toEqual({ workerLovelace: 200_000_000n, feeLovelace: 0n, clientRefundLovelace: 50_000_000n });
  });
  it("refuses partial release when price moves and escrow is insufficient", () => {
    expect(() => splitEscrowFunds(10_000n, 250_000_000n, 250_000n)).toThrow("Escrow is insufficient");
  });
  it("rejects invalid amount and oracle values", () => {
    expect(() => calculateLovelaceForUsd(0n, 1n)).toThrow("positive");
    expect(() => calculateLovelaceForUsd(1n, 0n)).toThrow("positive");
  });
  it("builds a release summary", () => {
    expect(calculateEscrowRelease(100, 250, 0.5)).toEqual({ amountUsdCents: 10_000n, oraclePriceMicros: 500_000n, workerLovelace: 200_000_000n, feeLovelace: 0n, clientRefundLovelace: 50_000_000n });
  });
});

describe("Escrow MeshJS transaction builders", () => {
  it("builds a client-funded escrow and a worker delivery without signing", async () => {
    const { contract, builder, labels } = makeContract();

    await contract.create({
      clientPaymentKeyHash: CLIENT_PKH,
      workerPaymentKeyHash: WORKER_PKH,
      amountUsdCents: 10_000n,
      deadlinePosixMs: 2_000_000n,
      lockedLovelace: 250_000_000n,
    });
    expect(labels()).toContain("escrow");

    await contract.deliver(makeEscrowUtxo(), {
      deliveryHashHex: "d".repeat(64),
      clientPaymentKeyHash: CLIENT_PKH,
      workerPaymentKeyHash: WORKER_PKH,
      amountUsdCents: 10_000n,
      deadlinePosixMs: 2_000_000n,
    });
    expect(labels()).toContain("escrow-delivery");
    expect(labels()).toContain("escrow-delivered");
    expect(builder.build).toHaveBeenCalledTimes(2);
  });

  it("builds release only when the exact configured oracle NFT is referenced", async () => {
    const { contract, builder, labels } = makeContract();
    const escrow = makeEscrowUtxo();
    const oracleReference = {
      input: { txHash: "2".repeat(64), outputIndex: 0 },
      output: {
        address: "addr_test1_oracle",
        amount: [{ unit: `${ORACLE_POLICY_ID}${ORACLE_ASSET_NAME_HEX}`, quantity: "1" }],
        plutusData: ESCROW_DATUM_CBOR,
      },
    } as UTxO;

    await contract.release(escrow, {
      amountUsdCents: 10_000n,
      oraclePriceMicros: 500_000n,
      clientAddress: CLIENT_ADDRESS,
      workerAddress: WORKER_ADDRESS,
      clientPkh: CLIENT_PKH,
      oracleReference,
    });

    expect(labels()).toContain("escrow-release");
    expect(labels()).toContain("worker-payment");
    expect(labels()).toContain("client-refund");
    expect(builder.build).toHaveBeenCalledTimes(1);

    const wrongOracle = {
      ...oracleReference,
      output: { ...oracleReference.output, amount: [{ unit: "deadbeef", quantity: "1" }] },
    } as UTxO;
    expect(() =>
      contract.release(escrow, {
        amountUsdCents: 10_000n,
        oraclePriceMicros: 500_000n,
        clientAddress: CLIENT_ADDRESS,
        workerAddress: WORKER_ADDRESS,
        clientPkh: CLIENT_PKH,
        oracleReference: wrongOracle,
      }),
    ).toThrow("configured oracle NFT");
    expect(builder.build).toHaveBeenCalledTimes(1);
  });

  it("builds deadline refunds and datum-preserving top-ups", async () => {
    const { contract, labels } = makeContract();

    await contract.refund(makeEscrowUtxo(), {
      clientAddress: CLIENT_ADDRESS,
      clientPkh: CLIENT_PKH,
      deadlinePosixMs: 2_000_000n,
    });
    expect(labels()).toContain("escrow-refund");

    await contract.topUp(makeEscrowUtxo(), {
      additionalLovelace: 50_000_000n,
      clientPkh: CLIENT_PKH,
    });
    expect(labels()).toContain("escrow-top-up");
    expect(labels()).toContain("escrow-topped-up");
  });
});
