import { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Lock,
  Plug,
  Puzzle,
  RefreshCw,
  ShieldCheck,
  Store,
  Trash2,
  Unplug,
} from 'lucide-react';
import { AdaEscrowWalletCore, type AdaEscrowWalletCoreProps } from './AdaEscrowWalletCore';
import { AdaEscrowWalletPrivacyPolicy } from './AdaEscrowWalletPrivacyPolicy';
import {
  downloadExtensionZip,
  extractChromeExtensionId,
  getAdaEscrowExtensionProvider,
  getChromeWebStoreId,
  getChromeWebStoreUrl,
  getPrivacyPolicyUrl,
  isAdaEscrowExtensionInstalled,
  setChromeWebStoreId,
  subscribeToStoreConfigChanged,
} from './extensionBridge';

export type WalletModuleSubTab = 'install' | 'publish' | 'privacy';

interface AdaEscrowWalletModuleViewProps
  extends Omit<AdaEscrowWalletCoreProps, 'variant' | 'onClose' | 'onNavigateWalletModule'> {
  initialSubTab?: WalletModuleSubTab;
  isExtensionDisconnected?: boolean;
  onRecheckExtension: () => boolean;
  onTestExtensionPing: () => void;
}

const CWS_PERMISSION_JUSTIFICATION =
  'Single purpose: CIP-30 wallet signer for ADA Escrow smart contracts on Cardano Preprod. ' +
  'The "storage" permission stores the user active wallet role, Preprod test state, and pending transaction review strictly locally in chrome.storage.local without external transmission. ' +
  'Scoped content_scripts inject window.cardano.adaEscrow only on authorized ADA Escrow domains to exchange request/response signature messages.';

export function AdaEscrowWalletModuleView({
  initialSubTab = 'install',
  isExtensionDisconnected = false,
  onRecheckExtension,
  onTestExtensionPing,
  ...walletCoreProps
}: AdaEscrowWalletModuleViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<WalletModuleSubTab>(initialSubTab);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedPrivacyUrl, setCopiedPrivacyUrl] = useState(false);
  const [copiedJustification, setCopiedJustification] = useState(false);
  const [recheckFeedback, setRecheckFeedback] = useState<string | null>(null);
  const [pingResult, setPingResult] = useState<string | null>(null);

  const [storeId, setStoreId] = useState<string | null>(() => getChromeWebStoreId());
  const [storeIdInput, setStoreIdInput] = useState<string>(() => getChromeWebStoreId() ?? '');
  const [storeFeedback, setStoreFeedback] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    return subscribeToStoreConfigChanged(() => {
      const latest = getChromeWebStoreId();
      setStoreId(latest);
      setStoreIdInput(latest ?? '');
    });
  }, []);

  const installed = walletCoreProps.isBrowserExtensionInstalled;
  const isExtensionActivelyConnected =
    installed && walletCoreProps.isConnected && !isExtensionDisconnected;
  const chromeWebStoreUrl = getChromeWebStoreUrl(storeId);
  const privacyPolicyUrl = getPrivacyPolicyUrl();

  const handleCopyText = async (
    text: string,
    setFlag: (val: boolean) => void
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setFlag(true);
      setTimeout(() => setFlag(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleRecheck = () => {
    const found = onRecheckExtension();
    setRecheckFeedback(
      found
        ? 'Extensión ADA Escrow Wallet detectada y lista vía window.cardano.adaEscrow.'
        : 'Aún no se detecta la extensión en este navegador. Si ya la cargaste, recarga la pestaña.'
    );
  };

  const handleSaveStoreId = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = extractChromeExtensionId(storeIdInput);
    if (!parsed) {
      setStoreFeedback({
        type: 'error',
        text: 'Ingresa un ID válido de 32 letras (a-p) o pega el enlace completo de Chrome Web Store.',
      });
      return;
    }
    const saved = setChromeWebStoreId(parsed);
    if (saved) {
      setStoreId(saved);
      setStoreIdInput(saved);
      setStoreFeedback({
        type: 'ok',
        text: 'Enlace oficial de Chrome Web Store guardado. Todos los botones de instalación ahora redirigen a la tienda oficial.',
      });
    }
  };

  const handleClearStoreId = () => {
    setChromeWebStoreId(null);
    setStoreId(null);
    setStoreIdInput('');
    setStoreFeedback({
      type: 'ok',
      text: 'ID de Chrome Web Store eliminado. Los botones volvieron a ofrecer la descarga del paquete .zip.',
    });
  };

  const handleVerifyCip30 = async () => {
    const provider = getAdaEscrowExtensionProvider();
    if (!provider || !isAdaEscrowExtensionInstalled()) {
      setPingResult('Extensión no detectada. Operando en modo integrado tradicional.');
      return;
    }
    try {
      const api = await provider.enable();
      const [netId, addr] = await Promise.all([api.getNetworkId(), api.getChangeAddress()]);
      setPingResult(
        `Respuesta CIP-30 recibida: networkId=${netId} (Preprod) · changeAddress=${addr.slice(0, 16)}…${addr.slice(-6)}`
      );
      onTestExtensionPing();
    } catch {
      setPingResult('No se pudo completar el handshake CIP-30 con la extensión.');
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EBEBEB] pb-6">
        <div>
          <p className="text-xs font-semibold text-[#456AC3]">
            Módulo Independiente · Extensión CIP-30 · Cardano Preprod
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-[#222222] md:text-[34px]">
            ADA Escrow Wallet
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#6A6A6A]">
            Gestiona cuentas de Cliente, Trabajador y Tesorería, conecta la extensión nativa del navegador y prepara su publicación en Chrome Web Store para instalación en 1 clic.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleRecheck}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDDDDD] bg-white px-4 py-2.5 text-xs font-semibold text-[#222222] hover:border-[#222222] transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Detectar extensión
          </button>
          {isExtensionActivelyConnected ? (
            <>
              <button
                type="button"
                onClick={walletCoreProps.onDisconnect}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDDDDD] bg-white px-4 py-2.5 text-xs font-semibold text-[#C13515] hover:border-[#C13515] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Unplug className="h-3.5 w-3.5" />
                Desconectar sitio
              </button>
              <button
                type="button"
                onClick={walletCoreProps.onOpenExternalExtension}
                className="inline-flex items-center gap-2 rounded-xl bg-[#456AC3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Abrir ventana de la extensión
              </button>
            </>
          ) : installed ? (
            <button
              type="button"
              onClick={walletCoreProps.onConnect}
              className="inline-flex items-center gap-2 rounded-xl bg-[#456AC3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plug className="h-3.5 w-3.5" />
              Conectar con la extensión
            </button>
          ) : chromeWebStoreUrl ? (
            <a
              href={chromeWebStoreUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-[#456AC3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3756A6] transition-colors whitespace-nowrap"
            >
              <Store className="h-3.5 w-3.5" />
              Añadir a Chrome
            </a>
          ) : (
            <button
              type="button"
              onClick={() => downloadExtensionZip()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#456AC3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar paquete (.zip)
            </button>
          )}
        </div>
      </div>

      {/* Main 2-Column Module Workspace */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left: Live Interactive ADA Escrow Wallet Module */}
        <div className="lg:col-span-5">
          <AdaEscrowWalletCore variant="embedded" {...walletCoreProps} />
        </div>

        {/* Right: Tabbed Hub (Install / Chrome Web Store / Privacy Policy) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Segmented Module Sub-Navigation */}
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] p-1">
            <button
              type="button"
              onClick={() => setActiveSubTab('install')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeSubTab === 'install'
                  ? 'bg-white text-[#222222] shadow-xs'
                  : 'text-[#6A6A6A] hover:text-[#222222]'
              }`}
            >
              <Puzzle className="h-3.5 w-3.5" />
              Instalar extensión
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('publish')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeSubTab === 'publish'
                  ? 'bg-white text-[#222222] shadow-xs'
                  : 'text-[#6A6A6A] hover:text-[#222222]'
              }`}
            >
              <Store className="h-3.5 w-3.5" />
              Chrome Web Store
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('privacy')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeSubTab === 'privacy'
                  ? 'bg-white text-[#222222] shadow-xs'
                  : 'text-[#6A6A6A] hover:text-[#222222]'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              Política de Privacidad
            </button>
          </div>

          {/* SUB-TAB 1: INSTALL & DUAL-MODE ARCHITECTURE */}
          {activeSubTab === 'install' && (
            <div className="space-y-6">
              {!installed ? (
                <section className="rounded-2xl border border-[#DDDDDD] bg-white p-6 shadow-[0_6px_16px_rgba(0,0,0,0.08)] space-y-5">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EEF2FB] text-[#456AC3]">
                      {chromeWebStoreUrl ? (
                        <Store className="h-5 w-5" />
                      ) : (
                        <Puzzle className="h-5 w-5" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#456AC3]">
                        {chromeWebStoreUrl
                          ? 'Disponible en Chrome Web Store · Instalación directa en 1 clic'
                          : 'Extensión no detectada en tu navegador · Paquete Manifest V3 optimizado'}
                      </p>
                      <h2 className="mt-0.5 font-display text-xl font-bold text-[#222222]">
                        {chromeWebStoreUrl
                          ? 'Añade ADA Escrow Wallet desde Chrome Web Store'
                          : 'Instala ADA Escrow Wallet en Chrome, Brave o Edge'}
                      </h2>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#6A6A6A]">
                        Mientras no la instales, la plataforma funciona automáticamente con el módulo integrado de la izquierda. Al instalar el plugin, cada firma (<strong className="text-[#222222]">Lock, Deliver, Release, Refund</strong>) abrirá la ventana independiente de la extensión y devolverá el response firmado al sitio web, igual que MetaMask.
                      </p>
                    </div>
                  </div>

                  {chromeWebStoreUrl ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <a
                        href={chromeWebStoreUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-xl bg-[#456AC3] px-5 py-3 text-sm font-semibold text-white hover:bg-[#3756A6] transition-colors"
                      >
                        <Store className="h-4 w-4" />
                        Añadir a Chrome (Tienda oficial)
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => downloadExtensionZip()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDDDDD] bg-white px-4 py-3 text-xs font-semibold text-[#222222] hover:border-[#222222] transition-colors cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5 text-[#6A6A6A]" />
                        Descargar .zip local
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => downloadExtensionZip()}
                          className="inline-flex items-center gap-2 rounded-xl bg-[#456AC3] px-5 py-3 text-sm font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer"
                        >
                          <Download className="h-4 w-4" />
                          Descargar ADA Escrow Wallet (.zip)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyText('chrome://extensions', setCopiedUrl)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDDDDD] bg-white px-4 py-3 text-xs font-semibold text-[#222222] hover:border-[#222222] transition-colors cursor-pointer"
                        >
                          {copiedUrl ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[#008A05]" />
                              Copiado: chrome://extensions
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5 text-[#6A6A6A]" />
                              Copiar chrome://extensions
                            </>
                          )}
                        </button>
                      </div>

                      <p className="text-xs text-[#6A6A6A]">
                        ¿Quieres instalarla en 1 clic sin modo desarrollador igual que MetaMask?{' '}
                        <button
                          type="button"
                          onClick={() => setActiveSubTab('publish')}
                          className="font-semibold text-[#456AC3] underline underline-offset-2 hover:text-[#3756A6] cursor-pointer"
                        >
                          Configurar publicación en Chrome Web Store
                        </button>
                      </p>
                    </div>
                  )}

                  {recheckFeedback && (
                    <p className="rounded-xl bg-[#F7F7F7] px-3.5 py-2.5 text-xs text-[#222222]">
                      {recheckFeedback}
                    </p>
                  )}

                  {/* 3-Step Visual Local Install Guide */}
                  {!chromeWebStoreUrl && (
                    <div className="grid grid-cols-1 gap-3 border-t border-[#EBEBEB] pt-5 sm:grid-cols-3">
                      <div className="rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] p-4">
                        <p className="font-mono text-xs font-bold text-[#456AC3]">Paso 01</p>
                        <p className="mt-1 text-xs font-bold text-[#222222]">Descomprime el .zip</p>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#6A6A6A]">
                          Extrae <span className="font-mono">ada-escrow-wallet-extension.zip</span> en una carpeta nueva.
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] p-4">
                        <p className="font-mono text-xs font-bold text-[#456AC3]">Paso 02</p>
                        <p className="mt-1 text-xs font-bold text-[#222222]">Modo desarrollador</p>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#6A6A6A]">
                          Abre <span className="font-mono">chrome://extensions</span> (o Brave/Edge) y activa el interruptor superior derecho.
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] p-4">
                        <p className="font-mono text-xs font-bold text-[#456AC3]">Paso 03</p>
                        <p className="mt-1 text-xs font-bold text-[#222222]">Cargar descomprimida</p>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#6A6A6A]">
                          Selecciona la carpeta extraída con <span className="font-mono">manifest.json</span> y recarga esta pestaña.
                        </p>
                      </div>
                    </div>
                  )}
                </section>
              ) : isExtensionActivelyConnected ? (
                <section className="rounded-2xl border border-[#008A05]/30 bg-[#F0FDF4] p-6 space-y-4">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 h-6 w-6 text-[#008A05] shrink-0" />
                    <div>
                      <p className="text-xs font-semibold text-[#008A05]">
                        Plugin CIP-30 conectado · window.cardano.adaEscrow
                      </p>
                      <h2 className="mt-0.5 font-display text-xl font-bold text-[#222222]">
                        Extensión ADA Escrow Wallet activa en tu navegador
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[#222222]">
                        El sitio web está enviando todas las solicitudes de firma directamente a tu extensión instalada y recibiendo el response firmado para completar el circuito.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={walletCoreProps.onOpenExternalExtension}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#456AC3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Abrir ventana de la extensión
                    </button>
                    <button
                      type="button"
                      onClick={handleVerifyCip30}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#222222] bg-white px-4 py-2.5 text-xs font-semibold text-[#222222] hover:bg-[#F7F7F7] transition-colors cursor-pointer"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                      Probar Request / Response CIP-30
                    </button>
                    <button
                      type="button"
                      onClick={walletCoreProps.onDisconnect}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#C13515]/30 bg-white px-4 py-2.5 text-xs font-semibold text-[#C13515] hover:border-[#C13515] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                    >
                      <Unplug className="h-3.5 w-3.5" />
                      Desconectar sitio de la extensión
                    </button>
                  </div>

                  {pingResult && (
                    <p className="rounded-xl border border-[#008A05]/20 bg-white px-3.5 py-2.5 font-mono text-[11px] text-[#222222]">
                      {pingResult}
                    </p>
                  )}
                </section>
              ) : (
                <section className="rounded-2xl border border-[#DDDDDD] bg-white p-6 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F7F7F7] text-[#6A6A6A]">
                      <Unplug className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#6A6A6A]">
                        Extensión detectada · Sitio desconectado
                      </p>
                      <h2 className="mt-0.5 font-display text-xl font-bold text-[#222222]">
                        Este sitio está desconectado de tu extensión
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[#6A6A6A]">
                        La sincronización automática y el envío de solicitudes CIP-30 hacia la extensión <strong className="text-[#222222]">ADA Escrow Wallet</strong> están pausados. Cuando quieras volver a firmar con la extensión del navegador, pulsa reconectar.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={walletCoreProps.onConnect}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#456AC3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer"
                    >
                      <Plug className="h-3.5 w-3.5" />
                      Reconectar con la extensión
                    </button>
                  </div>
                </section>
              )}

              {/* Architecture & Dual-Mode Circuit Card */}
              <section className="rounded-2xl border border-[#EBEBEB] bg-white p-6 space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-[#EBEBEB] pb-4">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#222222]">
                      Cómo funciona el circuito Request → Response (Modo Dual)
                    </h3>
                    <p className="mt-0.5 text-xs text-[#6A6A6A]">
                      Misma experiencia que MetaMask / Lace con respaldo automático si el usuario no tiene el plugin.
                    </p>
                  </div>
                  <ShieldCheck className="h-5 w-5 text-[#456AC3] shrink-0" />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
                  <div className="rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] p-4 space-y-2">
                    <p className="font-bold text-[#222222]">1. Con extensión instalada</p>
                    <ul className="space-y-1.5 text-[#6A6A6A]">
                      <li>• La web detecta <span className="font-mono text-[#222222]">window.cardano.adaEscrow</span>.</li>
                      <li>• Envía el payload (<span className="font-mono text-[#222222]">requestSignature</span>) al service worker.</li>
                      <li>• Se abre la ventana nativa del plugin para revisar UTxOs y Datum.</li>
                      <li>• Al firmar, devuelve <span className="font-mono text-[#222222]">{'{ approved, txHash }'}</span> y la web continúa el flujo.</li>
                    </ul>
                  </div>

                  <div className="rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] p-4 space-y-2">
                    <p className="font-bold text-[#222222]">2. Sin extensión (modo tradicional)</p>
                    <ul className="space-y-1.5 text-[#6A6A6A]">
                      <li>• No bloquea ni obliga a instalar nada para probar el sistema.</li>
                      <li>• Abre automáticamente el módulo integrado de ADA Escrow Wallet.</li>
                      <li>• Permite alternar entre Cliente, Trabajador y Tesorería al instante.</li>
                      <li>• Ofrece instalarla desde Chrome Web Store o descargar el <span className="font-mono text-[#222222]">.zip</span>.</li>
                    </ul>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* SUB-TAB 2: CHROME WEB STORE PUBLICATION & LINK CONFIG */}
          {activeSubTab === 'publish' && (
            <div className="space-y-6">
              {/* Store ID Connector */}
              <section className="rounded-2xl border border-[#DDDDDD] bg-white p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#456AC3]">
                      Enlace directo de instalación en 1 clic
                    </p>
                    <h2 className="mt-0.5 font-display text-lg font-bold text-[#222222]">
                      Conectar ficha publicada en Chrome Web Store
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#6A6A6A]">
                      Cuando Google apruebe la extensión, pega aquí el ID de 32 letras o la URL completa de tu ficha. Automáticamente todos los botones de descarga del sitio se transformarán en <strong className="text-[#222222]">Añadir a Chrome</strong>.
                    </p>
                  </div>
                  <Store className="h-5 w-5 text-[#456AC3] shrink-0" />
                </div>

                <form onSubmit={handleSaveStoreId} className="space-y-3">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={storeIdInput}
                      onChange={(e) => {
                        setStoreIdInput(e.target.value);
                        setStoreFeedback(null);
                      }}
                      placeholder="Ej: nkbihfbeogaeaoehlefnkodbefgpgknn o URL de Chrome Web Store"
                      className="flex-1 rounded-xl border border-[#DDDDDD] bg-white px-3.5 py-2.5 font-mono text-xs text-[#222222] placeholder:text-[#6A6A6A] focus:border-[#456AC3] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-[#456AC3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Guardar enlace oficial
                    </button>
                    {storeId && (
                      <button
                        type="button"
                        onClick={handleClearStoreId}
                        title="Quitar enlace de Chrome Web Store"
                        className="inline-flex items-center justify-center rounded-xl border border-[#DDDDDD] bg-white px-3 py-2.5 text-xs font-semibold text-[#6A6A6A] hover:border-[#C13515] hover:text-[#C13515] transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {storeFeedback && (
                    <p
                      className={`rounded-xl px-3.5 py-2.5 text-xs ${
                        storeFeedback.type === 'ok'
                          ? 'bg-[#F0FDF4] text-[#008A05] border border-[#008A05]/20'
                          : 'bg-[#FEF2F2] text-[#C13515] border border-[#C13515]/20'
                      }`}
                    >
                      {storeFeedback.text}
                    </p>
                  )}

                  {chromeWebStoreUrl && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#008A05]/25 bg-[#F0FDF4] px-4 py-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#008A05]">Ficha oficial vinculada</p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#222222] truncate">
                          {chromeWebStoreUrl}
                        </p>
                      </div>
                      <a
                        href={chromeWebStoreUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#456AC3] underline underline-offset-2 hover:text-[#3756A6] whitespace-nowrap"
                      >
                        Abrir ficha
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </form>
              </section>

              {/* Store Submission Readiness Kit */}
              <section className="rounded-2xl border border-[#EBEBEB] bg-white p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EBEBEB] pb-4">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#222222]">
                      Kit listo para subir a Chrome Web Store
                    </h3>
                    <p className="mt-0.5 text-xs text-[#6A6A6A]">
                      Permisos optimizados a privilegio mínimo para agilizar la aprobación de Google.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadExtensionZip()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#222222] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#333333] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Descargar .zip de producción
                  </button>
                </div>

                <ul className="space-y-2.5 text-xs text-[#222222]">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-[#008A05] shrink-0" />
                    <span>
                      <strong>Manifest V3 limpio:</strong> <span className="font-mono">manifest.json</span> en la raíz del <span className="font-mono">.zip</span>, solo permiso <span className="font-mono">storage</span> y sin <span className="font-mono">host_permissions</span> amplios.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-[#008A05] shrink-0" />
                    <span>
                      <strong>Íconos oficiales empaquetados:</strong> <span className="font-mono">16×16</span>, <span className="font-mono">48×48</span> y <span className="font-mono">128×128</span> PNG incluidos.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-[#008A05] shrink-0" />
                    <span>
                      <strong>Dominios acotados:</strong> configurado para <span className="font-mono">https://*.run.app/*</span> y <span className="font-mono">localhost</span> (agrega tu dominio propio en <span className="font-mono">manifest.json</span> si publicas en un dominio personalizado).
                    </span>
                  </li>
                </ul>

                {/* Copyable Google Form Fields */}
                <div className="grid grid-cols-1 gap-3 border-t border-[#EBEBEB] pt-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] p-3.5 space-y-2">
                    <p className="text-xs font-bold text-[#222222]">
                      URL de Política de Privacidad
                    </p>
                    <p className="font-mono text-[11px] break-all text-[#6A6A6A]">
                      {privacyPolicyUrl}
                    </p>
                    <div className="flex items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => handleCopyText(privacyPolicyUrl, setCopiedPrivacyUrl)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#456AC3] hover:text-[#3756A6] cursor-pointer"
                      >
                        {copiedPrivacyUrl ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#008A05]" />
                            Copiada
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copiar URL
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSubTab('privacy')}
                        className="text-xs font-semibold text-[#6A6A6A] underline underline-offset-2 hover:text-[#222222] cursor-pointer"
                      >
                        Ver documento
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] p-3.5 space-y-2">
                    <p className="text-xs font-bold text-[#222222]">
                      Justificación de permisos (Privacy Practices)
                    </p>
                    <p className="text-[11px] leading-relaxed text-[#6A6A6A] line-clamp-3">
                      {CWS_PERMISSION_JUSTIFICATION}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(CWS_PERMISSION_JUSTIFICATION, setCopiedJustification)
                      }
                      className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-[#456AC3] hover:text-[#3756A6] cursor-pointer"
                    >
                      {copiedJustification ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#008A05]" />
                          Texto copiado
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copiar justificación en inglés
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EBEBEB] pt-4 text-xs text-[#6A6A6A]">
                  <span>
                    Recuerda: también puedes fijar el ID en <span className="font-mono text-[#222222]">VITE_ADA_ESCROW_CWS_ID</span> para todos los usuarios.
                  </span>
                  <a
                    href="https://chrome.google.com/webstore/devconsole"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#456AC3] hover:text-[#3756A6] whitespace-nowrap"
                  >
                    Abrir Developer Dashboard
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </section>
            </div>
          )}

          {/* SUB-TAB 3: PRIVACY POLICY */}
          {activeSubTab === 'privacy' && <AdaEscrowWalletPrivacyPolicy />}
        </div>
      </div>
    </div>
  );
}
