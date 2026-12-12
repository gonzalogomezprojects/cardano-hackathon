/**
 * Legacy Preprod transaction integration is intentionally disabled in this UI.
 * It used a second, embedded validator and trusted client-provided oracle data.
 * The supported escrow ABI now lives in ../off-chain and is compiled from the
 * root blueprint; this legacy screen has not yet been rewired to that API.
 */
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

export interface ConnectedPreprodWallet extends DetectedRealCip30Wallet {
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

const DISABLED_MESSAGE =
  "Las transacciones Preprod de la aplicación están deshabilitadas: la pantalla aún usa una ABI y un flujo de oráculo heredados. Usa los constructores MeshJS exportados por el paquete off-chain después de verificar su blueprint y configuración.";

function disabled<T>(): Promise<T> {
  return Promise.reject(new Error(DISABLED_MESSAGE));
}

export async function fetchPreprodServerStatus(): Promise<PreprodServerStatus> {
  return {
    configured: false,
    network: "disabled",
    explorerBaseUrl: "https://preprod.cardanoscan.io",
    faucetUrl: "https://docs.cardano.org/cardano-testnets/tools/faucet",
  };
}

export function detectRealExternalWallets(): DetectedRealCip30Wallet[] {
  return [];
}

export function getStoredReferenceScript(): PublishedReferenceScript | null {
  return null;
}

export function clearStoredReferenceScript(): void {}

export function saveStoredReferenceScript(_record: PublishedReferenceScript): void {}

export function isValidPreprodBech32Address(_address: string): boolean {
  return false;
}

export function connectRealPreprodWallet(
  _walletKey: string,
): Promise<ConnectedPreprodWallet> {
  return disabled();
}

export async function fetchScriptChainStats(): Promise<ScriptChainStats> {
  return { utxoCount: 0, totalLockedAda: 0, latestTxHashes: [] };
}

export function publishReferenceScriptOnPreprod(
  _walletKey: string,
): Promise<PublishedReferenceScript> {
  return disabled();
}

export function lockEscrowOnPreprod(_params: Record<string, unknown>): Promise<PreprodTxResult> {
  return disabled();
}

export function deliverEscrowOnPreprod(
  _params: Record<string, unknown>,
): Promise<PreprodTxResult & { deliveryHash: string }> {
  return disabled();
}

export function releaseEscrowOnPreprod(_params: Record<string, unknown>): Promise<PreprodTxResult> {
  return disabled();
}

export function refundEscrowOnPreprod(_params: Record<string, unknown>): Promise<PreprodTxResult> {
  return disabled();
}
