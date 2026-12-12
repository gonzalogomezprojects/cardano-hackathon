import { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Droplets,
  ExternalLink,
  FileCode2,
  KeyRound,
  Plug,
  Puzzle,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import type {
  EscrowAgreement,
  ExternalCip30Wallet,
  OracleSnapshot,
  PendingTxRequest,
  WalletAccount,
  WalletRole,
  WalletTxHistoryItem,
} from '../../types/escrow';
import {
  PROTOCOL_CONSTANTS,
  formatAda,
  formatToken,
  formatUsd,
  shortenAddress,
  shortenHash,
} from '../../data/escrowMath';
import { AdaIcon } from '../../components/AdaIcon';
import { AnimatedAdaPrice } from '../../components/AnimatedAdaPrice';
import {
  downloadExtensionZip,
  getChromeWebStoreUrl,
  subscribeToStoreConfigChanged,
} from './extensionBridge';

export interface AdaEscrowWalletCoreProps {
  variant?: 'drawer' | 'embedded';
  onClose?: () => void;
  isConnected: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  accounts: WalletAccount[];
  activeRole: WalletRole;
  onSwitchRole: (role: WalletRole) => void;
  onRequestFaucet: (role: WalletRole) => void;
  oracle: OracleSnapshot;
  agreements: EscrowAgreement[];
  txHistory: WalletTxHistoryItem[];
  pendingTx: PendingTxRequest | null;
  onRejectPendingTx: () => void;
  onInspectAgreement: (agreementId: string) => void;
  onQuickActionFromPlugin: (
    agreement: EscrowAgreement,
    action: 'Deliver' | 'Release' | 'Refund'
  ) => void;
  isBrowserExtensionInstalled: boolean;
  onOpenExternalExtension: () => void;
  onNavigateWalletModule?: () => void;
}

type PluginTab = 'assets' | 'contracts' | 'activity';

declare global {
  interface Window {
    cardano?: Record<
      string,
      {
        name?: string;
        icon?: string;
        apiVersion?: string;
        isAdaEscrowExtension?: boolean;
        enable?: () => Promise<{
          getChangeAddress?: () => Promise<string>;
          getBalance?: () => Promise<string>;
        }>;
      }
    >;
  }
}

export function AdaEscrowWalletCore({
  variant = 'drawer',
  onClose,
  isConnected,
  onConnect,
  onDisconnect,
  accounts,
  activeRole,
  onSwitchRole,
  onRequestFaucet,
  oracle,
  agreements,
  txHistory,
  pendingTx,
  onRejectPendingTx,
  onInspectAgreement,
  onQuickActionFromPlugin,
  isBrowserExtensionInstalled,
  onOpenExternalExtension,
  onNavigateWalletModule,
}: AdaEscrowWalletCoreProps) {
  const [activeTab, setActiveTab] = useState<PluginTab>('assets');
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [showCborInspector, setShowCborInspector] = useState(false);
  const [isSigning, setIsSigning] = useState(false);
  const [detectedWallets, setDetectedWallets] = useState<ExternalCip30Wallet[]>([]);
  const [externalWalletStatus, setExternalWalletStatus] = useState<string | null>(null);
  const [chromeWebStoreUrl, setChromeWebStoreUrl] = useState<string | null>(() =>
    getChromeWebStoreUrl()
  );

  useEffect(() => {
    return subscribeToStoreConfigChanged(() => {
      setChromeWebStoreUrl(getChromeWebStoreUrl());
    });
  }, []);

  const activeAccount =
    accounts.find((a) => a.role === activeRole) ?? accounts[0];

  useEffect(() => {
    const cardanoObj = window.cardano;
    if (cardanoObj && typeof cardanoObj === 'object') {
      const knownKeys = ['lace', 'eternl', 'nami', 'vespr', 'flint', 'typhoncip30'];
      const found: ExternalCip30Wallet[] = [];
      for (const key of Object.keys(cardanoObj)) {
        if (key === 'adaEscrow') continue;
        const provider = cardanoObj[key];
        if (
          provider &&
          typeof provider.enable === 'function' &&
          (knownKeys.includes(key.toLowerCase()) || provider.apiVersion)
        ) {
          found.push({
            key,
            name: provider.name ?? key,
            icon: provider.icon,
            apiVersion: provider.apiVersion,
          });
        }
      }
      setDetectedWallets(found);
    } else {
      setDetectedWallets([]);
    }
  }, []);

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(activeAccount.address);
      setCopiedAddr(true);
      setTimeout(() => setCopiedAddr(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleConnectExternalCip30 = async (walletKey: string, walletName: string) => {
    try {
      const provider = window.cardano?.[walletKey];
      if (!provider?.enable) {
        setExternalWalletStatus(`No se detectó la extensión ${walletName} en este navegador.`);
        return;
      }
      await provider.enable();
      onConnect();
      setExternalWalletStatus(`Conectado a ${walletName} vía CIP-30 (Cardano Preprod).`);
    } catch {
      setExternalWalletStatus(
        `Conexión cancelada en ${walletName}. Puedes seguir operando con ADA Escrow Wallet.`
      );
    }
  };

  const handleSignTransaction = () => {
    if (!pendingTx) return;
    setExternalWalletStatus(
      'Acción local de demostración: no firma ni envía una transacción de Cardano. La integración CIP-30 del escrow está pendiente.'
    );
    setShowCborInspector(false);
    onRejectPendingTx();
  };

  const roleMismatch = pendingTx && pendingTx.requiredRole !== activeRole;
  const requiredRoleLabel =
    pendingTx?.requiredRole === 'CLIENT'
      ? 'Cuenta Cliente'
      : pendingTx?.requiredRole === 'WORKER'
        ? 'Cuenta Trabajador'
        : 'Tesorería';

  return (
    <div
      className={`flex flex-col overflow-hidden bg-white ${
        variant === 'drawer'
          ? 'h-full'
          : 'rounded-2xl border border-[#DDDDDD] shadow-[0_6px_16px_rgba(0,0,0,0.08)]'
      }`}
    >
      {/* Wallet Module Header */}
      <div className="flex items-center justify-between border-b border-[#EBEBEB] bg-white px-5 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#456AC3] text-white">
            <KeyRound className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-[#222222] truncate">
              ADA Escrow Wallet
            </p>
            <p className="text-[11px] text-[#6A6A6A] truncate">
              {isBrowserExtensionInstalled
                ? isConnected
                  ? 'Sincronizado automáticamente con tu extensión CIP-30'
                  : 'Extensión instalada · Sitio desconectado'
                : 'Plugin CIP-30 · Cardano Preprod'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {variant === 'drawer' && onNavigateWalletModule && (
            <button
              type="button"
              onClick={() => {
                onClose?.();
                onNavigateWalletModule();
              }}
              className="text-[11px] font-semibold text-[#456AC3] hover:text-[#3756A6] underline underline-offset-2 cursor-pointer"
            >
              Abrir módulo
            </button>
          )}
          {variant === 'drawer' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar extensión de wallet"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#6A6A6A] hover:bg-[#F7F7F7] hover:text-[#222222] transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Prominent Install Prompt in Drawer when Browser Extension is NOT Installed */}
      {variant === 'drawer' && !pendingTx && !isBrowserExtensionInstalled && (
        <div className="flex items-center justify-between gap-2.5 border-b border-[#EBEBEB] bg-[#EEF2FB] px-4 py-2.5 text-[11px]">
          <div className="flex items-center gap-2 min-w-0">
            <Puzzle className="h-3.5 w-3.5 text-[#456AC3] shrink-0" />
            <span className="text-[#222222] truncate">
              ¿Sin extensión en el navegador?
            </span>
          </div>
          {chromeWebStoreUrl ? (
            <a
              href={chromeWebStoreUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-[#456AC3] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#3756A6] transition-colors shrink-0 whitespace-nowrap"
            >
              <Store className="h-3 w-3" />
              Añadir a Chrome
            </a>
          ) : (
            <button
              type="button"
              onClick={() => downloadExtensionZip()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#456AC3] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#3756A6] transition-colors shrink-0 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3 w-3" />
              Instalar (.zip)
            </button>
          )}
        </div>
      )}

      {/* PENDING TRANSACTION SIGNING MODE (CIP-30 Prompt) */}
      {pendingTx ? (
        <div className="flex flex-1 flex-col overflow-y-auto">
          <div className="border-b border-[#EBEBEB] bg-[#F7F7F7] px-5 py-4">
            <p className="text-xs font-semibold text-[#456AC3]">
              Acción de demostración · {pendingTx.action}
            </p>
            <h3 className="mt-1 font-display text-base font-bold text-[#222222]">
              {pendingTx.title}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#6A6A6A]">
              {pendingTx.summary}
            </p>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {roleMismatch && (
              <div className="rounded-xl border border-[#B45309]/30 bg-[#FFFBEB] p-3.5">
                <p className="text-xs font-semibold text-[#B45309]">
                  Esta firma requiere la clave pública de {requiredRoleLabel}.
                </p>
                <p className="mt-1 text-xs text-[#6A6A6A]">
                  Actualmente estás en {activeAccount.name}. Cambia de cuenta para firmar la transacción en Aiken.
                </p>
                <button
                  type="button"
                  onClick={() => onSwitchRole(pendingTx.requiredRole)}
                  className="mt-2.5 rounded-lg bg-[#222222] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#333333] transition-colors cursor-pointer"
                >
                  Cambiar a {requiredRoleLabel}
                </button>
              </div>
            )}

            <div className="space-y-2 border-b border-[#EBEBEB] pb-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6A6A6A]">Cuenta firmante</span>
                <span className="font-mono font-medium text-[#222222]">
                  {activeAccount.role === 'CLIENT'
                    ? 'Cliente'
                    : activeAccount.role === 'WORKER'
                      ? 'Trabajador'
                      : 'Tesorería'}{' '}
                  ({shortenAddress(activeAccount.address, 8, 5)})
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6A6A6A]">Oráculo Reference Input</span>
                <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums text-[#222222]">
                  <AdaIcon className="h-3.5 w-3.5" />
                  <AnimatedAdaPrice
                    priceUsd={pendingTx.oraclePriceUsd}
                    decimals={4}
                    frozen
                    showFrozenLabel
                    className="font-mono text-xs font-semibold tabular-nums text-[#222222]"
                  />
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6A6A6A]">Validity Range</span>
                <span className="font-mono text-[#222222]">
                  {pendingTx.validityRangeLabel}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6A6A6A]">Fee de red estimado</span>
                <span className="font-mono tabular-nums text-[#222222]">
                  {formatAda(pendingTx.networkFeeAda, 2)}
                </span>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#222222]">
                Salidas UTxO verificadas ({pendingTx.outputs.length})
              </p>
              <div className="mt-2 divide-y divide-[#EBEBEB] rounded-xl border border-[#EBEBEB] bg-[#F7F7F7]">
                {pendingTx.outputs.map((out, idx) => (
                  <div
                    key={`${out.label}-${idx}`}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#222222] truncate">
                        {out.label}
                      </p>
                      <p className="font-mono text-[11px] text-[#6A6A6A] truncate">
                        {shortenAddress(out.address, 11, 6)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      {out.tokenTicker && out.tokenAmount !== undefined ? (
                        <>
                          <p className="font-mono text-xs font-bold tabular-nums text-[#008A05]">
                            {formatToken(out.tokenAmount, out.tokenTicker, 2)}
                          </p>
                          {out.amountAda > 0 && (
                            <p className="font-mono text-[10.5px] tabular-nums text-[#6A6A6A]">
                              + {formatAda(out.amountAda, 2)} minUTxO
                            </p>
                          )}
                        </>
                      ) : (
                        <>
                          <p className="inline-flex items-center justify-end gap-1 font-mono text-xs font-bold tabular-nums text-[#222222] whitespace-nowrap">
                            <AdaIcon className="h-3.5 w-3.5" />
                            <span>{formatAda(out.amountAda, 2)}</span>
                          </p>
                          {out.usdEquivalent !== undefined && (
                            <p className="font-mono text-[11px] tabular-nums text-[#6A6A6A]">
                              ≈ {formatUsd(out.usdEquivalent, 2)}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowCborInspector((v) => !v)}
                className="flex w-full items-center justify-between rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] px-3.5 py-2.5 text-xs font-semibold text-[#222222] hover:border-[#DDDDDD] transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <FileCode2 className="h-3.5 w-3.5 text-[#456AC3]" />
                  Inspeccionar Plutus Datum y CBOR
                </span>
                {showCborInspector ? (
                  <ChevronUp className="h-4 w-4 text-[#6A6A6A]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#6A6A6A]" />
                )}
              </button>
              {showCborInspector && (
                <div className="mt-2 space-y-2 rounded-xl bg-[#1A1D24] p-3.5 font-mono text-[11px] text-slate-200">
                  <p className="text-slate-400">Inline Datum (Plutus Data JSON):</p>
                  <pre className="overflow-x-auto text-[10.5px] leading-relaxed text-emerald-300">
                    {JSON.stringify(pendingTx.datumJson, null, 2)}
                  </pre>
                  <p className="pt-1 text-slate-400">Vista ilustrativa (no es CBOR serializado):</p>
                  <p className="break-all text-[10px] text-slate-300">
                    {pendingTx.cborPreviewHex}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-[#EBEBEB] bg-white p-4">
            <button
              type="button"
              onClick={onRejectPendingTx}
              disabled={isSigning}
              className="rounded-xl border border-[#222222] bg-white px-4 py-2.5 text-sm font-semibold text-[#222222] hover:bg-[#F7F7F7] transition-colors cursor-pointer disabled:opacity-50"
            >
              Rechazar
            </button>
            <button
              type="button"
              onClick={handleSignTransaction}
              disabled={Boolean(roleMismatch) || isSigning}
              className="rounded-xl bg-[#456AC3] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer disabled:cursor-not-allowed disabled:bg-[#DDDDDD] disabled:text-[#6A6A6A]"
            >
              {isSigning ? 'Preparando…' : 'Acción no disponible'}
            </button>
          </div>
        </div>
      ) : (
        /* NORMAL WALLET MODE */
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="border-b border-[#EBEBEB] bg-[#F7F7F7] px-5 py-4">
            {!isConnected ? (
              <div className="space-y-3">
                <p className="text-sm font-bold text-[#222222]">
                  {isBrowserExtensionInstalled
                    ? 'Sitio desconectado de la extensión'
                    : 'Conecta tu wallet de Cardano Preprod'}
                </p>
                <p className="text-xs leading-relaxed text-[#6A6A6A]">
                  {isBrowserExtensionInstalled
                    ? 'La comunicación automática con la extensión ADA Escrow Wallet está pausada. Pulsa conectar para volver a vincular este sitio.'
                    : 'Usa el módulo integrado ADA Escrow Wallet (con cuentas de Cliente y Trabajador listas para probar) o conecta Lace / Eternl por CIP-30.'}
                </p>
                <button
                  type="button"
                  onClick={onConnect}
                  className="w-full rounded-xl bg-[#456AC3] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer"
                >
                  {isBrowserExtensionInstalled
                    ? 'Conectar con extensión ADA Escrow'
                    : 'Activar ADA Escrow Wallet'}
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#456AC3] truncate">
                      {activeAccount.name}
                    </p>
                    <button
                      type="button"
                      onClick={handleCopyAddress}
                      className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs text-[#6A6A6A] hover:text-[#222222] transition-colors cursor-pointer"
                    >
                      <span>{shortenAddress(activeAccount.address, 14, 8)}</span>
                      {copiedAddr ? (
                        <Check className="h-3.5 w-3.5 text-[#008A05]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-[#6A6A6A]" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={onDisconnect}
                    className="text-xs font-medium text-[#6A6A6A] underline underline-offset-2 hover:text-[#C13515] transition-colors cursor-pointer shrink-0"
                  >
                    Desconectar
                  </button>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="inline-flex items-center gap-2 font-mono text-2xl font-bold tabular-nums text-[#222222] whitespace-nowrap">
                      <AdaIcon className="h-6 w-6" />
                      <span>{formatAda(activeAccount.balanceAda, 2)}</span>
                    </p>
                    <p className="mt-0.5 font-mono text-xs tabular-nums text-[#6A6A6A]">
                      ≈ {formatUsd(activeAccount.balanceAda * oracle.priceUsd, 2)}
                    </p>
                    <div className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-[#6A6A6A]">
                      <span>1 ADA =</span>
                      <AnimatedAdaPrice
                        priceUsd={oracle.priceUsd}
                        decimals={4}
                        showSonar
                        isListening={oracle.isRealtimeStream || oracle.isLiveApi}
                        className="font-mono text-[11px] font-semibold tabular-nums text-[#222222]"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRequestFaucet(activeRole)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#DDDDDD] bg-white px-3 py-1.5 text-xs font-semibold text-[#222222] hover:border-[#222222] transition-colors cursor-pointer shrink-0"
                  >
                    <Droplets className="h-3.5 w-3.5 text-[#456AC3]" />
                    Faucet tADA/USDM
                  </button>
                </div>

                <div className="mt-3.5 grid grid-cols-3 gap-2 border-t border-[#EBEBEB] pt-3 font-mono text-[11px] tabular-nums">
                  <div>
                    <p className="text-[#6A6A6A]">USDM</p>
                    <p className="font-bold text-[#008A05]">
                      ${(activeAccount.stablecoins?.USDM ?? 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#6A6A6A]">USDA</p>
                    <p className="font-bold text-[#222222]">
                      ${(activeAccount.stablecoins?.USDA ?? 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#6A6A6A]">USDCx</p>
                    <p className="font-bold text-[#222222]">
                      ${(activeAccount.stablecoins?.USDCx ?? 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                    </p>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Underline Tabs */}
          <div className="grid grid-cols-3 border-b border-[#EBEBEB] bg-white text-xs font-medium">
            {(
              [
                { id: 'assets', label: 'Cuentas' },
                { id: 'contracts', label: `Contratos (${agreements.length})` },
                { id: 'activity', label: 'Actividad' },
              ] as { id: PluginTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-3 text-center transition-colors cursor-pointer border-b-2 ${
                  activeTab === tab.id
                    ? 'border-[#222222] text-[#222222] font-semibold'
                    : 'border-transparent text-[#6A6A6A] hover:text-[#222222]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Tab Body */}
          <div className="flex-1 overflow-y-auto px-5 py-4">
            {activeTab === 'assets' && (
              <div className="space-y-5">
                <div>
                  <p className="text-xs font-semibold text-[#6A6A6A]">
                    Cambiar rol de firma (simulador multi-actor Preprod)
                  </p>
                  <div className="mt-2.5 space-y-2.5">
                    {accounts.map((acc) => {
                      const selected = acc.role === activeRole;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => {
                            onConnect();
                            onSwitchRole(acc.role);
                          }}
                          className={`w-full rounded-xl border-2 px-3.5 py-3 text-left transition-colors cursor-pointer ${
                            selected
                              ? 'border-[#222222] bg-[#F7F7F7]'
                              : 'border-[#EBEBEB] bg-white hover:border-[#B0B0B0]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <span className="min-w-0 text-xs font-bold text-[#222222]">
                              {acc.name}
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums text-[#222222] whitespace-nowrap shrink-0">
                              <AdaIcon className="h-3.5 w-3.5" />
                              <span>{formatAda(acc.balanceAda, 2)}</span>
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-[#6A6A6A]">
                            {acc.subtitle}
                          </p>
                          <p className="mt-1 font-mono text-[10.5px] text-[#6A6A6A]">
                            {shortenAddress(acc.address, 14, 7)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* External CIP-30 Wallets */}
                <div className="border-t border-[#EBEBEB] pt-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-[#6A6A6A]">
                      Wallets CIP-30 externas (Lace / Eternl)
                    </p>
                    <Plug className="h-3.5 w-3.5 text-[#6A6A6A]" />
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    {detectedWallets.length > 0 ? (
                      detectedWallets.map((w) => (
                        <button
                          key={w.key}
                          type="button"
                          onClick={() => handleConnectExternalCip30(w.key, w.name)}
                          className="flex items-center justify-between rounded-xl border border-[#DDDDDD] bg-white px-3 py-2 text-xs font-semibold text-[#222222] hover:border-[#222222] transition-colors cursor-pointer"
                        >
                          <span className="truncate capitalize">{w.name}</span>
                          <ShieldCheck className="h-3.5 w-3.5 text-[#008A05] shrink-0" />
                        </button>
                      ))
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleConnectExternalCip30('lace', 'Lace')}
                          className="rounded-xl border border-[#DDDDDD] bg-white px-3 py-2 text-left text-xs font-semibold text-[#222222] hover:border-[#222222] transition-colors cursor-pointer"
                        >
                          Lace · CIP-30
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConnectExternalCip30('eternl', 'Eternl')}
                          className="rounded-xl border border-[#DDDDDD] bg-white px-3 py-2 text-left text-xs font-semibold text-[#222222] hover:border-[#222222] transition-colors cursor-pointer"
                        >
                          Eternl · CIP-30
                        </button>
                      </>
                    )}
                  </div>
                  {externalWalletStatus && (
                    <p className="mt-2 text-[11px] leading-relaxed text-[#6A6A6A]">
                      {externalWalletStatus}
                    </p>
                  )}
                </div>

                {isBrowserExtensionInstalled && variant === 'drawer' && (
                  <div className="border-t border-[#EBEBEB] pt-4">
                    <button
                      type="button"
                      onClick={onOpenExternalExtension}
                      className="w-full rounded-xl bg-[#456AC3] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer"
                    >
                      Abrir ventana de la extensión instalada
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'contracts' && (
              <div className="space-y-3">
                <p className="text-xs text-[#6A6A6A]">
                  Interactúa directamente con tus contratos Aiken activos desde ADA Escrow Wallet.
                </p>
                {agreements.map((ag) => {
                  const isExpired = new Date(ag.deadlineIso).getTime() < Date.now();
                  return (
                    <div
                      key={ag.id}
                      className="rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] text-[#6A6A6A]">
                            {ag.id} · {ag.mode} ·{' '}
                            <span
                              className={`font-semibold ${
                                ag.status === 'RELEASED'
                                  ? 'text-[#008A05]'
                                  : ag.status === 'DELIVERED'
                                    ? 'text-[#222222]'
                                    : ag.status === 'REFUNDED'
                                      ? 'text-[#C13515]'
                                      : 'text-[#B45309]'
                              }`}
                            >
                              {ag.status === 'LOCKED'
                                ? 'Bloqueado'
                                : ag.status === 'DELIVERED'
                                  ? 'Entregado'
                                  : ag.status === 'RELEASED'
                                    ? 'Liquidado'
                                    : 'Reembolsado'}
                            </span>
                          </p>
                          <p className="mt-0.5 text-xs font-bold text-[#222222] truncate">
                            {ag.title}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-xs font-bold tabular-nums text-[#222222] whitespace-nowrap">
                            {formatUsd(ag.amountUsd, 0)}
                          </p>
                          <p className="inline-flex items-center justify-end gap-1 font-mono text-[11px] tabular-nums text-[#6A6A6A] whitespace-nowrap">
                            <AdaIcon className="h-3 w-3" />
                            <span>{formatAda(ag.lockedAda, 1)}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            onInspectAgreement(ag.id);
                            onClose?.();
                          }}
                          className="rounded-lg border border-[#DDDDDD] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#222222] hover:border-[#222222] transition-colors cursor-pointer"
                        >
                          Ver detalle
                        </button>

                        {ag.status === 'LOCKED' && !isExpired && (
                          <button
                            type="button"
                            onClick={() => onQuickActionFromPlugin(ag, 'Deliver')}
                            className="rounded-lg bg-[#222222] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#333333] transition-colors cursor-pointer"
                          >
                            Registrar Entrega
                          </button>
                        )}

                        {ag.status === 'DELIVERED' && (
                          <button
                            type="button"
                            onClick={() => onQuickActionFromPlugin(ag, 'Release')}
                            className="rounded-lg bg-[#456AC3] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer"
                          >
                            Aprobar Release
                          </button>
                        )}

                        {ag.status === 'LOCKED' && isExpired && (
                          <button
                            type="button"
                            onClick={() => onQuickActionFromPlugin(ag, 'Refund')}
                            className="rounded-lg bg-[#C13515] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#A62B10] transition-colors cursor-pointer"
                          >
                            Ejecutar Refund
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab === 'activity' && (
              <div className="space-y-2.5">
                {txHistory.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#6A6A6A]">
                    Aún no se han firmado transacciones en esta sesión.
                  </p>
                ) : (
                  txHistory.map((item) => {
                    const isPositive = item.amountDeltaAda >= 0;
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {isPositive ? (
                              <ArrowDownLeft className="h-3.5 w-3.5 text-[#008A05] shrink-0" />
                            ) : (
                              <ArrowUpRight className="h-3.5 w-3.5 text-[#6A6A6A] shrink-0" />
                            )}
                            <span className="text-xs font-bold text-[#222222] truncate">
                              {item.action}
                              {item.agreementId ? ` · ${item.agreementId}` : ''}
                            </span>
                          </div>
                          <span
                            className={`font-mono text-xs font-bold tabular-nums shrink-0 whitespace-nowrap ${
                              isPositive ? 'text-[#008A05]' : 'text-[#222222]'
                            }`}
                          >
                            {item.currency &&
                            item.currency !== 'ADA' &&
                            item.amountDeltaToken !== undefined
                              ? `${item.amountDeltaToken >= 0 ? '+' : ''}${formatToken(
                                  item.amountDeltaToken,
                                  item.currency,
                                  2
                                )}`
                              : `${isPositive ? '+' : ''}${formatAda(item.amountDeltaAda, 2)}`}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#6A6A6A]">
                          <span className="font-mono">
                            {shortenHash(item.txHash, 8, 6)}
                          </span>
                          <a
                            href={`${PROTOCOL_CONSTANTS.CARDANOSCAN_PREPROD_TX}${item.txHash}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[#222222] underline underline-offset-2 hover:text-[#456AC3]"
                          >
                            Cardanoscan
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
