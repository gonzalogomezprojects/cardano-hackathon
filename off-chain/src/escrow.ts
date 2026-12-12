import { applyParamsToScript, BuiltTx, deserializeDatum, mConStr0, mConStr1, mConStr2, mConStr3, output, spend, TxBuilder, UTxO, TxWallet, guard, referenceInput, validity } from "@meshsdk/core";
import type { GiftCardProvider } from "./contract.js";
import { bundledBlueprint, LANGUAGE_VERSION } from "./contract.js";

export type EscrowReleaseSplit = {
  workerLovelace: bigint;
  feeLovelace: bigint;
  clientRefundLovelace: bigint;
};

export function calculateLovelaceForUsd(amountUsdCents: bigint, priceUsdMicros: bigint): bigint {
  if (amountUsdCents <= 0n || priceUsdMicros <= 0n) {
    throw new Error("Amount and oracle price must be positive");
  }
  return (amountUsdCents * 10_000_000_000n) / priceUsdMicros;
}

export function splitEscrowFunds(
  amountUsdCents: bigint,
  lockedLovelace: bigint,
  priceUsdMicros: bigint,
): EscrowReleaseSplit {
  if (lockedLovelace < 0n) throw new Error("Escrow values cannot be negative");
  const workerLovelace = calculateLovelaceForUsd(amountUsdCents, priceUsdMicros);
  const feeLovelace = 0n;
  if (lockedLovelace < workerLovelace + feeLovelace) {
    throw new Error("Escrow is insufficient; top up and verify the oracle price before release");
  }
  return { workerLovelace, feeLovelace, clientRefundLovelace: lockedLovelace - workerLovelace - feeLovelace };
}

export function calculateEscrowRelease(amountUsd: number, lockedAda: number, oraclePriceUsd: number) {
  if (![amountUsd, lockedAda, oraclePriceUsd].every(Number.isFinite)) {
    throw new Error("Escrow inputs must be finite numbers");
  }
  if (amountUsd <= 0 || lockedAda < 0 || oraclePriceUsd <= 0) {
    throw new Error("Amount and oracle price must be positive; locked ADA cannot be negative");
  }
  const amountUsdCents = BigInt(Math.round(amountUsd * 100));
  const priceMicros = BigInt(Math.round(oraclePriceUsd * 1_000_000));
  const lockedLovelace = BigInt(Math.round(lockedAda * 1_000_000));
  const split = splitEscrowFunds(amountUsdCents, lockedLovelace, priceMicros);
  return { amountUsdCents, oraclePriceMicros: priceMicros, ...split };
}

export type EscrowValidators = { escrow: string };
export function getEscrowValidator(blueprint: { validators: { title: string; compiledCode: string }[] }): string {
  const found = blueprint.validators.find((v) => v.title.endsWith(".escrow.spend"));
  if (!found) throw new Error("Validator escrow.spend not found in the bundled blueprint");
  return found.compiledCode;
}
export function getBundledEscrowValidator(): string {
  if (bundledBlueprint === null) throw new Error("No blueprint bundled; build the on-chain component first");
  return getEscrowValidator(bundledBlueprint);
}

export type EscrowConfig = {
  validatorCode: string;
  oraclePolicyId: string;
  oracleAssetNameHex: string;
};

export type CreateEscrowParams = {
  clientPaymentKeyHash: string;
  workerPaymentKeyHash: string;
  amountUsdCents: bigint;
  deadlinePosixMs: bigint;
  lockedLovelace: bigint;
};

/** Browser-safe Mesh transaction builders. They return unsigned transactions; the wallet must sign and submit them. */
export class EscrowContract {
  private readonly scriptCode: string;
  private readonly address: string;
  constructor(private readonly builder: TxBuilder, private readonly provider: GiftCardProvider, private readonly wallet: TxWallet, private readonly config: EscrowConfig) {
    if (!/^[0-9a-f]{56}$/i.test(config.oraclePolicyId)) throw new Error("Oracle policy id must be a 28-byte hex value");
    if (!/^[0-9a-f]+$/i.test(config.oracleAssetNameHex)) throw new Error("Oracle asset name must be hex");
    this.scriptCode = applyParamsToScript(config.validatorCode, [config.oraclePolicyId, config.oracleAssetNameHex]);
    this.address = builder.scriptAddress({ code: this.scriptCode, version: LANGUAGE_VERSION });
  }

  getScriptAddress(): string { return this.address; }

  create(params: CreateEscrowParams): Promise<BuiltTx> {
    if (params.amountUsdCents <= 0n || params.lockedLovelace <= 0n) throw new Error("Escrow amount and deposit must be positive");
    if (!/^[0-9a-f]{56}$/i.test(params.clientPaymentKeyHash) || !/^[0-9a-f]{56}$/i.test(params.workerPaymentKeyHash)) throw new Error("Payment key hashes must be 28-byte hex values");
    const datum = mConStr0([params.clientPaymentKeyHash, params.workerPaymentKeyHash, params.amountUsdCents, params.deadlinePosixMs, mConStr0([])]);
    return this.builder.build([output({ address: this.address, value: { lovelace: params.lockedLovelace }, datum: { type: "inline", data: datum }, label: "escrow" })], { payer: this.wallet });
  }

  deliver(utxo: UTxO, params: { deliveryHashHex: string; clientPaymentKeyHash: string; workerPaymentKeyHash: string; amountUsdCents: bigint; deadlinePosixMs: bigint }): Promise<BuiltTx> {
    const { deliveryHashHex } = params;
    if (!/^[0-9a-f]{64}$/i.test(deliveryHashHex)) throw new Error("Delivery evidence must be a 32-byte SHA-256 hash");
    const state = mConStr1([deliveryHashHex]);
    const datum = mConStr0([params.clientPaymentKeyHash, params.workerPaymentKeyHash, params.amountUsdCents, params.deadlinePosixMs, state]);
    if (!/^[0-9a-f]{56}$/i.test(params.workerPaymentKeyHash) || !/^[0-9a-f]{56}$/i.test(params.clientPaymentKeyHash)) throw new Error("Payment key hashes must be 28-byte hex values");
    return this.builder.build([spend.plutus({ utxo, script: { code: this.scriptCode, version: LANGUAGE_VERSION }, redeemer: { data: mConStr0([deliveryHashHex]) }, label: "escrow-delivery" }), guard.pubKey({ keyHash: params.workerPaymentKeyHash }), output({ address: this.address, value: utxo.output.amount, datum: { type: "inline", data: datum }, label: "escrow-delivered" })], { payer: this.wallet });
  }

  release(utxo: UTxO, params: { amountUsdCents: bigint; oraclePriceMicros: bigint; clientAddress: string; workerAddress: string; clientPkh: string; oracleReference: UTxO }): Promise<BuiltTx> {
    const locked = BigInt(utxo.output.amount.find((a) => a.unit === "lovelace")?.quantity ?? "0");
    const split = splitEscrowFunds(params.amountUsdCents, locked, params.oraclePriceMicros);
    const oracleUnit = this.config.oraclePolicyId + this.config.oracleAssetNameHex;
    if (!params.oracleReference.output.amount.some((a) => a.unit === oracleUnit && BigInt(a.quantity) === 1n)) throw new Error("Reference input does not carry the configured oracle NFT");
    const now = Date.now();
    return this.builder.build([
      spend.plutus({ utxo, script: { code: this.scriptCode, version: LANGUAGE_VERSION }, redeemer: { data: mConStr1([]) }, label: "escrow-release" }),
      referenceInput({ utxo: params.oracleReference }),
      guard.pubKey({ keyHash: params.clientPkh }),
      validity({ from: now, until: now + 300_000 }),
      output({ address: params.workerAddress, value: { lovelace: split.workerLovelace }, label: "worker-payment" }),
      ...(split.clientRefundLovelace > 0n ? [output({ address: params.clientAddress, value: { lovelace: split.clientRefundLovelace }, label: "client-refund" })] : []),
    ], { payer: this.wallet });
  }

  refund(utxo: UTxO, params: { clientAddress: string; clientPkh: string; deadlinePosixMs: bigint }): Promise<BuiltTx> {
    return this.builder.build([
      spend.plutus({ utxo, script: { code: this.scriptCode, version: LANGUAGE_VERSION }, redeemer: { data: mConStr2([]) }, label: "escrow-refund" }),
      guard.pubKey({ keyHash: params.clientPkh }),
      validity({ from: params.deadlinePosixMs + 1n }),
      output({ address: params.clientAddress, value: utxo.output.amount, label: "client-refund" }),
    ], { payer: this.wallet });
  }

  /** Add ADA to an existing escrow without changing its datum or status. */
  topUp(utxo: UTxO, params: { additionalLovelace: bigint; clientPkh: string }): Promise<BuiltTx> {
    if (params.additionalLovelace <= 0n) throw new Error("Top-up amount must be positive");
    if (!/^[0-9a-f]{56}$/i.test(params.clientPkh)) throw new Error("Client payment key hash must be 28-byte hex");
    const nativeAssets = utxo.output.amount.filter((asset) => asset.unit !== "lovelace" && BigInt(asset.quantity) !== 0n);
    if (nativeAssets.length !== 0) throw new Error("Escrow top-up only supports ADA-only inputs");
    if (!utxo.output.plutusData) throw new Error("Escrow UTxO must have an inline datum");
    const currentLovelace = BigInt(utxo.output.amount.find((asset) => asset.unit === "lovelace")?.quantity ?? "0");
    return this.builder.build([
      spend.plutus({ utxo, script: { code: this.scriptCode, version: LANGUAGE_VERSION }, redeemer: { data: mConStr3([]) }, label: "escrow-top-up" }),
      guard.pubKey({ keyHash: params.clientPkh }),
      output({ address: this.address, value: { lovelace: currentLovelace + params.additionalLovelace }, datum: { type: "inline", data: deserializeDatum(utxo.output.plutusData) }, label: "escrow-topped-up" }),
    ], { payer: this.wallet });
  }

  findEscrow(txHash: string) { return this.provider.fetchUTxOs(txHash).then((utxos) => utxos.find((u) => u.output.address === this.address && u.output.plutusData !== undefined)); }
}
