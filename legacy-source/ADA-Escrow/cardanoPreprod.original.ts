import { Buffer } from 'buffer';
import { Blaze, Blockfrost, Core, WebWallet } from '@blaze-cardano/sdk';
import { PREPROD_VALIDATOR } from '../data/compiledPlutusBlueprint';

// Ensure Buffer global is available for Cardano CBOR / address utilities in browser
if (typeof globalThis.Buffer === 'undefined') {
  (globalThis as unknown as { Buffer: typeof Buffer }).Buffer = Buffer;
}

const REF_SCRIPT_STORAGE_KEY = 'ada_escrow_preprod_ref_script_v1';

export interface PreprodServerStatus {
  configured: boolean;
  network: string;
  explorerBaseUrl: string;
  faucetUrl: string;
}

export interface DetectedRealCip30Wallet {
  key: string;
  name: string;
  icon?: string;
  apiVersion?: string;
}

export interface ConnectedPreprodWallet {
  key: string;
  name: string;
  icon?: string;
  networkId: number;
  isPreprod: boolean;
  address: string;
  paymentKeyHash: string;
  balanceLovelace: string;
  balanceAda: number;
}

export interface PublishedReferenceScript {
  txHash: string;
  outputIndex: number;
  scriptHash: string;
  scriptAddress: string;
  deployedAt: string;
  deployedByAddress: string;
}

export interface PreprodTxResult {
  txHash: string;
  utxoRef: string;
  explorerUrl: string;
  scriptAddress: string;
}

export interface ScriptChainStats {
  utxoCount: number;
  totalLockedAda: number;
  latestTxHashes: string[];
}

const KNOWN_REAL_WALLET_KEYS = [
  'lace',
  'eternl',
  'vespr',
  'nami',
  'typhoncip30',
  'gerowallet',
  'flint',
  'begin',
  'nufi',
  'yoroi',
];

function getCardanoNamespace(): Record<string, any> | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { cardano?: Record<string, any> }).cardano;
}

export async function fetchPreprodServerStatus(): Promise<PreprodServerStatus> {
  try {
    const res = await fetch('/api/preprod/status', {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return {
        configured: false,
        network: 'cardano-preprod',
        explorerBaseUrl: 'https://preprod.cardanoscan.io',
        faucetUrl: 'https://docs.cardano.org/cardano-testnets/tools/faucet',
      };
    }
    return (await res.json()) as PreprodServerStatus;
  } catch {
    return {
      configured: false,
      network: 'cardano-preprod',
      explorerBaseUrl: 'https://preprod.cardanoscan.io',
      faucetUrl: 'https://docs.cardano.org/cardano-testnets/tools/faucet',
    };
  }
}

export function detectRealExternalWallets(): DetectedRealCip30Wallet[] {
  const ns = getCardanoNamespace();
  if (!ns) return [];

  const found: DetectedRealCip30Wallet[] = [];
  const seen = new Set<string>();

  for (const key of KNOWN_REAL_WALLET_KEYS) {
    const provider = ns[key];
    if (provider && typeof provider.enable === 'function') {
      seen.add(key);
      found.push({
        key,
        name: String(provider.name || key),
        icon: typeof provider.icon === 'string' ? provider.icon : undefined,
        apiVersion: typeof provider.apiVersion === 'string' ? provider.apiVersion : undefined,
      });
    }
  }

  for (const [key, provider] of Object.entries(ns)) {
    if (seen.has(key) || key === 'adaEscrow') continue;
    if (provider && typeof provider === 'object' && typeof provider.enable === 'function') {
      found.push({
        key,
        name: String(provider.name || key),
        icon: typeof provider.icon === 'string' ? provider.icon : undefined,
        apiVersion: typeof provider.apiVersion === 'string' ? provider.apiVersion : undefined,
      });
    }
  }

  return found;
}

export function getPreprodPlutusV3Script(): Core.Script {
  return Core.Script.newPlutusV3Script(
    new Core.PlutusV3Script(Core.HexBlob(PREPROD_VALIDATOR.compiledCode)),
  );
}

export function getPreprodScriptAddress(): Core.Address {
  const script = getPreprodPlutusV3Script();
  return Core.addressFromCredential(
    Core.NetworkId.Testnet,
    Core.Credential.fromCore({
      type: Core.CredentialType.ScriptHash,
      hash: script.hash(),
    }),
  );
}

export function createProxyBlockfrostProvider(): Blockfrost {
  const provider = new Blockfrost({
    network: 'cardano-preprod',
    // Key is injected strictly server-side by /api/blockfrost/* Express proxy
    projectId: 'server-side-proxy',
  });
  provider.url = '/api/blockfrost/';
  return provider;
}

export function getStoredReferenceScript(): PublishedReferenceScript | null {
  try {
    const raw = localStorage.getItem(REF_SCRIPT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PublishedReferenceScript;
    if (parsed.scriptHash !== PREPROD_VALIDATOR.hash) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredReferenceScript(record: PublishedReferenceScript): void {
  try {
    localStorage.setItem(REF_SCRIPT_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // ignore storage quota
  }
}

export function clearStoredReferenceScript(): void {
  try {
    localStorage.removeItem(REF_SCRIPT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function isValidPreprodBech32Address(bech32: string): boolean {
  if (!bech32 || !bech32.startsWith('addr_test1')) return false;
  try {
    const addr = Core.Address.fromBech32(bech32);
    return Boolean(addr.getProps().paymentPart?.hash);
  } catch {
    return false;
  }
}

function extractPaymentKeyHash(bech32: string): string {
  const addr = Core.Address.fromBech32(bech32);
  const paymentPart = addr.getProps().paymentPart;
  if (!paymentPart?.hash) {
    throw new Error(`La dirección ${bech32} no contiene un Payment Key Hash válido.`);
  }
  return String(paymentPart.hash);
}

function posixMsToPreprodSlot(posixMs: number): Core.Slot {
  const cfg = Core.SLOT_CONFIG_NETWORK.Preprod;
  const deltaSlots = Math.floor((posixMs - cfg.zeroTime) / cfg.slotLength);
  return Core.Slot(Math.max(cfg.zeroSlot, cfg.zeroSlot + deltaSlots));
}

function normalizeHash32Hex(input: string): string {
  const cleaned = input.replace(/^0x/i, '').replace(/[^0-9a-fA-F]/g, '').toLowerCase();
  if (cleaned.length >= 64) return cleaned.slice(0, 64);
  return cleaned.padEnd(64, '0');
}

async function sha256Hex(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return normalizeHash32Hex(text);
}

function buildPreprodEscrowDatum(params: {
  clientPkh: string;
  workerPkh: string;
  treasuryPkh: string;
  amountUsdCents: bigint;
  deadlinePosixMs: bigint;
  deliveryHashHex?: string;
}): Core.Datum {
  const stateFields = new Core.PlutusList();
  let stateConstr: Core.PlutusData;
  if (params.deliveryHashHex) {
    stateFields.add(Core.PlutusData.newBytes(Core.fromHex(normalizeHash32Hex(params.deliveryHashHex))));
    stateConstr = Core.PlutusData.newConstrPlutusData(new Core.ConstrPlutusData(1n, stateFields));
  } else {
    stateConstr = Core.PlutusData.newConstrPlutusData(new Core.ConstrPlutusData(0n, stateFields));
  }

  const fields = new Core.PlutusList();
  fields.add(Core.PlutusData.newBytes(Core.fromHex(params.clientPkh)));
  fields.add(Core.PlutusData.newBytes(Core.fromHex(params.workerPkh)));
  fields.add(Core.PlutusData.newBytes(Core.fromHex(params.treasuryPkh)));
  fields.add(Core.PlutusData.newInteger(params.amountUsdCents));
  fields.add(Core.PlutusData.newInteger(params.deadlinePosixMs));
  fields.add(stateConstr);

  const datumData = Core.PlutusData.newConstrPlutusData(new Core.ConstrPlutusData(0n, fields));
  return Core.Datum.newInlineData(datumData);
}

function buildDeliverRedeemer(deliveryHashHex: string): Core.PlutusData {
  const fields = new Core.PlutusList();
  fields.add(Core.PlutusData.newBytes(Core.fromHex(normalizeHash32Hex(deliveryHashHex))));
  return Core.PlutusData.newConstrPlutusData(new Core.ConstrPlutusData(0n, fields));
}

function buildReleaseRedeemer(oraclePriceUsdMicros: bigint): Core.PlutusData {
  const fields = new Core.PlutusList();
  fields.add(Core.PlutusData.newInteger(oraclePriceUsdMicros));
  return Core.PlutusData.newConstrPlutusData(new Core.ConstrPlutusData(1n, fields));
}

function buildRefundRedeemer(): Core.PlutusData {
  return Core.PlutusData.newConstrPlutusData(new Core.ConstrPlutusData(2n, new Core.PlutusList()));
}

async function openBlazeWithWallet(walletKey: string) {
  const ns = getCardanoNamespace();
  const providerApi = ns?.[walletKey];
  if (!providerApi || typeof providerApi.enable !== 'function') {
    throw new Error(`No se detectó la wallet CIP-30 "${walletKey}" en este navegador.`);
  }
  const cip30Api = await providerApi.enable();
  const webWallet = new WebWallet(cip30Api);
  const networkId = await webWallet.getNetworkId();
  if (Number(networkId) !== 0) {
    throw new Error(
      'Tu wallet está conectada a Mainnet. Cambia Lace/Eternl a la red "Preprod Testnet" antes de firmar.',
    );
  }
  const provider = createProxyBlockfrostProvider();
  const blaze = await Blaze.from(provider, webWallet);
  return { blaze, provider, webWallet };
}

export async function connectRealPreprodWallet(
  walletKey: string,
): Promise<ConnectedPreprodWallet> {
  const ns = getCardanoNamespace();
  const entry = ns?.[walletKey];
  if (!entry || typeof entry.enable !== 'function') {
    throw new Error(`No se encontró la extensión CIP-30 "${walletKey}".`);
  }

  const cip30Api = await entry.enable();
  const webWallet = new WebWallet(cip30Api);
  const networkId = Number(await webWallet.getNetworkId());
  const changeAddr = await webWallet.getChangeAddress();
  const used = await webWallet.getUsedAddresses();
  const primaryAddr = used[0] ?? changeAddr;
  const bech32 = primaryAddr.toBech32();
  const paymentKeyHash = String(primaryAddr.getProps().paymentPart?.hash ?? '');
  const balanceVal = await webWallet.getBalance();
  const coin = balanceVal.coin();

  return {
    key: walletKey,
    name: String(entry.name || walletKey),
    icon: typeof entry.icon === 'string' ? entry.icon : undefined,
    networkId,
    isPreprod: networkId === 0,
    address: bech32,
    paymentKeyHash,
    balanceLovelace: coin.toString(),
    balanceAda: Number(coin) / 1_000_000,
  };
}

export async function fetchScriptChainStats(): Promise<ScriptChainStats> {
  const scriptAddr = PREPROD_VALIDATOR.preprodAddress!;
  const res = await fetch(`/api/blockfrost/addresses/${scriptAddr}/utxos`, {
    headers: { Accept: 'application/json' },
  });
  if (res.status === 404) {
    return { utxoCount: 0, totalLockedAda: 0, latestTxHashes: [] };
  }
  if (!res.ok) {
    throw new Error(`Blockfrost devolvió HTTP ${res.status}`);
  }
  const utxos = (await res.json()) as Array<{
    tx_hash: string;
    amount: Array<{ unit: string; quantity: string }>;
  }>;
  let totalLovelace = 0n;
  const txHashes: string[] = [];
  for (const u of utxos) {
    if (txHashes.length < 5 && !txHashes.includes(u.tx_hash)) {
      txHashes.push(u.tx_hash);
    }
    for (const a of u.amount) {
      if (a.unit === 'lovelace') {
        totalLovelace += BigInt(a.quantity);
      }
    }
  }
  return {
    utxoCount: utxos.length,
    totalLockedAda: Number(totalLovelace) / 1_000_000,
    latestTxHashes: txHashes,
  };
}

/**
 * Publica el validador Plutus V3 compilado (`ada_escrow_preprod`) como Reference Script (CIP-33)
 * en Cardano Preprod Testnet usando Lace/Eternl + proxy Blockfrost.
 */
export async function publishReferenceScriptOnPreprod(
  walletKey: string,
): Promise<PublishedReferenceScript> {
  const { blaze, webWallet } = await openBlazeWithWallet(walletKey);
  const script = getPreprodPlutusV3Script();
  const changeAddr = await webWallet.getChangeAddress();

  const tx = await blaze.newTransaction().deployScript(script, changeAddr).complete();
  const signed = await blaze.signTransaction(tx);
  const txHash = String(await blaze.submitTransaction(signed));

  // Locate output index holding the script reference
  const outputs = tx.body().outputs();
  let outputIndex = 0;
  for (let i = 0; i < outputs.length; i += 1) {
    if (outputs[i]?.scriptRef()) {
      outputIndex = i;
      break;
    }
  }

  const record: PublishedReferenceScript = {
    txHash,
    outputIndex,
    scriptHash: PREPROD_VALIDATOR.hash,
    scriptAddress: PREPROD_VALIDATOR.preprodAddress!,
    deployedAt: new Date().toISOString(),
    deployedByAddress: changeAddr.toBech32(),
  };
  saveStoredReferenceScript(record);
  return record;
}

async function resolveScriptUtxo(
  provider: Blockfrost,
  utxoRef: string,
): Promise<Core.TransactionUnspentOutput> {
  const [txHash, idxStr] = utxoRef.split('#');
  const outputIndex = Number(idxStr ?? 0);
  if (txHash && /^[0-9a-fA-F]{64}$/.test(txHash)) {
    const resolved = await provider.resolveUnspentOutputs([
      new Core.TransactionInput(Core.TransactionId(txHash), BigInt(outputIndex)),
    ]);
    if (resolved[0]) return resolved[0];
  }
  throw new Error(
    `No se encontró el UTxO ${utxoRef} confirmado aún en Cardano Preprod. Espera ~20 segundos (1 bloque) e inténtalo de nuevo.`,
  );
}

async function attachPreprodScriptOrRef(
  txBuilder: ReturnType<Blaze<Blockfrost, WebWallet>['newTransaction']>,
  provider: Blockfrost,
): Promise<void> {
  const stored = getStoredReferenceScript();
  if (stored) {
    try {
      const refUtxos = await provider.resolveUnspentOutputs([
        new Core.TransactionInput(Core.TransactionId(stored.txHash), BigInt(stored.outputIndex)),
      ]);
      if (refUtxos[0]?.output().scriptRef()) {
        txBuilder.addReferenceInput(refUtxos[0]);
        return;
      }
    } catch {
      // Fallback to inline script if reference UTxO isn't indexed yet
    }
  }
  txBuilder.provideScript(getPreprodPlutusV3Script());
}

/**
 * Paso 1 (Real Preprod): Bloquear tADA en el contrato Plutus V3 compilado `ada_escrow_preprod`.
 */
export async function lockEscrowOnPreprod(params: {
  walletKey: string;
  amountUsd: number;
  lockedAda: number;
  workerAddress: string;
  treasuryAddress: string;
  deadlineIso: string;
}): Promise<PreprodTxResult> {
  const { blaze, webWallet } = await openBlazeWithWallet(params.walletKey);
  const clientAddr = (await webWallet.getUsedAddresses())[0] ?? (await webWallet.getChangeAddress());
  const clientBech32 = clientAddr.toBech32();

  const resolvedWorkerAddr = isValidPreprodBech32Address(params.workerAddress)
    ? params.workerAddress
    : clientBech32;
  const resolvedTreasuryAddr = isValidPreprodBech32Address(params.treasuryAddress)
    ? params.treasuryAddress
    : clientBech32;

  const clientPkh = extractPaymentKeyHash(clientBech32);
  const workerPkh = extractPaymentKeyHash(resolvedWorkerAddr);
  const treasuryPkh = extractPaymentKeyHash(resolvedTreasuryAddr);

  const amountUsdCents = BigInt(Math.max(1, Math.round(params.amountUsd * 100)));
  const deadlinePosixMs = BigInt(new Date(params.deadlineIso).getTime());
  const lovelace = BigInt(Math.max(2_000_000, Math.round(params.lockedAda * 1_000_000)));

  const datum = buildPreprodEscrowDatum({
    clientPkh,
    workerPkh,
    treasuryPkh,
    amountUsdCents,
    deadlinePosixMs,
  });

  const scriptAddr = getPreprodScriptAddress();
  const tx = await blaze
    .newTransaction()
    .lockLovelace(scriptAddr, lovelace, datum)
    .complete();

  const signed = await blaze.signTransaction(tx);
  const txHash = String(await blaze.submitTransaction(signed));

  const outputs = tx.body().outputs();
  let scriptIdx = 0;
  for (let i = 0; i < outputs.length; i += 1) {
    if (outputs[i]?.address().toBech32() === scriptAddr.toBech32()) {
      scriptIdx = i;
      break;
    }
  }

  return {
    txHash,
    utxoRef: `${txHash}#${scriptIdx}`,
    explorerUrl: `https://preprod.cardanoscan.io/transaction/${txHash}`,
    scriptAddress: scriptAddr.toBech32(),
  };
}

/**
 * Paso 2 (Real Preprod): Registrar entrega con hash SHA-256 actualizando el InlineDatum on-chain.
 */
export async function deliverEscrowOnPreprod(params: {
  walletKey: string;
  utxoRef: string;
  clientAddress: string;
  workerAddress: string;
  treasuryAddress: string;
  amountUsd: number;
  deadlineIso: string;
  deliveryEvidence: string;
}): Promise<PreprodTxResult & { deliveryHash: string }> {
  const { blaze, provider, webWallet } = await openBlazeWithWallet(params.walletKey);
  const signerAddr = (await webWallet.getUsedAddresses())[0] ?? (await webWallet.getChangeAddress());
  const signerBech32 = signerAddr.toBech32();

  const scriptUtxo = await resolveScriptUtxo(provider, params.utxoRef);
  const deliveryHash = await sha256Hex(params.deliveryEvidence);

  const clientBech32 = isValidPreprodBech32Address(params.clientAddress)
    ? params.clientAddress
    : signerBech32;
  const workerBech32 = isValidPreprodBech32Address(params.workerAddress)
    ? params.workerAddress
    : signerBech32;
  const treasuryBech32 = isValidPreprodBech32Address(params.treasuryAddress)
    ? params.treasuryAddress
    : signerBech32;

  const nextDatum = buildPreprodEscrowDatum({
    clientPkh: extractPaymentKeyHash(clientBech32),
    workerPkh: extractPaymentKeyHash(workerBech32),
    treasuryPkh: extractPaymentKeyHash(treasuryBech32),
    amountUsdCents: BigInt(Math.max(1, Math.round(params.amountUsd * 100))),
    deadlinePosixMs: BigInt(new Date(params.deadlineIso).getTime()),
    deliveryHashHex: deliveryHash,
  });

  const scriptAddr = getPreprodScriptAddress();
  const lockedLovelace = scriptUtxo.output().amount().coin();
  const txBuilder = blaze.newTransaction();
  await attachPreprodScriptOrRef(txBuilder, provider);

  const tx = await txBuilder
    .addInput(scriptUtxo, buildDeliverRedeemer(deliveryHash))
    .lockLovelace(scriptAddr, lockedLovelace, nextDatum)
    .addRequiredSigner(Core.Ed25519KeyHashHex(extractPaymentKeyHash(workerBech32)))
    .complete();

  const signed = await blaze.signTransaction(tx);
  const txHash = String(await blaze.submitTransaction(signed));

  const outputs = tx.body().outputs();
  let nextIdx = 0;
  for (let i = 0; i < outputs.length; i += 1) {
    if (outputs[i]?.address().toBech32() === scriptAddr.toBech32()) {
      nextIdx = i;
      break;
    }
  }

  return {
    txHash,
    utxoRef: `${txHash}#${nextIdx}`,
    deliveryHash,
    explorerUrl: `https://preprod.cardanoscan.io/transaction/${txHash}`,
    scriptAddress: scriptAddr.toBech32(),
  };
}

/**
 * Paso 3 (Real Preprod): Aprobar y liberar con split automático on-chain (Worker + Tesorería 1% + Cambio Cliente).
 */
export async function releaseEscrowOnPreprod(params: {
  walletKey: string;
  utxoRef: string;
  clientAddress: string;
  workerAddress: string;
  treasuryAddress: string;
  amountUsd: number;
  oraclePriceUsd: number;
}): Promise<PreprodTxResult> {
  const { blaze, provider, webWallet } = await openBlazeWithWallet(params.walletKey);
  const signerAddr = (await webWallet.getUsedAddresses())[0] ?? (await webWallet.getChangeAddress());
  const signerBech32 = signerAddr.toBech32();

  const scriptUtxo = await resolveScriptUtxo(provider, params.utxoRef);
  const lockedLovelace = scriptUtxo.output().amount().coin();

  const clientBech32 = isValidPreprodBech32Address(params.clientAddress)
    ? params.clientAddress
    : signerBech32;
  const workerBech32 = isValidPreprodBech32Address(params.workerAddress)
    ? params.workerAddress
    : signerBech32;
  const treasuryBech32 = isValidPreprodBech32Address(params.treasuryAddress)
    ? params.treasuryAddress
    : signerBech32;

  // Match exact integer arithmetic in validators/ada_escrow_preprod.ak
  const amountUsdCents = BigInt(Math.max(1, Math.round(params.amountUsd * 100)));
  const oraclePriceMicros = BigInt(Math.max(1_000, Math.round(params.oraclePriceUsd * 1_000_000)));
  const targetWorkerLovelace = (amountUsdCents * 10_000_000_000n) / oraclePriceMicros;
  const targetFeeLovelace = (targetWorkerLovelace * 100n) / 10_000n;
  const totalRequired = targetWorkerLovelace + targetFeeLovelace;

  let workerPayout: bigint;
  let feePayout: bigint;
  if (lockedLovelace >= totalRequired) {
    workerPayout = targetWorkerLovelace;
    feePayout = targetFeeLovelace;
  } else {
    feePayout = (lockedLovelace * 100n) / 10_100n;
    workerPayout = lockedLovelace - feePayout;
  }

  // Respect Cardano minUTxO (~1 ADA) for separate outputs
  const safeWorkerOut = workerPayout < 1_000_000n ? 1_000_000n : workerPayout;
  const safeTreasuryOut = feePayout < 1_000_000n ? 1_000_000n : feePayout;

  const txBuilder = blaze.newTransaction();
  await attachPreprodScriptOrRef(txBuilder, provider);

  const tx = await txBuilder
    .addInput(scriptUtxo, buildReleaseRedeemer(oraclePriceMicros))
    .payLovelace(Core.Address.fromBech32(workerBech32), safeWorkerOut)
    .payLovelace(Core.Address.fromBech32(treasuryBech32), safeTreasuryOut)
    .addRequiredSigner(Core.Ed25519KeyHashHex(extractPaymentKeyHash(clientBech32)))
    .complete();

  const signed = await blaze.signTransaction(tx);
  const txHash = String(await blaze.submitTransaction(signed));

  return {
    txHash,
    utxoRef: `${txHash}#0`,
    explorerUrl: `https://preprod.cardanoscan.io/transaction/${txHash}`,
    scriptAddress: PREPROD_VALIDATOR.preprodAddress!,
  };
}

/**
 * Paso 4 (Real Preprod): Reembolsar el 100% de los tADA si ya venció deadline_posix.
 */
export async function refundEscrowOnPreprod(params: {
  walletKey: string;
  utxoRef: string;
  clientAddress: string;
  deadlineIso: string;
}): Promise<PreprodTxResult> {
  const { blaze, provider, webWallet } = await openBlazeWithWallet(params.walletKey);
  const signerAddr = (await webWallet.getUsedAddresses())[0] ?? (await webWallet.getChangeAddress());
  const signerBech32 = signerAddr.toBech32();
  const clientBech32 = isValidPreprodBech32Address(params.clientAddress)
    ? params.clientAddress
    : signerBech32;

  const deadlineMs = new Date(params.deadlineIso).getTime();
  const nowMs = Date.now();
  if (nowMs <= deadlineMs) {
    throw new Error(
      'El plazo (deadline_posix) del contrato aún no ha vencido en Cardano Preprod; el validador Plutus V3 rechazaría el reembolso anticipado.',
    );
  }

  const scriptUtxo = await resolveScriptUtxo(provider, params.utxoRef);
  const txBuilder = blaze.newTransaction();
  await attachPreprodScriptOrRef(txBuilder, provider);

  const validFromSlot = posixMsToPreprodSlot(Math.max(deadlineMs + 5_000, nowMs - 30_000));
  const tx = await txBuilder
    .addInput(scriptUtxo, buildRefundRedeemer())
    .setValidFrom(validFromSlot)
    .addRequiredSigner(Core.Ed25519KeyHashHex(extractPaymentKeyHash(clientBech32)))
    .complete();

  const signed = await blaze.signTransaction(tx);
  const txHash = String(await blaze.submitTransaction(signed));

  return {
    txHash,
    utxoRef: `${txHash}#0`,
    explorerUrl: `https://preprod.cardanoscan.io/transaction/${txHash}`,
    scriptAddress: PREPROD_VALIDATOR.preprodAddress!,
  };
}
