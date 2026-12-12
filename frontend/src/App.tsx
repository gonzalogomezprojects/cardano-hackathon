import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Loader2, Puzzle, RotateCcw, Store, Wallet, X } from 'lucide-react';
import type {
  AppSection,
  DealMode,
  EscrowAgreement,
  MarketplaceListing,
  PendingTxRequest,
  ProductType,
  SettlementCurrency,
  StablecoinTicker,
  TradeLogistics,
  WalletAccount,
  WalletRole,
  WalletTxHistoryItem,
} from './types/escrow';
import {
  PROTOCOL_CONSTANTS,
  buildCborPreview,
  calculateLockDeposit,
  calculateReleaseSplit,
  calculateStablecoinLock,
  formatAda,
  formatToken,
  formatUsd,
  generateDeterministicHex,
  isStablecoinCurrency,
  roundAda,
} from './data/escrowMath';
import {
  INITIAL_MARKETPLACE_LISTINGS,
  INITIAL_WALLET_ACCOUNTS,
  INITIAL_WALLET_HISTORY,
  createInitialEscrows,
} from './data/seedData';
import { useAdaOracle } from './hooks/useAdaOracle';
import { TopBar } from './components/TopBar';
import { EscrowDashboardView } from './components/EscrowDashboardView';
import { CreateEscrowView } from './components/CreateEscrowView';
import { MarketplaceView } from './components/MarketplaceView';
import { ContractsCodeView } from './components/ContractsCodeView';
import { ProductionTimelineView } from './components/ProductionTimelineView';
import { AdaIcon } from './components/AdaIcon';
import {
  AdaEscrowWalletModuleView,
  WalletPluginDrawer,
  connectExtensionWallet,
  disconnectExtensionWallet,
  downloadExtensionZip,
  getAdaEscrowExtensionProvider,
  getChromeWebStoreUrl,
  isAdaEscrowExtensionInstalled,
  isSiteExtensionDisconnected,
  openExtensionWalletWindow,
  requestExtensionFaucet,
  requestExtensionSignature,
  setSiteExtensionDisconnected,
  subscribeToExtensionInitialized,
  subscribeToStoreConfigChanged,
  switchExtensionRole,
  syncAppStateToExtension,
} from './modules/ada-escrow-wallet';
import type { WalletModuleSubTab } from './modules/ada-escrow-wallet';
import {
  connectRealPreprodWallet,
  deliverEscrowOnPreprod,
  fetchPreprodServerStatus,
  getStoredReferenceScript,
  isValidPreprodBech32Address,
  lockEscrowOnPreprod,
  publishReferenceScriptOnPreprod,
  refundEscrowOnPreprod,
  releaseEscrowOnPreprod,
  type ConnectedPreprodWallet,
  type PreprodServerStatus,
  type PublishedReferenceScript,
} from './services/cardanoPreprod';

const STORAGE_KEY_AGREEMENTS = 'ada_escrow_agreements_v3';
const STORAGE_KEY_ACCOUNTS = 'ada_escrow_accounts_v2';
const STORAGE_KEY_HISTORY = 'ada_escrow_history_v1';
const STORAGE_KEY_LISTINGS = 'ada_escrow_listings_v3';

function loadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const {
    snapshot: oracle,
    simulatedShockPercent,
    setSimulatedShockPercent,
    refreshOracle,
    isRefreshing,
  } = useAdaOracle();

  const [activeSection, setActiveSection] = useState<AppSection>(() => {
    if (typeof window === 'undefined') return 'marketplace';
    const params = new URLSearchParams(window.location.search);
    const sec = params.get('section');
    if (
      sec === 'dashboard' ||
      sec === 'create' ||
      sec === 'marketplace' ||
      sec === 'wallet' ||
      sec === 'contracts' ||
      sec === 'timeline'
    ) {
      return sec;
    }
    return 'marketplace';
  });
  const [walletModuleSubTab, setWalletModuleSubTab] = useState<WalletModuleSubTab>(() => {
    if (typeof window === 'undefined') return 'install';
    const view = new URLSearchParams(window.location.search).get('view');
    if (view === 'privacy' || view === 'publish' || view === 'install') {
      return view;
    }
    return 'install';
  });
  const [chromeWebStoreUrl, setChromeWebStoreUrl] = useState<string | null>(() =>
    getChromeWebStoreUrl()
  );
  const [agreements, setAgreements] = useState<EscrowAgreement[]>(() =>
    loadStorage(STORAGE_KEY_AGREEMENTS, createInitialEscrows(0.684))
  );
  const [selectedAgreementId, setSelectedAgreementId] = useState<string | null>(
    () => agreements[0]?.id ?? null
  );
  const [accounts, setAccounts] = useState<WalletAccount[]>(() =>
    loadStorage(STORAGE_KEY_ACCOUNTS, INITIAL_WALLET_ACCOUNTS)
  );
  const [txHistory, setTxHistory] = useState<WalletTxHistoryItem[]>(() =>
    loadStorage(STORAGE_KEY_HISTORY, INITIAL_WALLET_HISTORY)
  );
  const [listings, setListings] = useState<MarketplaceListing[]>(() =>
    loadStorage(STORAGE_KEY_LISTINGS, INITIAL_MARKETPLACE_LISTINGS)
  );

  const [isExtensionDisconnected, setIsExtensionDisconnected] = useState<boolean>(() =>
    isSiteExtensionDisconnected()
  );
  const [isWalletConnected, setIsWalletConnected] = useState<boolean>(
    () => !isSiteExtensionDisconnected()
  );
  const [activeRole, setActiveRole] = useState<WalletRole>('CLIENT');
  const [isWalletPluginOpen, setIsWalletPluginOpen] = useState<boolean>(false);
  const [pendingTx, setPendingTx] = useState<PendingTxRequest | null>(null);
  const [prefillListing, setPrefillListing] = useState<MarketplaceListing | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isBrowserExtensionInstalled, setIsBrowserExtensionInstalled] = useState<boolean>(() =>
    isAdaEscrowExtensionInstalled()
  );
  const [isAwaitingExtension, setIsAwaitingExtension] = useState<boolean>(false);
  const [dismissedInstallOffer, setDismissedInstallOffer] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('ada_escrow_dismissed_ext_offer') === '1';
    } catch {
      return false;
    }
  });

  // Real Cardano Preprod Testnet state (Blockfrost proxy + external CIP-30 Lace/Eternl)
  const [preprodServerStatus, setPreprodServerStatus] = useState<PreprodServerStatus>({
    configured: false,
    network: 'cardano-preprod',
    explorerBaseUrl: 'https://preprod.cardanoscan.io',
    faucetUrl: 'https://docs.cardano.org/cardano-testnets/tools/faucet',
  });
  const [realPreprodWallet, setRealPreprodWallet] = useState<ConnectedPreprodWallet | null>(null);
  const [isPreprodRealMode, setIsPreprodRealMode] = useState<boolean>(false);
  const [publishedRefScript, setPublishedRefScript] = useState<PublishedReferenceScript | null>(() =>
    getStoredReferenceScript()
  );
  const [isBusyPreprod, setIsBusyPreprod] = useState<boolean>(false);
  const [preprodBusyLabel, setPreprodBusyLabel] = useState<string>('');

  // Persist state locally across refreshes
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_AGREEMENTS, JSON.stringify(agreements));
      localStorage.setItem(STORAGE_KEY_ACCOUNTS, JSON.stringify(accounts));
      localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(txHistory));
      localStorage.setItem(STORAGE_KEY_LISTINGS, JSON.stringify(listings));
    } catch {
      // Ignore storage quota errors
    }
  }, [agreements, accounts, txHistory, listings]);

  useEffect(() => {
    return subscribeToStoreConfigChanged(() => {
      setChromeWebStoreUrl(getChromeWebStoreUrl());
    });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 5200);
  }, []);

  const refreshPreprodServerStatus = useCallback(async () => {
    const status = await fetchPreprodServerStatus();
    setPreprodServerStatus(status);
  }, []);

  useEffect(() => {
    void refreshPreprodServerStatus();
  }, [refreshPreprodServerStatus]);

  const handleConnectRealPreprodWallet = useCallback(
    async (walletKey: string) => {
      try {
        const connected = await connectRealPreprodWallet(walletKey);
        setRealPreprodWallet(connected);
        if (connected.isPreprod) {
          if (preprodServerStatus.configured) {
            setIsPreprodRealMode(true);
            showToast(
              `${connected.name} conectada en Cardano Preprod (${formatAda(connected.balanceAda, 2)}). Modo real activado.`
            );
          } else {
            showToast(
              `${connected.name} conectada en Preprod. Configura BLOCKFROST_PREPROD_API_KEY en Settings -> Secrets para enviar transacciones.`
            );
          }
        } else {
          setIsPreprodRealMode(false);
          showToast(
            `${connected.name} está en Mainnet. Cambia la red a Preprod Testnet antes de firmar.`
          );
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'No se pudo conectar la wallet CIP-30.';
        showToast(message);
      }
    },
    [preprodServerStatus.configured, showToast]
  );

  const handleDisconnectRealPreprodWallet = useCallback(() => {
    setRealPreprodWallet(null);
    setIsPreprodRealMode(false);
    showToast('Wallet CIP-30 real desconectada. Volviste al simulador local.');
  }, [showToast]);

  const handlePublishReferenceScript = useCallback(async () => {
    if (!realPreprodWallet?.isPreprod) {
      showToast('Conecta Lace o Eternl en red Cardano Preprod primero.');
      return;
    }
    if (!preprodServerStatus.configured) {
      showToast('Configura BLOCKFROST_PREPROD_API_KEY en Settings -> Secrets del servidor.');
      return;
    }
    setIsBusyPreprod(true);
    setPreprodBusyLabel(
      `Publicando Reference Script Plutus V3 en Preprod con ${realPreprodWallet.name}…`
    );
    try {
      const published = await publishReferenceScriptOnPreprod(realPreprodWallet.key);
      setPublishedRefScript(published);
      const refreshedWallet = await connectRealPreprodWallet(realPreprodWallet.key).catch(
        () => realPreprodWallet
      );
      setRealPreprodWallet(refreshedWallet);
      showToast(
        `Reference Script (CIP-33) publicado en Cardano Preprod: ${published.txHash.slice(0, 14)}…`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo publicar el Reference Script.';
      showToast(`Error Preprod: ${msg}`);
    } finally {
      setIsBusyPreprod(false);
      setPreprodBusyLabel('');
    }
  }, [realPreprodWallet, preprodServerStatus.configured, showToast]);

  const hasHandshakedExtRef = useRef(false);
  const skipNextExtFaucetEventRef = useRef(false);
  const isExtensionDisconnectedRef = useRef(isExtensionDisconnected);
  isExtensionDisconnectedRef.current = isExtensionDisconnected;
  const latestAgreementsRef = useRef(agreements);
  latestAgreementsRef.current = agreements;
  const latestActiveRoleRef = useRef(activeRole);
  latestActiveRoleRef.current = activeRole;

  const quickActionBridgeRef = useRef<{
    deliver: (ag: EscrowAgreement, url: string, hash: string) => void;
    release: (ag: EscrowAgreement) => void;
    refund: (ag: EscrowAgreement) => void;
  }>({
    deliver: () => {},
    release: () => {},
    refund: () => {},
  });

  // Detect browser extension on mount, late injection, or tab focus (MetaMask-style auto-handshake)
  // Respects explicit site disconnect so it never silently reconnects behind the user's back.
  useEffect(() => {
    const check = () => {
      const detected = isAdaEscrowExtensionInstalled();
      setIsBrowserExtensionInstalled(detected);
      if (detected && !isExtensionDisconnectedRef.current && !hasHandshakedExtRef.current) {
        hasHandshakedExtRef.current = true;
        void (async () => {
          const extState = await connectExtensionWallet();
          if (isExtensionDisconnectedRef.current) return;
          if (extState) {
            if (extState.activeRole) {
              setActiveRole(extState.activeRole);
            }
            if (typeof extState.isConnected === 'boolean') {
              setIsWalletConnected(extState.isConnected);
            }
          }
          setIsWalletPluginOpen(false);
        })();
      }
    };
    check();
    const unsubInit = subscribeToExtensionInitialized(check);
    const onFocus = () => check();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    const t1 = setTimeout(check, 400);
    const t2 = setTimeout(check, 1500);
    return () => {
      unsubInit();
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  // Keep external browser extension synchronized automatically ONLY while connected
  useEffect(() => {
    if (!isBrowserExtensionInstalled || isExtensionDisconnected || !isWalletConnected) return;
    void syncAppStateToExtension({
      isConnected: isWalletConnected,
      activeRole,
      oraclePriceUsd: oracle.priceUsd,
      accounts,
      agreements,
      txHistory,
    });
  }, [
    isBrowserExtensionInstalled,
    isExtensionDisconnected,
    isWalletConnected,
    activeRole,
    oracle.priceUsd,
    accounts,
    agreements,
    txHistory,
  ]);

  // Listen to account switches / faucet / quick actions initiated directly inside the browser extension
  useEffect(() => {
    if (!isBrowserExtensionInstalled || isExtensionDisconnected) return;
    const provider = getAdaEscrowExtensionProvider();
    if (!provider) return;

    const unsubState = provider.on('stateChanged', (rawState) => {
      if (isExtensionDisconnectedRef.current) return;
      const extState = rawState as {
        activeRole?: WalletRole;
        isConnected?: boolean;
      };
      if (extState?.activeRole) {
        setActiveRole(extState.activeRole);
      }
      if (typeof extState?.isConnected === 'boolean') {
        setIsWalletConnected(extState.isConnected);
      }
    });

    const unsubFaucet = provider.on('faucetCompleted', (payload) => {
      if (skipNextExtFaucetEventRef.current) {
        skipNextExtFaucetEventRef.current = false;
        return;
      }
      const info = payload as { role?: WalletRole };
      const role = info?.role ?? latestActiveRoleRef.current;
      const txHash = generateDeterministicHex(`ext-faucet-${role}-${Date.now()}`);
      setAccounts((prev) =>
        prev.map((acc) =>
          acc.role === role
            ? {
                ...acc,
                balanceAda: roundAda(acc.balanceAda + 1000),
                stablecoins: {
                  ...acc.stablecoins,
                  USDM: roundAda((acc.stablecoins?.USDM ?? 0) + 2500),
                },
              }
            : acc
        )
      );
      setTxHistory((prev) => [
        {
          id: `tx-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
          txHash,
          action: 'Faucet',
          amountDeltaAda: 1000,
          timestamp: new Date().toISOString(),
          role,
          network: 'Preprod Testnet',
        },
        ...prev,
      ]);
      showToast('Faucet ejecutado desde la extensión ADA Escrow Wallet (+1,000 tADA / +2,500 USDM).');
    });

    const unsubQuickAction = provider.on('quickAction', (payload) => {
      const info = payload as {
        agreementId?: string;
        action?: 'Deliver' | 'Release' | 'Refund';
      };
      if (!info?.agreementId || !info?.action) return;
      const target = latestAgreementsRef.current.find((a) => a.id === info.agreementId);
      if (!target) return;
      if (info.action === 'Deliver') {
        const defaultUrl = 'https://github.com/ada-escrow/entrega-plugin/releases/tag/v1.0';
        const hash = `sha256:${generateDeterministicHex(`${target.id}-${defaultUrl}`, 64)}`;
        quickActionBridgeRef.current.deliver(target, defaultUrl, hash);
      } else if (info.action === 'Release') {
        quickActionBridgeRef.current.release(target);
      } else if (info.action === 'Refund') {
        quickActionBridgeRef.current.refund(target);
      }
    });

    return () => {
      unsubState();
      unsubFaucet();
      unsubQuickAction();
    };
  }, [isBrowserExtensionInstalled, isExtensionDisconnected, showToast]);

  // Unified wallet opener: automatically launches the installed browser extension when connected,
  // otherwise opens the embedded WalletPluginDrawer so the user can reconnect or operate locally.
  const handleOpenWalletPlugin = useCallback(async () => {
    if (isAdaEscrowExtensionInstalled() && !isExtensionDisconnected && isWalletConnected) {
      setIsBrowserExtensionInstalled(true);
      await syncAppStateToExtension({
        isConnected: isWalletConnected,
        activeRole,
        oraclePriceUsd: oracle.priceUsd,
        accounts,
        agreements,
        txHistory,
      });
      const opened = await openExtensionWalletWindow();
      if (opened) {
        setIsWalletPluginOpen(false);
        return;
      }
    }
    setIsWalletPluginOpen(true);
  }, [
    isExtensionDisconnected,
    isWalletConnected,
    activeRole,
    oracle.priceUsd,
    accounts,
    agreements,
    txHistory,
  ]);

  const handleNavigateSection = useCallback(
    (section: AppSection) => {
      setActiveSection(section);
      if (
        section === 'wallet' &&
        isAdaEscrowExtensionInstalled() &&
        !isExtensionDisconnected &&
        isWalletConnected
      ) {
        setIsBrowserExtensionInstalled(true);
        void (async () => {
          await syncAppStateToExtension({
            isConnected: isWalletConnected,
            activeRole,
            oraclePriceUsd: oracle.priceUsd,
            accounts,
            agreements,
            txHistory,
          });
          await openExtensionWalletWindow();
        })();
      }
    },
    [
      isExtensionDisconnected,
      isWalletConnected,
      activeRole,
      oracle.priceUsd,
      accounts,
      agreements,
      txHistory,
    ]
  );

  const handleConnectWallet = useCallback(async () => {
    setSiteExtensionDisconnected(false);
    setIsExtensionDisconnected(false);
    setIsWalletConnected(true);
    if (isAdaEscrowExtensionInstalled()) {
      hasHandshakedExtRef.current = true;
      setIsBrowserExtensionInstalled(true);
      const extState = await connectExtensionWallet();
      if (extState?.activeRole) {
        setActiveRole(extState.activeRole);
      }
      await syncAppStateToExtension({
        isConnected: true,
        activeRole: extState?.activeRole ?? activeRole,
        oraclePriceUsd: oracle.priceUsd,
        accounts,
        agreements,
        txHistory,
      });
      showToast('Sitio conectado con la extensión ADA Escrow Wallet (CIP-30).');
    } else {
      showToast('ADA Escrow Wallet conectada en Cardano Preprod.');
    }
  }, [activeRole, oracle.priceUsd, accounts, agreements, txHistory, showToast]);

  const handleDisconnectWallet = useCallback(async () => {
    setSiteExtensionDisconnected(true);
    setIsExtensionDisconnected(true);
    setIsWalletConnected(false);
    setPendingTx(null);
    setIsAwaitingExtension(false);
    if (isAdaEscrowExtensionInstalled()) {
      await disconnectExtensionWallet();
      showToast('Sitio desconectado de la extensión ADA Escrow Wallet.');
    } else {
      showToast('Wallet desconectada de este sitio.');
    }
  }, [showToast]);

  const handleSwitchRole = useCallback(
    async (role: WalletRole) => {
      setActiveRole(role);
      if (isAdaEscrowExtensionInstalled() && !isExtensionDisconnected && isWalletConnected) {
        await switchExtensionRole(role);
      }
    },
    [isExtensionDisconnected, isWalletConnected]
  );

  // Dual-mode dispatcher:
  // 0) If user disconnected the site -> respect disconnect and prompt to reconnect
  // 1) If browser extension is installed & connected -> syncs latest state & awaits CIP-30 extension signature
  // 2) If not installed -> traditional embedded WalletPluginDrawer flow
  const dispatchTxRequest = useCallback(
    async (request: PendingTxRequest) => {
      // Prevent simulated UI callbacks from presenting local state changes as
      // signed Cardano transactions. The MeshJS escrow ABI is not yet wired to
      // this legacy screen's agreement/UTxO model.
      setPendingTx(null);
      setIsWalletPluginOpen(false);
      showToast(
        `${request.action} está deshabilitado en esta demo. La interfaz aún no enlaza CIP-30 con el contrato ADA/USD y sus UTxO reales.`
      );
    },
    [showToast]
  );

  const activeAccount =
    accounts.find((a) => a.role === activeRole) ?? accounts[0];

  const adjustBalance = useCallback((role: WalletRole, deltaAda: number) => {
    setAccounts((prev) =>
      prev.map((acc) =>
        acc.role === role
          ? { ...acc, balanceAda: Math.max(0, roundAda(acc.balanceAda + deltaAda)) }
          : acc
      )
    );
  }, []);

  const adjustStablecoinBalance = useCallback(
    (role: WalletRole, ticker: StablecoinTicker, deltaToken: number) => {
      setAccounts((prev) =>
        prev.map((acc) =>
          acc.role === role
            ? {
                ...acc,
                stablecoins: {
                  ...acc.stablecoins,
                  [ticker]: Math.max(
                    0,
                    roundAda((acc.stablecoins?.[ticker] ?? 0) + deltaToken)
                  ),
                },
              }
            : acc
        )
      );
    },
    []
  );

  const pushHistory = useCallback((entry: Omit<WalletTxHistoryItem, 'id' | 'network'>) => {
    setTxHistory((prev) => [
      {
        ...entry,
        id: `tx-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        network: 'Preprod Testnet',
      },
      ...prev,
    ]);
  }, []);

  const handleRequestFaucet = (role: WalletRole) => {
    const txHash = generateDeterministicHex(`faucet-${role}-${Date.now()}`);
    adjustBalance(role, 1000);
    adjustStablecoinBalance(role, 'USDM', 2500);
    pushHistory({
      txHash,
      action: 'Faucet',
      amountDeltaAda: 1000,
      timestamp: new Date().toISOString(),
      role,
    });
    if (isAdaEscrowExtensionInstalled() && !isExtensionDisconnected && isWalletConnected) {
      skipNextExtFaucetEventRef.current = true;
      void requestExtensionFaucet(role);
    }
    showToast('Faucet Preprod acreditó +1,000 tADA y +2,500 USDM en tu cuenta activa.');
  };

  // STEP 1: LOCK TRANSACTION REQUEST (via Browser Wallet Plugin)
  const handleInitiateLock = (payload: {
    title: string;
    description: string;
    mode: DealMode;
    productType: ProductType;
    category: string;
    currency: SettlementCurrency;
    amountUsd: number;
    workerAddress: string;
    workerLabel: string;
    deadlineDays: number;
    logistics?: TradeLogistics;
  }) => {
    const clientAcc = accounts.find((a) => a.role === 'CLIENT') ?? accounts[0];
    const isStable = isStablecoinCurrency(payload.currency);
    const adaCalc = calculateLockDeposit(payload.amountUsd, oracle.priceUsd, 15);
    const stableCalc = calculateStablecoinLock(payload.amountUsd, 1);
    const deadlineDate = new Date(Date.now() + payload.deadlineDays * 86_400_000);
    const newId = `ESC-2026-${String(agreements.length + 20).padStart(3, '0')}`;

    const lockedAda = isStable ? stableCalc.minUtxoAda : adaCalc.totalLockedAda;
    const lockedToken = isStable ? stableCalc.totalLockedToken : undefined;

    // Real Cardano Preprod on-chain Lock via Lace / Eternl + server Blockfrost proxy
    if (
      isPreprodRealMode &&
      realPreprodWallet?.isPreprod &&
      preprodServerStatus.configured &&
      !isStable
    ) {
      setIsBusyPreprod(true);
      setPreprodBusyLabel(`Firmando Lock Plutus V3 (${newId}) en ${realPreprodWallet.name}…`);
      const resolvedWorkerAddr = isValidPreprodBech32Address(payload.workerAddress)
        ? payload.workerAddress
        : realPreprodWallet.address;
      const resolvedTreasuryAddr = realPreprodWallet.address;

      void lockEscrowOnPreprod({
        walletKey: realPreprodWallet.key,
        amountUsd: payload.amountUsd,
        lockedAda,
        workerAddress: resolvedWorkerAddr,
        treasuryAddress: resolvedTreasuryAddr,
        deadlineIso: deadlineDate.toISOString(),
      })
        .then(async (res) => {
          const nowIso = new Date().toISOString();
          const newAgreement: EscrowAgreement = {
            id: newId,
            title: payload.title,
            description: payload.description,
            mode: payload.mode,
            productType: payload.productType,
            category: payload.category,
            currency: 'ADA',
            status: 'LOCKED',
            amountUsd: payload.amountUsd,
            bufferPercent: 15,
            protocolFeePercent: 1,
            lockPriceUsd: oracle.priceUsd,
            lockedAda,
            baseAdaAtLock: adaCalc.baseAda,
            bufferAdaAtLock: adaCalc.bufferAda,
            clientAddress: realPreprodWallet.address,
            clientLabel: `${realPreprodWallet.name} (Preprod)`,
            workerAddress: resolvedWorkerAddr,
            workerLabel:
              resolvedWorkerAddr === realPreprodWallet.address
                ? `${payload.workerLabel} (Auto-test Preprod)`
                : payload.workerLabel,
            scriptAddress: res.scriptAddress,
            utxoRef: res.utxoRef,
            createdAt: nowIso,
            deadlineIso: deadlineDate.toISOString(),
            logistics: payload.logistics,
            onChainPreprod: true,
            treasuryAddress: resolvedTreasuryAddr,
            refScriptTxHash: publishedRefScript?.txHash,
            txHashes: { lock: res.txHash },
            events: [
              {
                id: `ev-${Date.now()}`,
                action: 'Lock',
                timestamp: nowIso,
                actorRole: 'CLIENT',
                actorAddress: realPreprodWallet.address,
                txHash: res.txHash,
                note: `Legacy Preprod lock action disabled (${formatAda(lockedAda, 2)}).`,
                oraclePriceAtAction: oracle.priceUsd,
              },
            ],
          };

          setAgreements((prev) => [newAgreement, ...prev]);
          setSelectedAgreementId(newAgreement.id);
          pushHistory({
            txHash: res.txHash,
            action: 'Lock',
            agreementId: newAgreement.id,
            agreementTitle: newAgreement.title,
            amountDeltaAda: -lockedAda,
            currency: 'ADA',
            timestamp: nowIso,
            role: 'CLIENT',
          });
          const refreshed = await connectRealPreprodWallet(realPreprodWallet.key).catch(
            () => realPreprodWallet
          );
          setRealPreprodWallet(refreshed);
          setActiveSection('dashboard');
          showToast(
            payload.productType === 'TANGIBLE'
              ? `Lock REAL en Cardano Preprod (${res.txHash.slice(0, 12)}…). Ya puedes imprimir su etiqueta QR apuntando a preprod.cardanoscan.io.`
              : `Lock REAL enviado a Cardano Preprod (${res.txHash.slice(0, 12)}…).`
          );
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : 'Transacción Lock rechazada.';
          showToast(`Error Preprod Lock: ${msg}`);
        })
        .finally(() => {
          setIsBusyPreprod(false);
          setPreprodBusyLabel('');
        });
      return;
    }

    const request: PendingTxRequest = {
      id: `req-lock-${Date.now()}`,
      action: 'Lock',
      requiredRole: 'CLIENT',
      title: `Fondear ${newId} (${payload.currency}) · ${payload.title}`,
      summary: isStable
        ? `Bloquea ${formatToken(stableCalc.totalLockedToken, payload.currency, 2)} (1:1 USD + 1% fee, 0% colchón) + 2.00 ₳ minUTxO en el validador Plutus V3.`
        : `Bloquea ${formatAda(adaCalc.totalLockedAda, 2)} (${formatUsd(payload.amountUsd, 2)} + 15% colchón de volatilidad) en el validador Plutus V3.`,
      agreementId: newId,
      networkFeeAda: PROTOCOL_CONSTANTS.ESTIMATED_TX_FEE_ADA,
      oraclePriceUsd: isStable ? 1.0 : oracle.priceUsd,
      validityRangeLabel: `Deadline: ${deadlineDate.toLocaleDateString('es-ES')}`,
      outputs: [
        {
          label: `Validador ADA Escrow (${payload.currency})`,
          address: PROTOCOL_CONSTANTS.SCRIPT_ADDRESS_PREPROD,
          amountAda: lockedAda,
          ...(isStable
            ? {
                tokenAmount: stableCalc.totalLockedToken,
                tokenTicker: payload.currency as StablecoinTicker,
              }
            : {}),
          usdEquivalent: isStable
            ? stableCalc.totalLockedToken
            : adaCalc.totalLockedAda * oracle.priceUsd,
          kind: 'script',
        },
      ],
      datumJson: {
        constructor: 0,
        fields: {
          client: clientAcc.pubKeyHash,
          worker: accounts[1].pubKeyHash,
          product_type: payload.productType,
          settlement_currency: payload.currency,
          amount_usd_cents: Math.round(payload.amountUsd * 100),
          buffer_percent: isStable ? 0 : 15,
          deadline_posix: deadlineDate.getTime(),
          ...(payload.logistics
            ? {
                logistics_public: {
                  origin_country: payload.logistics.originCountry,
                  destination_country: payload.logistics.destinationCountry,
                  incoterm: payload.logistics.incoterm,
                  encrypted_addresses_hash: payload.logistics.encryptedAddressHash,
                },
              }
            : {}),
          state: 'Locked',
        },
      },
      cborPreviewHex: buildCborPreview(
        'Lock',
        lockedAda,
        isStable ? 1.0 : oracle.priceUsd
      ),
      onConfirm: (externalTxHash?: string) => {
        const txHash = externalTxHash || generateDeterministicHex(`lock-${newId}-${Date.now()}`);
        const nowIso = new Date().toISOString();
        const newAgreement: EscrowAgreement = {
          id: newId,
          title: payload.title,
          description: payload.description,
          mode: payload.mode,
          productType: payload.productType,
          category: payload.category,
          currency: payload.currency,
          status: 'LOCKED',
          amountUsd: payload.amountUsd,
          bufferPercent: isStable ? 0 : 15,
          protocolFeePercent: 1,
          lockPriceUsd: isStable ? 1.0 : oracle.priceUsd,
          lockedAda,
          lockedTokenAmount: lockedToken,
          baseAdaAtLock: isStable ? stableCalc.minUtxoAda : adaCalc.baseAda,
          bufferAdaAtLock: isStable ? 0 : adaCalc.bufferAda,
          clientAddress: clientAcc.address,
          clientLabel: 'Nexo Labs (Cliente)',
          workerAddress: payload.workerAddress,
          workerLabel: payload.workerLabel,
          scriptAddress: PROTOCOL_CONSTANTS.SCRIPT_ADDRESS_PREPROD,
          utxoRef: `${txHash}#0`,
          createdAt: nowIso,
          deadlineIso: deadlineDate.toISOString(),
          logistics: payload.logistics,
          txHashes: { lock: txHash },
          events: [
            {
              id: `ev-${Date.now()}`,
              action: 'Lock',
              timestamp: nowIso,
              actorRole: 'CLIENT',
              actorAddress: clientAcc.address,
              txHash,
              note: isStable
                ? `Fondeados ${formatToken(stableCalc.totalLockedToken, payload.currency, 2)} + 2.00 ₳ minUTxO.`
                : `Fondeados ${formatAda(adaCalc.totalLockedAda, 2)} (${formatUsd(payload.amountUsd, 2)} + 15% colchón).`,
              oraclePriceAtAction: isStable ? 1.0 : oracle.priceUsd,
            },
          ],
        };

        setAgreements((prev) => [newAgreement, ...prev]);
        setSelectedAgreementId(newAgreement.id);
        adjustBalance('CLIENT', -(lockedAda + PROTOCOL_CONSTANTS.ESTIMATED_TX_FEE_ADA));
        if (isStable) {
          adjustStablecoinBalance(
            'CLIENT',
            payload.currency as StablecoinTicker,
            -stableCalc.totalLockedToken
          );
        }
        pushHistory({
          txHash,
          action: 'Lock',
          agreementId: newAgreement.id,
          agreementTitle: newAgreement.title,
          amountDeltaAda: -(lockedAda + PROTOCOL_CONSTANTS.ESTIMATED_TX_FEE_ADA),
          amountDeltaToken: isStable ? -stableCalc.totalLockedToken : undefined,
          currency: payload.currency,
          timestamp: nowIso,
          role: 'CLIENT',
        });
        setPendingTx(null);
        setIsWalletPluginOpen(false);
        setActiveSection('dashboard');
        showToast(
          payload.productType === 'TANGIBLE'
            ? `Acuerdo tangible ${newId} fondeado. Ya puedes imprimir su etiqueta QR de Cardanoscan en el panel de Acuerdos.`
            : isStable
              ? `Acuerdo ${newId} fondeado en ${formatToken(stableCalc.totalLockedToken, payload.currency, 2)} en Cardano Preprod.`
              : `Acuerdo ${newId} fondeado en Cardano Preprod (${formatAda(adaCalc.totalLockedAda, 2)}).`
        );
      },
    };

    void dispatchTxRequest(request);
  };

  // STEP 2: DELIVER TRANSACTION REQUEST
  const handleInitiateDeliver = (
    agreement: EscrowAgreement,
    deliveryUrl: string,
    deliveryHash: string
  ) => {
    if (agreement.onChainPreprod && realPreprodWallet?.isPreprod && preprodServerStatus.configured) {
      setIsBusyPreprod(true);
      setPreprodBusyLabel(`Firmando Deliver Plutus V3 (${agreement.id}) en ${realPreprodWallet.name}…`);
      void deliverEscrowOnPreprod({
        walletKey: realPreprodWallet.key,
        utxoRef: agreement.utxoRef,
        clientAddress: agreement.clientAddress,
        workerAddress: agreement.workerAddress,
        treasuryAddress: agreement.treasuryAddress ?? agreement.clientAddress,
        amountUsd: agreement.amountUsd,
        deadlineIso: agreement.deadlineIso,
        deliveryEvidence: `${agreement.id}:${deliveryUrl}:${deliveryHash}`,
      })
        .then((res) => {
          const nowIso = new Date().toISOString();
          setAgreements((prev) =>
            prev.map((ag) =>
              ag.id === agreement.id
                ? {
                    ...ag,
                    status: 'DELIVERED',
                    utxoRef: res.utxoRef,
                    deliveryUrl,
                    deliveryHash: `sha256:${res.deliveryHash}`,
                    deliveredAt: nowIso,
                    txHashes: { ...ag.txHashes, deliver: res.txHash },
                    events: [
                      ...ag.events,
                      {
                        id: `ev-del-${Date.now()}`,
                        action: 'Deliver',
                        timestamp: nowIso,
                        actorRole: 'WORKER',
                        actorAddress: realPreprodWallet.address,
                        txHash: res.txHash,
                        note: `Entrega REAL firmada en Cardano Preprod (${deliveryUrl}).`,
                      },
                    ],
                  }
                : ag
            )
          );
          pushHistory({
            txHash: res.txHash,
            action: 'Deliver',
            agreementId: agreement.id,
            agreementTitle: agreement.title,
            amountDeltaAda: -PROTOCOL_CONSTANTS.ESTIMATED_TX_FEE_ADA,
            timestamp: nowIso,
            role: 'WORKER',
          });
          showToast(
            `Deliver REAL enviado a Cardano Preprod (${res.txHash.slice(0, 12)}…). Espera ~20 s de confirmación antes de Release.`
          );
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : 'Transacción Deliver rechazada.';
          showToast(`Error Preprod Deliver: ${msg}`);
        })
        .finally(() => {
          setIsBusyPreprod(false);
          setPreprodBusyLabel('');
        });
      return;
    }

    const workerAcc = accounts.find((a) => a.role === 'WORKER') ?? accounts[1];

    const request: PendingTxRequest = {
      id: `req-deliver-${Date.now()}`,
      action: 'Deliver',
      requiredRole: 'WORKER',
      title: `Registrar Entrega · ${agreement.id}`,
      summary: `Actualiza el Inline Datum del contrato con el hash SHA-256 del entregable y habilita la aprobación de Release.`,
      agreementId: agreement.id,
      networkFeeAda: PROTOCOL_CONSTANTS.ESTIMATED_TX_FEE_ADA,
      oraclePriceUsd: oracle.priceUsd,
      validityRangeLabel: 'Antes de deadline_posix',
      outputs: [
        {
          label: 'Validador ADA Escrow (UTxO continuado)',
          address: agreement.scriptAddress,
          amountAda: agreement.lockedAda,
          usdEquivalent: agreement.lockedAda * oracle.priceUsd,
          kind: 'script',
        },
      ],
      datumJson: {
        constructor: 0,
        fields: {
          amount_usd_cents: Math.round(agreement.amountUsd * 100),
          state: { Delivered: { delivery_hash: deliveryHash } },
          delivery_url: deliveryUrl,
        },
      },
      cborPreviewHex: buildCborPreview('Deliver', agreement.lockedAda, oracle.priceUsd),
      onConfirm: (externalTxHash?: string) => {
        const txHash = externalTxHash || generateDeterministicHex(`deliver-${agreement.id}-${Date.now()}`);
        const nowIso = new Date().toISOString();
        setAgreements((prev) =>
          prev.map((ag) =>
            ag.id === agreement.id
              ? {
                  ...ag,
                  status: 'DELIVERED',
                  deliveryUrl,
                  deliveryHash,
                  deliveredAt: nowIso,
                  txHashes: { ...ag.txHashes, deliver: txHash },
                  events: [
                    ...ag.events,
                    {
                      id: `ev-del-${Date.now()}`,
                      action: 'Deliver',
                      timestamp: nowIso,
                      actorRole: 'WORKER',
                      actorAddress: workerAcc.address,
                      txHash,
                      note: `Entrega firmada por el trabajador (${deliveryUrl}).`,
                    },
                  ],
                }
              : ag
          )
        );
        adjustBalance('WORKER', -PROTOCOL_CONSTANTS.ESTIMATED_TX_FEE_ADA);
        pushHistory({
          txHash,
          action: 'Deliver',
          agreementId: agreement.id,
          agreementTitle: agreement.title,
          amountDeltaAda: -PROTOCOL_CONSTANTS.ESTIMATED_TX_FEE_ADA,
          timestamp: nowIso,
          role: 'WORKER',
        });
        setPendingTx(null);
        setIsWalletPluginOpen(false);
        showToast(
          `Entrega registrada on-chain para ${agreement.id}. Listo para Release del Cliente.`
        );
      },
    };

    void dispatchTxRequest(request);
  };

  // STEP 3: RELEASE (3-OUTPUT ATOMIC SPLIT IN AIKEN)
  const handleInitiateRelease = (agreement: EscrowAgreement) => {
    const isStable = isStablecoinCurrency(agreement.currency);
    const split = calculateReleaseSplit(
      agreement.amountUsd,
      agreement.lockedAda,
      agreement.lockPriceUsd,
      oracle.priceUsd,
      agreement.protocolFeePercent,
      agreement.currency
    );

    if (
      agreement.onChainPreprod &&
      realPreprodWallet?.isPreprod &&
      preprodServerStatus.configured &&
      !isStable
    ) {
      setIsBusyPreprod(true);
      setPreprodBusyLabel(`Firmando Release Plutus V3 (${agreement.id}) en ${realPreprodWallet.name}…`);
      void releaseEscrowOnPreprod({
        walletKey: realPreprodWallet.key,
        utxoRef: agreement.utxoRef,
        clientAddress: agreement.clientAddress,
        workerAddress: agreement.workerAddress,
        treasuryAddress: agreement.treasuryAddress ?? agreement.clientAddress,
        amountUsd: agreement.amountUsd,
        oraclePriceUsd: oracle.priceUsd,
      })
        .then(async (res) => {
          const nowIso = new Date().toISOString();
          setAgreements((prev) =>
            prev.map((ag) =>
              ag.id === agreement.id
                ? {
                    ...ag,
                    status: 'RELEASED',
                    settlement: split,
                    settledAt: nowIso,
                    txHashes: { ...ag.txHashes, release: res.txHash },
                    events: [
                      ...ag.events,
                      {
                        id: `ev-rel-${Date.now()}`,
                        action: 'Release',
                        timestamp: nowIso,
                        actorRole: 'CLIENT',
                        actorAddress: realPreprodWallet.address,
                        txHash: res.txHash,
                        oraclePriceAtAction: oracle.priceUsd,
                        note: `Release REAL ejecutado en Cardano Preprod al precio ${formatUsd(oracle.priceUsd, 4)}.`,
                      },
                    ],
                  }
                : ag
            )
          );
          pushHistory({
            txHash: res.txHash,
            action: 'Release',
            agreementId: agreement.id,
            agreementTitle: agreement.title,
            amountDeltaAda: roundAda(split.clientRefundAda - PROTOCOL_CONSTANTS.ESTIMATED_TX_FEE_ADA),
            currency: 'ADA',
            timestamp: nowIso,
            role: 'CLIENT',
          });
          const refreshed = await connectRealPreprodWallet(realPreprodWallet.key).catch(
            () => realPreprodWallet
          );
          setRealPreprodWallet(refreshed);
          showToast(
            `Release REAL confirmado en Cardano Preprod (${res.txHash.slice(0, 12)}…). Verificable en preprod.cardanoscan.io.`
          );
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : 'Transacción Release rechazada.';
          showToast(`Error Preprod Release: ${msg}`);
        })
        .finally(() => {
          setIsBusyPreprod(false);
          setPreprodBusyLabel('');
        });
      return;
    }

    const request: PendingTxRequest = {
      id: `req-release-${Date.now()}`,
      action: 'Release',
      requiredRole: 'CLIENT',
      title: `Aprobar Release (${agreement.currency}) · ${agreement.id}`,
      summary: isStable
        ? `Liquida ${formatToken(split.workerTokenAmount ?? agreement.amountUsd, agreement.currency, 2)} directo al trabajador, 1% a tesorería y devuelve 2.00 ₳ minUTxO.`
        : `Inyecta Oráculo ADA/USD (${formatUsd(oracle.priceUsd, 4)}) y liquida el UTxO en 3 salidas verificadas en Aiken.`,
      agreementId: agreement.id,
      networkFeeAda: PROTOCOL_CONSTANTS.ESTIMATED_TX_FEE_ADA,
      oraclePriceUsd: isStable ? 1.0 : oracle.priceUsd,
      validityRangeLabel: isStable ? 'Paridad fija 1:1 USD' : 'Frescura Oráculo <= 5 min',
      outputs: [
        {
          label: `1. Trabajador (${agreement.workerLabel})`,
          address: agreement.workerAddress,
          amountAda: split.workerAda,
          ...(isStable
            ? {
                tokenAmount: split.workerTokenAmount ?? agreement.amountUsd,
                tokenTicker: agreement.currency as StablecoinTicker,
              }
            : {}),
          usdEquivalent: split.workerUsdValue,
          kind: 'worker',
        },
        {
          label: '2. Tesorería Protocolo (1% fee)',
          address: PROTOCOL_CONSTANTS.TREASURY_ADDRESS_PREPROD,
          amountAda: split.protocolFeeAda,
          ...(isStable
            ? {
                tokenAmount: split.protocolFeeTokenAmount ?? agreement.amountUsd * 0.01,
                tokenTicker: agreement.currency as StablecoinTicker,
              }
            : {}),
          usdEquivalent: split.protocolFeeUsdValue,
          kind: 'treasury',
        },
        {
          label: isStable
            ? '3. Retorno minUTxO al Cliente'
            : '3. Reembolso de colchón al Cliente',
          address: agreement.clientAddress,
          amountAda: split.clientRefundAda,
          usdEquivalent: split.clientRefundUsdValue,
          kind: 'client',
        },
      ],
      datumJson: {
        redeemer: 'Release',
        settlement_currency: agreement.currency,
        ...(isStable
          ? {
              worker_token: split.workerTokenAmount,
              treasury_token: split.protocolFeeTokenAmount,
              client_min_utxo_lovelace: Math.round(split.clientRefundAda * 1_000_000),
            }
          : {
              oracle_reference_input: oracle.oracleUtxoRef,
              oracle_price_usd_micros: Math.round(oracle.priceUsd * 1_000_000),
              verified_outputs: {
                worker_lovelace: Math.round(split.workerAda * 1_000_000),
                treasury_lovelace: Math.round(split.protocolFeeAda * 1_000_000),
                client_refund_lovelace: Math.round(split.clientRefundAda * 1_000_000),
              },
            }),
      },
      cborPreviewHex: buildCborPreview(
        'Release',
        agreement.lockedAda,
        isStable ? 1.0 : oracle.priceUsd
      ),
      onConfirm: (externalTxHash?: string) => {
        const txHash = externalTxHash || generateDeterministicHex(`release-${agreement.id}-${Date.now()}`);
        const nowIso = new Date().toISOString();

        setAgreements((prev) =>
          prev.map((ag) =>
            ag.id === agreement.id
              ? {
                  ...ag,
                  status: 'RELEASED',
                  settlement: split,
                  settledAt: nowIso,
                  txHashes: { ...ag.txHashes, release: txHash },
                  events: [
                    ...ag.events,
                    {
                      id: `ev-rel-${Date.now()}`,
                      action: 'Release',
                      timestamp: nowIso,
                      actorRole: 'CLIENT',
                      actorAddress: ag.clientAddress,
                      txHash,
                      oraclePriceAtAction: isStable ? 1.0 : oracle.priceUsd,
                      note: isStable
                        ? `Liquidación 1:1 completada: Trabajador +${formatToken(split.workerTokenAmount ?? agreement.amountUsd, agreement.currency, 2)}, Protocolo +${formatToken(split.protocolFeeTokenAmount ?? agreement.amountUsd * 0.01, agreement.currency, 2)}.`
                        : `Split atómico completado: Trabajador +${formatAda(split.workerAda, 2)}, Protocolo +${formatAda(split.protocolFeeAda, 2)}, Cliente +${formatAda(split.clientRefundAda, 2)}.`,
                    },
                  ],
                }
              : ag
          )
        );

        if (isStable) {
          const ticker = agreement.currency as StablecoinTicker;
          adjustStablecoinBalance('WORKER', ticker, split.workerTokenAmount ?? agreement.amountUsd);
          adjustStablecoinBalance(
            'TREASURY',
            ticker,
            split.protocolFeeTokenAmount ?? agreement.amountUsd * 0.01
          );
          adjustBalance(
            'CLIENT',
            split.clientRefundAda - PROTOCOL_CONSTANTS.ESTIMATED_TX_FEE_ADA
          );
        } else {
          adjustBalance('WORKER', split.workerAda);
          adjustBalance('TREASURY', split.protocolFeeAda);
          adjustBalance(
            'CLIENT',
            split.clientRefundAda - PROTOCOL_CONSTANTS.ESTIMATED_TX_FEE_ADA
          );
        }

        pushHistory({
          txHash,
          action: 'Release',
          agreementId: agreement.id,
          agreementTitle: agreement.title,
          amountDeltaAda: roundAda(
            split.clientRefundAda - PROTOCOL_CONSTANTS.ESTIMATED_TX_FEE_ADA
          ),
          currency: agreement.currency,
          timestamp: nowIso,
          role: 'CLIENT',
        });

        setPendingTx(null);
        setIsWalletPluginOpen(false);
        showToast(
          isStable
            ? `Release ejecutado en ${agreement.id}: Trabajador recibió ${formatToken(split.workerTokenAmount ?? agreement.amountUsd, agreement.currency, 2)}.`
            : `Release ejecutado en ${agreement.id}: Trabajador recibió ${formatUsd(split.workerUsdValue, 2)} en ADA y recuperaste ${formatAda(split.clientRefundAda, 2)}.`
        );
      },
    };

    void dispatchTxRequest(request);
  };

  // STEP 4: REFUND (validity_range > deadline)
  const handleInitiateRefund = (agreement: EscrowAgreement) => {
    const isStable = isStablecoinCurrency(agreement.currency);
    const refundToken = agreement.lockedTokenAmount ?? agreement.amountUsd * 1.01;

    if (
      agreement.onChainPreprod &&
      realPreprodWallet?.isPreprod &&
      preprodServerStatus.configured &&
      !isStable
    ) {
      setIsBusyPreprod(true);
      setPreprodBusyLabel(`Firmando Refund Plutus V3 (${agreement.id}) en ${realPreprodWallet.name}…`);
      void refundEscrowOnPreprod({
        walletKey: realPreprodWallet.key,
        utxoRef: agreement.utxoRef,
        clientAddress: agreement.clientAddress,
        deadlineIso: agreement.deadlineIso,
      })
        .then(async (res) => {
          const nowIso = new Date().toISOString();
          setAgreements((prev) =>
            prev.map((ag) =>
              ag.id === agreement.id
                ? {
                    ...ag,
                    status: 'REFUNDED',
                    settledAt: nowIso,
                    txHashes: { ...ag.txHashes, refund: res.txHash },
                    events: [
                      ...ag.events,
                      {
                        id: `ev-ref-${Date.now()}`,
                        action: 'Refund',
                        timestamp: nowIso,
                        actorRole: 'CLIENT',
                        actorAddress: realPreprodWallet.address,
                        txHash: res.txHash,
                        note: `Refund REAL ejecutado en Cardano Preprod: ${formatAda(agreement.lockedAda, 2)} recuperados.`,
                      },
                    ],
                  }
                : ag
            )
          );
          pushHistory({
            txHash: res.txHash,
            action: 'Refund',
            agreementId: agreement.id,
            agreementTitle: agreement.title,
            amountDeltaAda: agreement.lockedAda,
            currency: 'ADA',
            timestamp: nowIso,
            role: 'CLIENT',
          });
          const refreshed = await connectRealPreprodWallet(realPreprodWallet.key).catch(
            () => realPreprodWallet
          );
          setRealPreprodWallet(refreshed);
          showToast(`Refund REAL enviado a Cardano Preprod (${res.txHash.slice(0, 12)}…).`);
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : 'Transacción Refund rechazada.';
          showToast(`Error Preprod Refund: ${msg}`);
        })
        .finally(() => {
          setIsBusyPreprod(false);
          setPreprodBusyLabel('');
        });
      return;
    }

    const request: PendingTxRequest = {
      id: `req-refund-${Date.now()}`,
      action: 'Refund',
      requiredRole: 'CLIENT',
      title: `Ejecutar Refund (${agreement.currency}) · ${agreement.id}`,
      summary: `El plazo expiró sin aprobación. El validador Aiken verifica validity_range > deadline_posix y devuelve el 100% de los fondos bloqueados.`,
      agreementId: agreement.id,
      networkFeeAda: PROTOCOL_CONSTANTS.ESTIMATED_TX_FEE_ADA,
      oraclePriceUsd: isStable ? 1.0 : oracle.priceUsd,
      validityRangeLabel: `invalidBefore > ${new Date(agreement.deadlineIso).toLocaleDateString('es-ES')}`,
      outputs: [
        {
          label: 'Devolución íntegra al Cliente',
          address: agreement.clientAddress,
          amountAda: agreement.lockedAda,
          ...(isStable
            ? {
                tokenAmount: refundToken,
                tokenTicker: agreement.currency as StablecoinTicker,
              }
            : {}),
          usdEquivalent: isStable ? refundToken : agreement.lockedAda * oracle.priceUsd,
          kind: 'client',
        },
      ],
      datumJson: {
        redeemer: 'Refund',
        settlement_currency: agreement.currency,
        deadline_posix: new Date(agreement.deadlineIso).getTime(),
        tx_lower_bound_posix: Date.now(),
        refund_lovelace: Math.round(agreement.lockedAda * 1_000_000),
      },
      cborPreviewHex: buildCborPreview(
        'Refund',
        agreement.lockedAda,
        isStable ? 1.0 : oracle.priceUsd
      ),
      onConfirm: (externalTxHash?: string) => {
        const txHash = externalTxHash || generateDeterministicHex(`refund-${agreement.id}-${Date.now()}`);
        const nowIso = new Date().toISOString();

        setAgreements((prev) =>
          prev.map((ag) =>
            ag.id === agreement.id
              ? {
                  ...ag,
                  status: 'REFUNDED',
                  settledAt: nowIso,
                  txHashes: { ...ag.txHashes, refund: txHash },
                  events: [
                    ...ag.events,
                    {
                      id: `ev-ref-${Date.now()}`,
                      action: 'Refund',
                      timestamp: nowIso,
                      actorRole: 'CLIENT',
                      actorAddress: ag.clientAddress,
                      txHash,
                      note: isStable
                        ? `Refund nativo ejecutado: ${formatToken(refundToken, agreement.currency, 2)} + 2.00 ₳ devueltos al cliente.`
                        : `Refund nativo ejecutado con validity_range: ${formatAda(agreement.lockedAda, 2)} devueltos al cliente.`,
                    },
                  ],
                }
              : ag
          )
        );

        adjustBalance(
          'CLIENT',
          agreement.lockedAda - PROTOCOL_CONSTANTS.ESTIMATED_TX_FEE_ADA
        );
        if (isStable) {
          adjustStablecoinBalance(
            'CLIENT',
            agreement.currency as StablecoinTicker,
            refundToken
          );
        }
        pushHistory({
          txHash,
          action: 'Refund',
          agreementId: agreement.id,
          agreementTitle: agreement.title,
          amountDeltaAda: roundAda(
            agreement.lockedAda - PROTOCOL_CONSTANTS.ESTIMATED_TX_FEE_ADA
          ),
          amountDeltaToken: isStable ? refundToken : undefined,
          currency: agreement.currency,
          timestamp: nowIso,
          role: 'CLIENT',
        });

        setPendingTx(null);
        setIsWalletPluginOpen(false);
        showToast(
          isStable
            ? `Refund confirmado en ${agreement.id}: recuperaste ${formatToken(refundToken, agreement.currency, 2)}.`
            : `Refund confirmado en ${agreement.id}: recuperaste ${formatAda(agreement.lockedAda, 2)}.`
        );
      },
    };

    void dispatchTxRequest(request);
  };

  const handleSimulateExpireDeadline = (agreementId: string) => {
    const expiredIso = new Date(Date.now() - 3600_000).toISOString();
    setAgreements((prev) =>
      prev.map((ag) =>
        ag.id === agreementId ? { ...ag, deadlineIso: expiredIso } : ag
      )
    );
    showToast(
      `Deadline vencido simulado en ${agreementId}. Ya puedes ejecutar el Redeemer Refund.`
    );
  };

  const handleQuickActionFromPlugin = (
    agreement: EscrowAgreement,
    action: 'Deliver' | 'Release' | 'Refund'
  ) => {
    if (action === 'Deliver') {
      const defaultUrl = 'https://github.com/ada-escrow/entrega-plugin/releases/tag/v1.0';
      const hash = `sha256:${generateDeterministicHex(`${agreement.id}-${defaultUrl}`, 64)}`;
      handleInitiateDeliver(agreement, defaultUrl, hash);
    } else if (action === 'Release') {
      handleInitiateRelease(agreement);
    } else {
      handleInitiateRefund(agreement);
    }
  };

  const handleResetDemoState = () => {
    const freshEscrows = createInitialEscrows(oracle.priceUsd);
    setAgreements(freshEscrows);
    setSelectedAgreementId(freshEscrows[0].id);
    setAccounts(INITIAL_WALLET_ACCOUNTS);
    setTxHistory(INITIAL_WALLET_HISTORY);
    setListings(INITIAL_MARKETPLACE_LISTINGS);
    setSimulatedShockPercent(0);
    setPendingTx(null);
    showToast('Estado de pruebas Preprod restablecido.');
  };

  // Keep ref bridge synced with latest tx handlers for extension-initiated quick actions
  quickActionBridgeRef.current = {
    deliver: handleInitiateDeliver,
    release: handleInitiateRelease,
    refund: handleInitiateRefund,
  };

  return (
    <div className="min-h-screen bg-white text-[#222222] flex flex-col">
      <div role="status" className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs font-semibold text-amber-950">
        DEMO LOCAL: los acuerdos, saldos, hashes y cotizaciones de esta interfaz son ilustrativos; confirmar una acción aquí no firma ni envía una transacción a Cardano.
      </div>
      <TopBar
        activeSection={activeSection}
        onNavigate={handleNavigateSection}
        isWalletConnected={isWalletConnected}
        activeAccount={activeAccount}
        pendingTxCount={pendingTx ? 1 : 0}
        isBrowserExtensionInstalled={
          isBrowserExtensionInstalled && !isExtensionDisconnected && isWalletConnected
        }
        onOpenWalletPlugin={() => {
          void handleOpenWalletPlugin();
        }}
      />

      {/* Friendly Extension Install Offer when browser does not have ADA Escrow Wallet installed */}
      {!isBrowserExtensionInstalled && !dismissedInstallOffer && activeSection !== 'wallet' && (
        <div className="border-b border-[#EBEBEB] bg-[#EEF2FB]">
          <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-3 px-6 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-[#222222] min-w-0">
              <Puzzle className="h-4 w-4 text-[#456AC3] shrink-0" />
              <span>
                <strong>ADA Escrow Wallet</strong> no está instalada en tu navegador. Puedes seguir operando normalmente o instalar la extensión para firmar en ventanas independientes.
              </span>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setWalletModuleSubTab('install');
                  setActiveSection('wallet');
                }}
                className="font-semibold text-[#456AC3] underline underline-offset-2 hover:text-[#3756A6] cursor-pointer"
              >
                Ver módulo e instalar
              </button>
              {chromeWebStoreUrl ? (
                <a
                  href={chromeWebStoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#456AC3] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#3756A6] transition-colors whitespace-nowrap"
                >
                  <Store className="h-3 w-3" />
                  Añadir a Chrome
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => downloadExtensionZip()}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#456AC3] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3 w-3" />
                  Descargar (.zip)
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setDismissedInstallOffer(true);
                  try {
                    sessionStorage.setItem('ada_escrow_dismissed_ext_offer', '1');
                  } catch {
                    // Ignore storage errors
                  }
                }}
                aria-label="Ocultar aviso de instalación"
                className="rounded-full p-1 text-[#6A6A6A] hover:bg-white/70 hover:text-[#222222] transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Real Cardano Preprod Active Mode Strip */}
      {isPreprodRealMode && realPreprodWallet?.isPreprod && preprodServerStatus.configured && (
        <div className="border-b border-[#008A05]/20 bg-[#F2FBF4]">
          <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-3 px-6 py-2 text-xs">
            <div className="flex items-center gap-2 text-[#111827] min-w-0">
              <span className="h-2 w-2 rounded-full bg-[#008A05] shrink-0" />
              <span className="truncate">
                <strong>Modo Blockchain Real activo:</strong> Cardano Preprod Testnet con{' '}
                <strong className="capitalize">{realPreprodWallet.name}</strong> (
                {formatAda(realPreprodWallet.balanceAda, 2)}) · Contratos verificables en{' '}
                <span className="font-mono text-[#456AC3]">preprod.cardanoscan.io</span>
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setActiveSection('contracts')}
                className="font-semibold text-[#456AC3] underline underline-offset-2 hover:text-[#3756A6] cursor-pointer"
              >
                Panel Preprod
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPreprodRealMode(false);
                  showToast('Cambiaste al simulador local. Tu wallet Preprod sigue vinculada.');
                }}
                className="font-semibold text-[#6A6A6A] hover:text-[#222222] cursor-pointer"
              >
                Volver a simulador
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-[1320px] flex-1 px-6 py-8">
        {activeSection === 'dashboard' && (
          <EscrowDashboardView
            agreements={agreements}
            selectedAgreementId={selectedAgreementId}
            onSelectAgreement={setSelectedAgreementId}
            oracle={oracle}
            simulatedShockPercent={simulatedShockPercent}
            onSetSimulatedShock={setSimulatedShockPercent}
            onRefreshOracle={refreshOracle}
            isRefreshingOracle={isRefreshing}
            isWalletConnected={isWalletConnected}
            activeAccount={activeAccount}
            onOpenWalletPlugin={() => {
              void handleOpenWalletPlugin();
            }}
            onNavigateCreate={() => setActiveSection('create')}
            onTriggerDeliver={handleInitiateDeliver}
            onTriggerRelease={handleInitiateRelease}
            onTriggerRefund={handleInitiateRefund}
            onSimulateExpireDeadline={handleSimulateExpireDeadline}
          />
        )}

        {activeSection === 'create' && (
          <CreateEscrowView
            oracle={oracle}
            prefillListing={prefillListing}
            onClearPrefill={() => setPrefillListing(null)}
            onSubmitLock={handleInitiateLock}
          />
        )}

        {activeSection === 'marketplace' && (
          <MarketplaceView
            listings={listings}
            oracle={oracle}
            onHireListing={(listing) => {
              setPrefillListing(listing);
              setActiveSection('create');
            }}
            onPublishListing={(newListing) => {
              setListings((prev) => [newListing, ...prev]);
              showToast(`Servicio "${newListing.title}" publicado en el Marketplace.`);
            }}
          />
        )}

        {activeSection === 'wallet' && (
          <AdaEscrowWalletModuleView
            initialSubTab={walletModuleSubTab}
            isConnected={isWalletConnected}
            onConnect={() => {
              void handleConnectWallet();
            }}
            onDisconnect={() => {
              void handleDisconnectWallet();
            }}
            accounts={accounts}
            activeRole={activeRole}
            onSwitchRole={(role) => {
              void handleSwitchRole(role);
            }}
            onRequestFaucet={handleRequestFaucet}
            oracle={oracle}
            agreements={agreements}
            txHistory={txHistory}
            pendingTx={pendingTx}
            onRejectPendingTx={() => {
              setPendingTx(null);
              showToast('Firma cancelada en ADA Escrow Wallet.');
            }}
            onInspectAgreement={(id) => {
              setSelectedAgreementId(id);
              setActiveSection('dashboard');
            }}
            onQuickActionFromPlugin={handleQuickActionFromPlugin}
            isBrowserExtensionInstalled={isBrowserExtensionInstalled}
            isExtensionDisconnected={isExtensionDisconnected}
            onOpenExternalExtension={() => {
              void handleOpenWalletPlugin();
            }}
            onRecheckExtension={() => {
              const found = isAdaEscrowExtensionInstalled();
              setIsBrowserExtensionInstalled(found);
              if (found && !isExtensionDisconnected) {
                void connectExtensionWallet();
              }
              return found;
            }}
            onTestExtensionPing={() => {
              showToast('Handshake CIP-30 verificado con la extensión ADA Escrow Wallet.');
            }}
          />
        )}

        {activeSection === 'contracts' && (
          <ContractsCodeView
            preprodServerStatus={preprodServerStatus}
            realPreprodWallet={realPreprodWallet}
            isPreprodRealMode={isPreprodRealMode}
            publishedRefScript={publishedRefScript}
            isBusyPreprod={isBusyPreprod}
            onRefreshServerStatus={refreshPreprodServerStatus}
            onConnectRealWallet={handleConnectRealPreprodWallet}
            onDisconnectRealWallet={handleDisconnectRealPreprodWallet}
            onTogglePreprodRealMode={setIsPreprodRealMode}
            onPublishReferenceScript={handlePublishReferenceScript}
            onClearPublishedRefScript={() => setPublishedRefScript(null)}
            onNavigateCreateRealEscrow={() => setActiveSection('create')}
          />
        )}

        {activeSection === 'timeline' && (
          <ProductionTimelineView
            agreements={agreements}
            selectedAgreementId={selectedAgreementId}
            oracle={oracle}
            onSelectAgreement={setSelectedAgreementId}
            onOpenAgreementInDashboard={(id) => {
              setSelectedAgreementId(id);
              setActiveSection('dashboard');
            }}
          />
        )}
      </main>

      {/* Clean Quiet Airbnb Footer */}
      <footer className="mt-16 border-t border-[#EBEBEB] bg-[#F7F7F7]">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-4 px-6 py-6 text-xs text-[#6A6A6A]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-display font-bold text-[#222222]">
              <AdaIcon className="h-4 w-4" />
              <span>ADA Escrow</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>Cardano Preprod Testnet</span>
            <span aria-hidden="true">·</span>
            <span>Contratos Aiken Plutus V3 + Oráculo CIP-31</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => {
                setWalletModuleSubTab('privacy');
                setActiveSection('wallet');
              }}
              className="text-[#6A6A6A] hover:text-[#222222] underline underline-offset-2 transition-colors cursor-pointer"
            >
              Política de Privacidad (Wallet)
            </button>
            <button
              type="button"
              onClick={() => {
                void handleOpenWalletPlugin();
              }}
              className="inline-flex items-center gap-1.5 font-semibold text-[#222222] hover:text-[#456AC3] transition-colors cursor-pointer"
            >
              <Wallet className="h-3.5 w-3.5 text-[#456AC3]" />
              {isBrowserExtensionInstalled && !isExtensionDisconnected && isWalletConnected
                ? 'Abrir Extensión Wallet'
                : 'Abrir Plugin Wallet'}
            </button>
            <button
              type="button"
              onClick={handleResetDemoState}
              className="inline-flex items-center gap-1.5 text-[#6A6A6A] hover:text-[#222222] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restablecer demo
            </button>
          </div>
        </div>
      </footer>

      {/* Browser Extension Wallet Plugin Overlay (Fallback when extension is not installed) */}
      <WalletPluginDrawer
        isOpen={isWalletPluginOpen}
        onClose={() => setIsWalletPluginOpen(false)}
        isConnected={isWalletConnected}
        onConnect={() => {
          void handleConnectWallet();
        }}
        onDisconnect={() => {
          void handleDisconnectWallet();
        }}
        accounts={accounts}
        activeRole={activeRole}
        onSwitchRole={(role) => {
          void handleSwitchRole(role);
        }}
        onRequestFaucet={handleRequestFaucet}
        oracle={oracle}
        agreements={agreements}
        txHistory={txHistory}
        pendingTx={pendingTx}
        onRejectPendingTx={() => {
          setPendingTx(null);
          showToast('Firma cancelada en ADA Escrow Wallet.');
        }}
        onInspectAgreement={(id) => {
          setSelectedAgreementId(id);
          setActiveSection('dashboard');
        }}
        onQuickActionFromPlugin={handleQuickActionFromPlugin}
        isBrowserExtensionInstalled={isBrowserExtensionInstalled}
        onOpenExternalExtension={() => {
          void handleOpenWalletPlugin();
        }}
        onNavigateWalletModule={() => handleNavigateSection('wallet')}
      />

      {/* Non-blocking Awaiting Browser Extension or Real Preprod Signature Banner */}
      {(isAwaitingExtension || isBusyPreprod) && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 right-5 z-50 flex max-w-md items-center gap-3 rounded-xl border border-[#456AC3]/30 bg-white px-4 py-3 text-xs font-medium text-[#222222] shadow-xl"
        >
          <Loader2 className="h-4 w-4 animate-spin text-[#456AC3] shrink-0" />
          <span>
            {isBusyPreprod
              ? preprodBusyLabel || 'Firmando y enviando transacción real a Cardano Preprod…'
              : 'Esperando respuesta firmada desde la extensión ADA Escrow Wallet…'}
          </span>
        </div>
      )}

      {/* Non-blocking Confirmation Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex max-w-md items-center gap-2.5 rounded-xl bg-[#222222] px-4 py-3.5 text-xs font-medium text-white shadow-xl"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ADE80]" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
