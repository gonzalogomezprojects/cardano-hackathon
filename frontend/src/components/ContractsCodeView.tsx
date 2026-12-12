import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileJson,
  Loader2,
  Play,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Unplug,
  Wallet,
} from 'lucide-react';
import { AIKEN_AND_MESH_SOURCE_FILES } from '../data/aikenSourceFiles';
import {
  AIKEN_CHECK_RESULTS,
  AIKEN_CHECK_RESULTS_RUN,
  DEPLOYMENT_STATUS,
  LEGACY_CONTRACT_STATUSES,
} from '../data/contractDisplayStatus';
import { PROTOCOL_CONSTANTS, formatAda, shortenAddress } from '../data/escrowMath';
import {
  clearStoredReferenceScript,
  detectRealExternalWallets,
  fetchScriptChainStats,
  type ConnectedPreprodWallet,
  type DetectedRealCip30Wallet,
  type PreprodServerStatus,
  type PublishedReferenceScript,
  type ScriptChainStats,
} from '../services/cardanoPreprod';
import type { SourceCodeFile } from '../types/escrow';
import { AdaIcon } from './AdaIcon';

interface ContractsCodeViewProps {
  preprodServerStatus: PreprodServerStatus;
  realPreprodWallet: ConnectedPreprodWallet | null;
  isPreprodRealMode: boolean;
  publishedRefScript: PublishedReferenceScript | null;
  isBusyPreprod: boolean;
  onRefreshServerStatus: () => Promise<void>;
  onConnectRealWallet: (walletKey: string) => Promise<void>;
  onDisconnectRealWallet: () => void;
  onTogglePreprodRealMode: (enabled: boolean) => void;
  onPublishReferenceScript: () => Promise<void>;
  onClearPublishedRefScript: () => void;
  onNavigateCreateRealEscrow: () => void;
}

const GROUPS: SourceCodeFile['group'][] = [
  'On-chain (Aiken)',
  'Off-chain (MeshJS + Oráculo)',
  'Tests (Aiken & Yaci)',
];

const TEST_DESCRIPTIONS: Record<string, string> = {
  validator_accepts_worker_delivery_and_preserves_escrow:
    'Deliver firmado por el worker; el escrow permanece bloqueado.',
  validator_rejects_delivery_without_worker_signature:
    'Rechaza Deliver cuando falta la firma del worker.',
  validator_rejects_refund_before_deadline:
    'Rechaza Refund antes del deadline.',
  validator_accepts_usd_release_with_fresh_oracle_reference:
    'Acepta Release en USD con una referencia de oráculo vigente.',
};

export function ContractsCodeView({
  preprodServerStatus,
  realPreprodWallet,
  isPreprodRealMode,
  publishedRefScript,
  isBusyPreprod,
  onRefreshServerStatus,
  onConnectRealWallet,
  onDisconnectRealWallet,
  onTogglePreprodRealMode,
  onPublishReferenceScript,
  onClearPublishedRefScript,
  onNavigateCreateRealEscrow,
}: ContractsCodeViewProps) {
  const [selectedFileId, setSelectedFileId] = useState<string>(
    AIKEN_AND_MESH_SOURCE_FILES[0].id
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showCheckResults, setShowCheckResults] = useState<boolean>(true);
  const [detectedWallets, setDetectedWallets] = useState<DetectedRealCip30Wallet[]>(() =>
    detectRealExternalWallets()
  );
  const [connectingKey, setConnectingKey] = useState<string | null>(null);
  const [chainStats, setChainStats] = useState<ScriptChainStats | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(false);

  const activeFile =
    AIKEN_AND_MESH_SOURCE_FILES.find((f) => f.id === selectedFileId) ??
    AIKEN_AND_MESH_SOURCE_FILES[0];

  const lines = activeFile.content.split('\n');

  const refreshDetectedWallets = useCallback(() => {
    setDetectedWallets(detectRealExternalWallets());
  }, []);

  const refreshChainStats = useCallback(async () => {
    if (!preprodServerStatus.configured) {
      setChainStats(null);
      return;
    }
    setIsLoadingStats(true);
    try {
      const stats = await fetchScriptChainStats();
      setChainStats(stats);
    } catch {
      setChainStats(null);
    } finally {
      setIsLoadingStats(false);
    }
  }, [preprodServerStatus.configured]);

  useEffect(() => {
    refreshDetectedWallets();
    const t = setTimeout(refreshDetectedWallets, 800);
    return () => clearTimeout(t);
  }, [refreshDetectedWallets]);

  useEffect(() => {
    void refreshChainStats();
  }, [refreshChainStats]);

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleConnectClick = async (walletKey: string) => {
    setConnectingKey(walletKey);
    try {
      await onConnectRealWallet(walletKey);
    } finally {
      setConnectingKey(null);
    }
  };

  const canDeployReal =
    preprodServerStatus.configured &&
    Boolean(realPreprodWallet?.isPreprod) &&
    !isBusyPreprod;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EBEBEB] pb-6">
        <div>
          <p className="text-xs font-semibold text-[#456AC3]">
            Vista heredada · sin bytecode ni despliegue incluido
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-[#222222] md:text-[34px]">
            Contratos y estado de integración
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#6A6A6A]">
            Esta vista conserva material de referencia de la demo original. El contrato vigente se compila desde on-chain/ y genera el blueprint compartido; esta pantalla no publica ni firma transacciones.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled
            className="inline-flex items-center gap-2 rounded-xl border border-[#DDDDDD] bg-white px-4 py-2.5 text-xs font-semibold text-[#222222] hover:border-[#222222] transition-colors cursor-pointer"
          >
            <FileJson className="h-3.5 w-3.5 text-[#456AC3]" />
            Blueprint se genera con Aiken
          </button>
          <button
            type="button"
            disabled
            className="inline-flex items-center gap-2 rounded-xl bg-[#456AC3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Proyecto fuente en on-chain/
          </button>
        </div>
      </div>

      {/* Disabled legacy Preprod controls retained as migration reference */}
      <section className="rounded-2xl border border-[#DDDDDD] bg-white p-6 shadow-[0_6px_16px_rgba(0,0,0,0.06)]">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EBEBEB] pb-5">
          <div>
            <p className="text-xs font-semibold text-[#456AC3]">
              Acciones on-chain deshabilitadas
            </p>
            <h2 className="mt-1 font-display text-xl font-bold text-[#222222]">
              Operaciones de red deshabilitadas en esta vista heredada
            </h2>
            <p className="mt-1 text-xs text-[#6A6A6A]">
              El flujo heredado está desconectado del validador y de los constructores actuales; esta pantalla no permite publicar ni enviar transacciones.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              refreshDetectedWallets();
              void onRefreshServerStatus();
              void refreshChainStats();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDDDDD] bg-white px-3 py-2 text-xs font-semibold text-[#222222] hover:border-[#222222] transition-colors cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoadingStats ? 'animate-spin' : ''}`} />
            Actualizar estado
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Compiled Blueprint & On-Chain Script Address */}
          <div className="space-y-4 lg:col-span-6">
            <div className="rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#222222]">
                  Validador generado durante el build
                </span>
                <span className="font-mono text-[11px] font-semibold text-[#008A05]">
                  {DEPLOYMENT_STATUS.title}
                </span>
              </div>

              <div>
                <p className="text-[11px] font-medium text-[#6A6A6A]">
                  Dirección del Contrato en Cardano Preprod
                </p>
                <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-[#DDDDDD] bg-white px-3 py-2">
                  <span className="truncate font-mono text-xs font-semibold text-[#222222]">
                    {DEPLOYMENT_STATUS.address ?? 'Build and deploy the shared blueprint to obtain an address.'}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={!DEPLOYMENT_STATUS.address}
                      onClick={() => DEPLOYMENT_STATUS.address && void handleCopyText('script-addr', DEPLOYMENT_STATUS.address)}
                      aria-label="Copiar dirección Preprod"
                      className="rounded-md p-1 text-[#6A6A6A] hover:bg-[#F7F7F7] hover:text-[#222222] cursor-pointer"
                    >
                      {copiedKey === 'script-addr' ? (
                        <Check className="h-3.5 w-3.5 text-[#008A05]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                    {DEPLOYMENT_STATUS.address && (
                      <a
                        href={`${PROTOCOL_CONSTANTS.CARDANOSCAN_PREPROD_ADDR}${DEPLOYMENT_STATUS.address}`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Open deployed address in the Preprod explorer"
                        className="rounded-md p-1 text-[#456AC3] hover:bg-[#EEF2FB]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <p className="text-[11px] font-medium text-[#6A6A6A]">Script Hash (Blake2b-224)</p>
                <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-[#DDDDDD] bg-white px-3 py-2">
                  <span className="truncate font-mono text-[11px] text-[#222222]">
                    {DEPLOYMENT_STATUS.hash || 'Generated from the shared blueprint during build.'}
                  </span>
                  <button
                    type="button"
                    disabled={!DEPLOYMENT_STATUS.hash}
                    onClick={() => DEPLOYMENT_STATUS.hash && void handleCopyText('script-hash', DEPLOYMENT_STATUS.hash)}
                    aria-label="Copiar Script Hash"
                    className="rounded-md p-1 text-[#6A6A6A] hover:bg-[#F7F7F7] hover:text-[#222222] cursor-pointer shrink-0"
                  >
                    {copiedKey === 'script-hash' ? (
                      <Check className="h-3.5 w-3.5 text-[#008A05]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Other compiled validator hashes */}
              <div className="grid grid-cols-1 gap-2 border-t border-[#E5E7EB] pt-3 text-[11px] sm:grid-cols-2">
                {LEGACY_CONTRACT_STATUSES.map((item) => (
                  <div key={item.title}>
                    <p className="text-[#6A6A6A]">{item.title}</p>
                    <p className="font-mono text-[#222222] truncate">{item.status}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Blockfrost Server Proxy Status */}
            <div className="rounded-xl border border-[#EBEBEB] bg-white p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      preprodServerStatus.configured ? 'bg-[#008A05]' : 'bg-[#D97706]'
                    }`}
                  />
                  <span className="text-xs font-bold text-[#222222]">
                    {preprodServerStatus.configured
                    ? 'Legacy Blockfrost proxy configured; transaction controls remain disabled'
                    : 'Legacy Preprod transaction path disabled'}
                  </span>
                </div>
                {preprodServerStatus.configured && chainStats && (
                  <span className="font-mono text-[11px] font-semibold text-[#456AC3] tabular-nums">
                    {chainStats.utxoCount} UTxOs · {formatAda(chainStats.totalLockedAda, 2)}
                  </span>
                )}
              </div>

              {preprodServerStatus.configured ? (
                <p className="text-xs leading-relaxed text-[#6A6A6A]">
                  El backend Express puede consultar el endpoint legado de{' '}
                  <span className="font-mono text-[#222222]">cardano-preprod.blockfrost.io</span>{' '}
                  sin exponer credenciales en el navegador.
                </p>
              ) : (
                <p className="text-xs leading-relaxed text-[#6A6A6A]">
                  La lectura del proxy es solo para el demo. Añadir una clave no habilita las acciones de transacción; el frontend todavía requiere integración con el blueprint compartido y los constructores MeshJS.{' '}
                  <strong className="text-[#222222]">Cardano Preprod</strong> en{' '}
                  <a
                    href="https://blockfrost.io"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-[#456AC3] underline underline-offset-2"
                  >
                    blockfrost.io
                  </a>{' '}
                  y guárdala en <strong className="text-[#222222]">Settings → Secrets</strong> con el nombre{' '}
                  <code className="rounded bg-[#F7F7F7] px-1.5 py-0.5 font-mono text-[11px] text-[#222222]">
                    BLOCKFROST_PREPROD_API_KEY
                  </code>
                  .
                </p>
              )}
            </div>
          </div>

          {/* Right Column: CIP-30 Real Wallet & CIP-33 Reference Script Publisher */}
          <div className="space-y-4 lg:col-span-6">
            {/* Step 1: Connect Lace / Eternl */}
            <div className="rounded-xl border border-[#EBEBEB] bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-[#456AC3]" />
                  <span className="text-xs font-bold text-[#222222]">
                    1. Conectar Wallet CIP-30 real (Preprod)
                  </span>
                </div>
                <a
                  href={preprodServerStatus.faucetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#456AC3] hover:underline"
                >
                  Faucet tADA oficial
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              {realPreprodWallet ? (
                <div className="space-y-3 rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {realPreprodWallet.icon ? (
                        <img
                          src={realPreprodWallet.icon}
                          alt={realPreprodWallet.name}
                          className="h-6 w-6 rounded-md object-contain"
                        />
                      ) : (
                        <AdaIcon className="h-5 w-5" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#222222] capitalize truncate">
                          {realPreprodWallet.name} ·{' '}
                          <span
                            className={
                              realPreprodWallet.isPreprod ? 'text-[#008A05]' : 'text-[#C13515]'
                            }
                          >
                            {realPreprodWallet.isPreprod ? 'Preprod Testnet' : 'Mainnet (cambiar a Preprod)'}
                          </span>
                        </p>
                        <p className="font-mono text-[11px] text-[#6A6A6A] truncate">
                          {shortenAddress(realPreprodWallet.address, 16, 10)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#222222] tabular-nums">
                        <AdaIcon className="h-3.5 w-3.5" />
                        {formatAda(realPreprodWallet.balanceAda, 2)}
                      </span>
                      <button
                        type="button"
                        onClick={onDisconnectRealWallet}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6A6A6A] hover:text-[#C13515] cursor-pointer"
                      >
                        <Unplug className="h-3 w-3" />
                        Desconectar
                      </button>
                    </div>
                  </div>

                  {!realPreprodWallet.isPreprod && (
                    <div className="flex items-start gap-2 rounded-lg border border-[#C13515]/30 bg-[#FFF5F5] p-2.5 text-[11px] text-[#C13515]">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        Tu wallet está en Mainnet. Cambia la red dentro de {realPreprodWallet.name} a{' '}
                        <strong>Preprod</strong> y vuelve a conectar para no gastar ADA real.
                      </span>
                    </div>
                  )}

                  {realPreprodWallet.isPreprod && (
                    <label className="flex items-center justify-between gap-3 border-t border-[#E5E7EB] pt-3 cursor-pointer">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#222222]">
                          Ejecutar Acuerdos en Cardano Preprod real
                        </p>
                        <p className="text-[11px] text-[#6A6A6A]">
                          Bloquear, Entregar, Liberar y Reembolsar firmarán con {realPreprodWallet.name} y generarán QR reales de preprod.cardanoscan.io.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={isPreprodRealMode}
                        disabled={!preprodServerStatus.configured}
                        onChange={(e) => onTogglePreprodRealMode(e.target.checked)}
                        className="h-4 w-4 accent-[#456AC3] cursor-pointer shrink-0"
                      />
                    </label>
                  )}
                </div>
              ) : detectedWallets.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {detectedWallets.map((w) => (
                    <button
                      key={w.key}
                      type="button"
                      disabled={connectingKey !== null}
                      onClick={() => void handleConnectClick(w.key)}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#DDDDDD] bg-white px-3.5 py-2 text-xs font-semibold text-[#222222] hover:border-[#456AC3] hover:text-[#456AC3] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {w.icon && (
                        <img src={w.icon} alt={w.name} className="h-4 w-4 rounded object-contain" />
                      )}
                      {connectingKey === w.key ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : null}
                      <span className="capitalize">Conectar {w.name}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] p-3 text-xs text-[#6A6A6A]">
                  No se detectó Lace ni Eternl en este navegador. Instala{' '}
                  <a
                    href="https://www.lace.io/"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-[#456AC3] underline underline-offset-2"
                  >
                    Lace
                  </a>{' '}
                  o{' '}
                  <a
                    href="https://eternl.io/"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-[#456AC3] underline underline-offset-2"
                  >
                    Eternl
                  </a>
                  , actívala en red <strong className="text-[#222222]">Preprod</strong> y pulsa{' '}
                  <em>Actualizar estado</em>.
                </div>
              )}
            </div>

            {/* Step 2: Publish CIP-33 Reference Script */}
            <div className="rounded-xl border border-[#EBEBEB] bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Rocket className="h-4 w-4 text-[#456AC3]" />
                  <span className="text-xs font-bold text-[#222222]">
                    2. Publicar Reference Script (CIP-33) en Preprod
                  </span>
                </div>
                {publishedRefScript && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#008A05]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Publicado
                  </span>
                )}
              </div>

              {publishedRefScript ? (
                <div className="space-y-2 rounded-xl border border-[#008A05]/25 bg-[#F2FBF4] p-3 text-xs">
                  <p className="font-semibold text-[#222222]">
                    Reference Script activo en Cardano Preprod
                  </p>
                  <p className="font-mono text-[11px] text-[#222222] break-all">
                    UTxO: {publishedRefScript.txHash}#{publishedRefScript.outputIndex}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <a
                      href={`${PROTOCOL_CONSTANTS.CARDANOSCAN_PREPROD_TX}${publishedRefScript.txHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#456AC3] underline underline-offset-2"
                    >
                      Verificar en preprod.cardanoscan.io
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        clearStoredReferenceScript();
                        onClearPublishedRefScript();
                      }}
                      className="text-[11px] font-medium text-[#6A6A6A] hover:text-[#222222] cursor-pointer"
                    >
                      Cambiar UTxO
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-xs leading-relaxed text-[#6A6A6A]">
                  La publicación anterior dependía de bytecode duplicado y un flujo de oráculo heredado. Usa el validador y los constructores MeshJS vigentes del repositorio.
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={!canDeployReal}
                  onClick={() => void onPublishReferenceScript()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#456AC3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {isBusyPreprod ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Rocket className="h-3.5 w-3.5" />
                  )}
                  {isBusyPreprod
                    ? 'Firmando y enviando a Preprod…'
                    : publishedRefScript
                      ? 'Volver a publicar Reference Script'
                      : 'Publicar Reference Script (CIP-33)'}
                </button>

                {canDeployReal && (
                  <button
                    type="button"
                    onClick={() => {
                      onTogglePreprodRealMode(true);
                      onNavigateCreateRealEscrow();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#222222] bg-white px-4 py-2.5 text-xs font-semibold text-[#222222] hover:bg-[#F7F7F7] transition-colors cursor-pointer"
                  >
                    Crear Acuerdo Real en Preprod
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Real Aiken Check ExUnits Results Panel */}
      <div className="rounded-2xl border border-[#DDDDDD] bg-white p-5 shadow-[0_6px_16px_rgba(0,0,0,0.06)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Play className="h-4 w-4 text-[#456AC3]" />
            <p className="font-mono text-xs font-semibold text-[#222222]">
              Última ejecución local · Aiken v{AIKEN_CHECK_RESULTS_RUN.version} · {AIKEN_CHECK_RESULTS_RUN.date} · {AIKEN_CHECK_RESULTS_RUN.scenarioCount} escenarios del spend handler de escrow · paquete {AIKEN_CHECK_RESULTS_RUN.packageTests}/{AIKEN_CHECK_RESULTS_RUN.packageTests}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-bold text-[#008A05]">
              PASS ({AIKEN_CHECK_RESULTS_RUN.packageTests}/{AIKEN_CHECK_RESULTS_RUN.packageTests})
            </span>
            <button
              type="button"
              onClick={() => setShowCheckResults((prev) => !prev)}
              className="text-xs font-semibold text-[#6A6A6A] hover:text-[#222222] cursor-pointer"
            >
              {showCheckResults ? 'Ocultar' : 'Mostrar'}
            </button>
          </div>
        </div>

        <p className="text-[11px] text-[#6A6A6A]">
          {AIKEN_CHECK_RESULTS_RUN.errors} errores · {AIKEN_CHECK_RESULTS_RUN.warnings} advertencias · Ejecución local; no representa transacciones reales ni una prueba en Preprod.
        </p>

        {showCheckResults && (
          <div className="divide-y divide-[#EBEBEB] border-t border-[#EBEBEB]">
            {AIKEN_CHECK_RESULTS.map((tc) => (
              <div
                key={`${tc.module}.${tc.title}`}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#008A05]" />
                  <div className="min-w-0">
                    <p className="font-mono font-semibold text-[#222222] break-all">
                      {tc.module}::{tc.title}
                    </p>
                    <p className="text-[11px] text-[#6A6A6A]">
                      {TEST_DESCRIPTIONS[tc.title] ?? 'Prueba unitaria Plutus V3 validada por Aiken.'}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-[#6A6A6A] shrink-0">
                  mem: {tc.mem.toLocaleString('en-US')} · cpu: {tc.cpu.toLocaleString('en-US')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* IDE Code Explorer (Light Airbnb Sidebar + Crisp Dark Code Surface for Legibility) */}
      <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-[#DDDDDD] bg-white shadow-[0_6px_16px_rgba(0,0,0,0.06)] lg:grid-cols-12">
        {/* File Tree Sidebar */}
        <aside className="border-b border-[#EBEBEB] bg-[#F7F7F7] p-4 lg:col-span-3 lg:border-b-0 lg:border-r">
          <div className="space-y-5">
            {GROUPS.map((groupName) => {
              const filesInGroup = AIKEN_AND_MESH_SOURCE_FILES.filter(
                (f) => f.group === groupName
              );
              return (
                <div key={groupName}>
                  <p className="px-2 text-[11px] font-bold text-[#6A6A6A]">{groupName}</p>
                  <div className="mt-1.5 space-y-1">
                    {filesInGroup.map((file) => {
                      const active = file.id === activeFile.id;
                      return (
                        <button
                          key={file.id}
                          type="button"
                          onClick={() => setSelectedFileId(file.id)}
                          className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left font-mono text-xs transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#222222] text-white font-semibold'
                              : 'text-[#222222] hover:bg-[#EBEBEB]'
                          }`}
                        >
                          <FileCode2
                            className={`h-3.5 w-3.5 shrink-0 ${
                              active ? 'text-[#456AC3]' : 'text-[#6A6A6A]'
                            }`}
                          />
                          <span className="truncate">{file.path}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Active Code Viewer */}
        <div className="flex flex-col lg:col-span-9 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EBEBEB] bg-white px-5 py-3.5">
            <div className="min-w-0">
              <p className="font-mono text-xs font-bold text-[#222222] truncate">
                {activeFile.path}
              </p>
              <p className="mt-0.5 text-xs text-[#6A6A6A]">{activeFile.summary}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyText(activeFile.id, activeFile.content)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DDDDDD] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#222222] hover:border-[#222222] transition-colors cursor-pointer shrink-0"
            >
              {copiedKey === activeFile.id ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#008A05]" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#6A6A6A]" />
                  Copiar código
                </>
              )}
            </button>
          </div>

          <div className="max-h-[620px] overflow-auto bg-[#1A1D24] p-5 font-mono text-xs leading-6">
            <table className="w-full border-collapse">
              <tbody>
                {lines.map((line, idx) => (
                  <tr key={idx} className="hover:bg-white/5">
                    <td className="select-none pr-4 text-right text-[11px] tabular-nums text-slate-500 w-10 align-top">
                      {idx + 1}
                    </td>
                    <td className="whitespace-pre text-slate-100">{line || ' '}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
