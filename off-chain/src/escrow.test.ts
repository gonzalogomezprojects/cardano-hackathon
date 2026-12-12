import { describe, expect, it } from "vitest";
import { calculateEscrowRelease, calculateLovelaceForUsd, splitEscrowFunds } from "./escrow.js";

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
