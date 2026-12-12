import type {
  EscrowAgreement,
  PendingTxOutput,
  WalletAccount,
  WalletRole,
  WalletTxHistoryItem,
} from '../../types/escrow';

import { EXTENSION_ZIP_BASE64 } from './extensionZipData';

export const EXTENSION_ZIP_URL = '/ada-escrow-wallet-extension.zip';
export const EXTENSION_ZIP_FILENAME = 'ada-escrow-wallet-extension.zip';
export const CHROME_WEB_STORE_ID_STORAGE_KEY = 'ada_escrow_cws_extension_id';
export const SITE_EXT_DISCONNECTED_KEY = 'ada_escrow_site_ext_disconnected';
const STORE_CONFIG_EVENT = 'ada-escrow-cws-config-changed';

export function isSiteExtensionDisconnected(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(SITE_EXT_DISCONNECTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSiteExtensionDisconnected(disconnected: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (disconnected) {
      localStorage.setItem(SITE_EXT_DISCONNECTED_KEY, '1');
    } else {
      localStorage.removeItem(SITE_EXT_DISCONNECTED_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Generates and downloads the verified binary ZIP directly from an in-memory Blob.
 * Prevents proxy/iframe authentication redirects from saving HTML under a .zip filename.
 */
export function downloadExtensionZip(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const binary = window.atob(EXTENSION_ZIP_BASE64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    // Sanity check ZIP local file header magic bytes (PK\x03\x04)
    if (
      bytes.length < 4 ||
      bytes[0] !== 0x50 ||
      bytes[1] !== 0x4b ||
      bytes[2] !== 0x03 ||
      bytes[3] !== 0x04
    ) {
      return false;
    }

    const blob = new Blob([bytes], { type: 'application/zip' });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = EXTENSION_ZIP_FILENAME;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => {
      URL.revokeObjectURL(blobUrl);
    }, 5_000);
    return true;
  } catch {
    return false;
  }
}

export interface ExtensionSignatureRequest {
  id: string;
  action: 'Lock' | 'Deliver' | 'Release' | 'Refund';
  requiredRole: WalletRole;
  title: string;
  summary: string;
  agreementId?: string;
  networkFeeAda: number;
  oraclePriceUsd: number;
  validityRangeLabel: string;
  outputs: PendingTxOutput[];
  datumJson: Record<string, unknown>;
  cborPreviewHex: string;
}

export interface ExtensionSignatureResponse {
  approved: boolean;
  txHash?: string;
  signedByRole?: WalletRole;
  signedAt?: string;
  reason?: string;
}

export interface ExtensionStateSnapshot {
  isConnected: boolean;
  activeRole: WalletRole;
  oraclePriceUsd: number;
  accounts: WalletAccount[];
  agreements: EscrowAgreement[];
  txHistory: WalletTxHistoryItem[];
}

export interface AdaEscrowExtensionApi {
  getNetworkId: () => Promise<number>;
  getChangeAddress: () => Promise<string>;
  getBalance: () => Promise<string>;
  getUsedAddresses: () => Promise<string[]>;
  getState: () => Promise<ExtensionStateSnapshot>;
  switchRole: (role: WalletRole) => Promise<{ activeRole: WalletRole }>;
  requestFaucet: (role: WalletRole) => Promise<{ ok: boolean; role: WalletRole }>;
  syncAppState: (snapshot: Partial<ExtensionStateSnapshot>) => Promise<{ synced: boolean }>;
  openWalletWindow: () => Promise<{ opened: boolean }>;
  requestSignature: (
    txRequest: ExtensionSignatureRequest
  ) => Promise<ExtensionSignatureResponse>;
  on: (eventName: string, callback: (payload: unknown) => void) => () => void;
}

export interface AdaEscrowExtensionProvider {
  isAdaEscrowExtension: true;
  name: string;
  apiVersion: string;
  icon: string;
  isEnabled: () => Promise<boolean>;
  enable: () => Promise<AdaEscrowExtensionApi>;
  on: (eventName: string, callback: (payload: unknown) => void) => () => void;
}

export function extractChromeExtensionId(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  if (/^[a-p]{32}$/.test(trimmed)) {
    return trimmed;
  }
  const urlMatch = trimmed.match(/\/detail\/(?:[^/]+\/)?([a-p]{32})(?:[/?#]|$)/);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1];
  }
  return null;
}

export function getChromeWebStoreId(): string | null {
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(CHROME_WEB_STORE_ID_STORAGE_KEY);
      if (saved) {
        const parsed = extractChromeExtensionId(saved);
        if (parsed) return parsed;
      }
    } catch {
      // Ignore storage access errors
    }
  }
  const envId =
    typeof import.meta !== 'undefined'
      ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env
          ?.VITE_ADA_ESCROW_CWS_ID
      : undefined;
  return envId ? extractChromeExtensionId(envId) : null;
}

export function setChromeWebStoreId(rawInput: string | null): string | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!rawInput || !rawInput.trim()) {
      localStorage.removeItem(CHROME_WEB_STORE_ID_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent(STORE_CONFIG_EVENT));
      return null;
    }
    const parsed = extractChromeExtensionId(rawInput);
    if (!parsed) return null;
    localStorage.setItem(CHROME_WEB_STORE_ID_STORAGE_KEY, parsed);
    window.dispatchEvent(new CustomEvent(STORE_CONFIG_EVENT));
    return parsed;
  } catch {
    return null;
  }
}

export function getChromeWebStoreUrl(explicitId?: string | null): string | null {
  const id = explicitId ? extractChromeExtensionId(explicitId) : getChromeWebStoreId();
  if (!id) return null;
  return `https://chromewebstore.google.com/detail/ada-escrow-wallet/${id}`;
}

export function subscribeToStoreConfigChanged(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => onChange();
  window.addEventListener(STORE_CONFIG_EVENT, handler);
  return () => {
    window.removeEventListener(STORE_CONFIG_EVENT, handler);
  };
}

export function getPrivacyPolicyUrl(): string {
  if (typeof window === 'undefined') {
    return '?section=wallet&view=privacy';
  }
  return `${window.location.origin}${window.location.pathname}?section=wallet&view=privacy`;
}

export function getAdaEscrowExtensionProvider(): AdaEscrowExtensionProvider | null {
  if (typeof window === 'undefined') return null;
  const cardano = (window as unknown as { cardano?: { adaEscrow?: AdaEscrowExtensionProvider } })
    .cardano;
  const provider = cardano?.adaEscrow;
  if (provider && provider.isAdaEscrowExtension === true && typeof provider.enable === 'function') {
    return provider;
  }
  return null;
}

export function isAdaEscrowExtensionInstalled(): boolean {
  return getAdaEscrowExtensionProvider() !== null;
}

export async function requestExtensionSignature(
  payload: ExtensionSignatureRequest
): Promise<ExtensionSignatureResponse | null> {
  const provider = getAdaEscrowExtensionProvider();
  if (!provider) return null;
  const api = await provider.enable();
  return api.requestSignature(payload);
}

export async function syncAppStateToExtension(
  snapshot: Partial<ExtensionStateSnapshot>
): Promise<void> {
  const provider = getAdaEscrowExtensionProvider();
  if (!provider) return;
  try {
    const api = await provider.enable();
    await api.syncAppState(snapshot);
  } catch {
    // Ignore background sync failures
  }
}

export async function connectExtensionWallet(): Promise<ExtensionStateSnapshot | null> {
  setSiteExtensionDisconnected(false);
  const provider = getAdaEscrowExtensionProvider();
  if (!provider) return null;
  try {
    const api = await provider.enable();
    return await api.getState();
  } catch {
    return null;
  }
}

export async function disconnectExtensionWallet(): Promise<boolean> {
  // Never call provider.enable() here because ENABLE re-marks the extension connected.
  // Revoke the site session locally so all auto-sync and CIP-30 requests stop immediately.
  setSiteExtensionDisconnected(true);
  return true;
}

export async function switchExtensionRole(role: WalletRole): Promise<boolean> {
  const provider = getAdaEscrowExtensionProvider();
  if (!provider) return false;
  try {
    const api = await provider.enable();
    await api.switchRole(role);
    return true;
  } catch {
    return false;
  }
}

export async function requestExtensionFaucet(role: WalletRole): Promise<boolean> {
  const provider = getAdaEscrowExtensionProvider();
  if (!provider) return false;
  try {
    const api = await provider.enable();
    const res = await api.requestFaucet(role);
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function openExtensionWalletWindow(): Promise<boolean> {
  const provider = getAdaEscrowExtensionProvider();
  if (!provider) return false;
  try {
    const api = await provider.enable();
    await api.openWalletWindow();
    return true;
  } catch {
    return false;
  }
}

export function subscribeToExtensionInitialized(onReady: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => onReady();
  window.addEventListener('ada-escrow-extension#initialized', handler);
  return () => {
    window.removeEventListener('ada-escrow-extension#initialized', handler);
  };
}
