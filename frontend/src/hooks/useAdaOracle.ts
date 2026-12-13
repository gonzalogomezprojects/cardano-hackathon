import { useCallback, useEffect, useRef, useState } from 'react';
import type { OracleSnapshot } from '../types/escrow';
import { PROTOCOL_CONSTANTS } from '../data/escrowMath';

const DEFAULT_ADA_PRICE = 0.124;
const MAX_HISTORY_POINTS = 28;



export function useAdaOracle() {
  const [marketPriceUsd, setMarketPriceUsd] = useState<number>(DEFAULT_ADA_PRICE);
  const [change24h, setChange24h] = useState<number>(0);
  const [source, setSource] = useState<string>('Conectando feed en vivo…');
  const [isLiveApi, setIsLiveApi] = useState<boolean>(false);
  const [isRealtimeStream, setIsRealtimeStream] = useState<boolean>(false);
  const [updatedAt, setUpdatedAt] = useState<string>(new Date().toISOString());
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [tickCount, setTickCount] = useState<number>(0);
  const [recentHistory, setRecentHistory] = useState<number[]>([]);
  const [liveOracleUtxoRef, setLiveOracleUtxoRef] = useState<string>(
    PROTOCOL_CONSTANTS.ORACLE_UTXO_REF
  );



  // Manual shock offset (-20% to +35%) so users can test volatility live
  const [simulatedShockPercent, setSimulatedShockPercent] = useState<number>(0);

  const prevEffectiveRef = useRef<number>(DEFAULT_ADA_PRICE);
  const [lastDirection, setLastDirection] = useState<'up' | 'down' | 'flat'>('flat');
  const wsActiveRef = useRef<boolean>(false);
  // True while the on-chain oracle value is fresh: it is the number the validator reads,
  // so market feeds must not overwrite it.
  const onChainFreshRef = useRef<boolean>(false);

  const applyIncomingPrice = useCallback(
    (
      nextPrice: number,
      nextChange24h: number | null,
      feedSource: string,
      viaStream: boolean,
      onChain?: { updatedAtIso: string }
    ) => {
      if (!onChain && onChainFreshRef.current) return;
      const rounded = Number(nextPrice.toFixed(4));
      if (!Number.isFinite(rounded) || rounded <= 0) return;

      setMarketPriceUsd((prev) => {
        if (prev !== rounded) {
          setTickCount((c) => c + 1);
        }
        return rounded;
      });
      if (nextChange24h !== null && Number.isFinite(nextChange24h)) {
        setChange24h(Number(nextChange24h.toFixed(2)));
      }
      setSource(feedSource);
      setIsLiveApi(true);
      if (viaStream) {
        setIsRealtimeStream(true);
      }
      setUpdatedAt(onChain?.updatedAtIso ?? new Date().toISOString());
      setRecentHistory((prev) => {
        if (prev.length > 0 && prev[prev.length - 1] === rounded && prev.length >= 2) {
          return prev;
        }
        const next = [...prev, rounded];
        return next.length > MAX_HISTORY_POINTS ? next.slice(-MAX_HISTORY_POINTS) : next;
      });
    },
    []
  );

  const fetchMarketPrice = useCallback(async () => {
    setIsRefreshing(true);

    // 1) Kraken public REST ticker (no API key, CORS-friendly, real-time spot + 24h open)
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4500);
      const response = await fetch('https://api.kraken.com/0/public/Ticker?pair=ADAUSD', {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (response.ok) {
        const json = await response.json();
        const pairData = json?.result?.ADAUSD ?? Object.values(json?.result ?? {})[0];
        const last = Number(pairData?.c?.[0]);
        const open = Number(pairData?.o);
        if (Number.isFinite(last) && last > 0) {
          const pct = Number.isFinite(open) && open > 0 ? ((last - open) / open) * 100 : null;
          applyIncomingPrice(last, pct, 'Kraken Spot · referencia de mercado', false);
          setIsRefreshing(false);
          return;
        }
      }
    } catch {
      // Try next public feed
    }

    // 2) Coinbase Spot REST API
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4500);
      const response = await fetch('https://api.coinbase.com/v2/prices/ADA-USD/spot', {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (response.ok) {
        const json = await response.json();
        const price = Number(json?.data?.amount);
        if (Number.isFinite(price) && price > 0) {
          applyIncomingPrice(price, null, 'Coinbase Spot · referencia de mercado', false);
          setIsRefreshing(false);
          return;
        }
      }
    } catch {
      // Try next public feed
    }

    // 3) CoinGecko REST API fallback
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const response = await fetch(
        'https://api.coingecko.com/api/v3/simple/price?ids=cardano&vs_currencies=usd&include_24hr_change=true',
        { signal: controller.signal }
      );
      clearTimeout(timeoutId);

      if (response.ok) {
        const json = await response.json();
        const price = Number(json?.cardano?.usd);
        const pct = Number(json?.cardano?.usd_24h_change ?? 0);
        if (Number.isFinite(price) && price > 0) {
          applyIncomingPrice(price, pct, 'CoinGecko · referencia de mercado', false);
          setIsRefreshing(false);
          return;
        }
      }
    } catch {
      // Keep last known price gracefully
    }

    setUpdatedAt(new Date().toISOString());
    setIsRefreshing(false);
  }, [applyIncomingPrice]);

  // Poll real on-chain CIP-31 oracle UTxO from Preprod via server.ts
  useEffect(() => {
    let cancelled = false;

    const fetchOnChainOracle = async () => {
      try {
        const res = await fetch('/api/oracle/latest');
        if (cancelled) return;
        if (!res.ok) {
          onChainFreshRef.current = false;
          return;
        }
        const data = await res.json();
        if (typeof data?.utxoRef === 'string') {
          setLiveOracleUtxoRef(data.utxoRef);
        }
        const isFresh = typeof data?.priceUsd === 'number' && data.priceUsd > 0 && data.isFresh === true;
        onChainFreshRef.current = isFresh;
        if (isFresh) {
          applyIncomingPrice(
            data.priceUsd,
            null,
            'Cardano Preprod · Oráculo CIP-31 (On-Chain)',
            false,
            { updatedAtIso: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString() }
          );
        }
      } catch {
        // Fallback silencioso a feeds públicos
        onChainFreshRef.current = false;
      }
    };

    void fetchOnChainOracle();
    const id = setInterval(fetchOnChainOracle, 15_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [applyIncomingPrice]);

  // Initial instant REST load + fallback polling when WebSocket is disconnected
  useEffect(() => {
    void fetchMarketPrice();
    const pollInterval = setInterval(() => {
      if (!wsActiveRef.current) {
        void fetchMarketPrice();
      }
    }, 6_000);

    return () => clearInterval(pollInterval);
  }, [fetchMarketPrice]);

  // Real-time WebSocket stream (Coinbase Exchange -> Kraken v2 automatic failover)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;

    let cancelled = false;
    let activeSocket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let providerIndex = 0; // 0 = Coinbase Exchange WS, 1 = Kraken WS v2

    const scheduleReconnect = () => {
      if (cancelled) return;
      wsActiveRef.current = false;
      setIsRealtimeStream(false);
      providerIndex = (providerIndex + 1) % 2;
      reconnectTimer = setTimeout(connect, 3_000);
    };

    const connect = () => {
      if (cancelled) return;

      if (providerIndex === 0) {
        try {
          const ws = new WebSocket('wss://ws-feed.exchange.coinbase.com');
          activeSocket = ws;

          ws.onopen = () => {
            if (cancelled) {
              ws.close();
              return;
            }
            wsActiveRef.current = true;
            setIsRealtimeStream(true);
            ws.send(
              JSON.stringify({
                type: 'subscribe',
                product_ids: ['ADA-USD'],
                channels: ['ticker'],
              })
            );
          };

          ws.onmessage = (event) => {
            if (cancelled) return;
            try {
              const msg = JSON.parse(String(event.data));
              if (msg?.type === 'ticker' && msg?.product_id === 'ADA-USD') {
                const price = Number(msg.price);
                const open24h = Number(msg.open_24h);
                if (Number.isFinite(price) && price > 0) {
                  const pct =
                    Number.isFinite(open24h) && open24h > 0
                      ? ((price - open24h) / open24h) * 100
                      : null;
                  applyIncomingPrice(price, pct, 'Coinbase Live WS · referencia de mercado', true);
                }
              }
            } catch {
              // Ignore malformed frames
            }
          };

          ws.onerror = () => {
            ws.close();
          };

          ws.onclose = () => {
            scheduleReconnect();
          };
        } catch {
          scheduleReconnect();
        }
      } else {
        try {
          const ws = new WebSocket('wss://ws.kraken.com/v2');
          activeSocket = ws;

          ws.onopen = () => {
            if (cancelled) {
              ws.close();
              return;
            }
            wsActiveRef.current = true;
            setIsRealtimeStream(true);
            ws.send(
              JSON.stringify({
                method: 'subscribe',
                params: {
                  channel: 'ticker',
                  symbol: ['ADA/USD'],
                },
              })
            );
          };

          ws.onmessage = (event) => {
            if (cancelled) return;
            try {
              const msg = JSON.parse(String(event.data));
              if (msg?.channel === 'ticker' && Array.isArray(msg?.data) && msg.data[0]) {
                const ticker = msg.data[0];
                const price = Number(ticker.last);
                const pct = Number(ticker.change_pct);
                if (Number.isFinite(price) && price > 0) {
                  applyIncomingPrice(
                    price,
                    Number.isFinite(pct) ? pct : null,
                    'Kraken Live WS · referencia de mercado',
                    true
                  );
                }
              }
            } catch {
              // Ignore malformed frames
            }
          };

          ws.onerror = () => {
            ws.close();
          };

          ws.onclose = () => {
            scheduleReconnect();
          };
        } catch {
          scheduleReconnect();
        }
      }
    };

    connect();

    return () => {
      cancelled = true;
      wsActiveRef.current = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (activeSocket && activeSocket.readyState <= WebSocket.OPEN) {
        activeSocket.close();
      }
    };
  }, [applyIncomingPrice]);

  const effectivePriceUsd = Number(
    Math.max(0.05, marketPriceUsd * (1 + simulatedShockPercent / 100)).toFixed(4)
  );

  // Track effective price direction (covers both live ticks and manual shock slider)
  useEffect(() => {
    const prev = prevEffectiveRef.current;
    if (effectivePriceUsd > prev) {
      setLastDirection('up');
    } else if (effectivePriceUsd < prev) {
      setLastDirection('down');
    }
    prevEffectiveRef.current = effectivePriceUsd;
  }, [effectivePriceUsd]);

  const effectiveHistory =
    simulatedShockPercent !== 0
      ? recentHistory.map((p) => Number(Math.max(0.05, p * (1 + simulatedShockPercent / 100)).toFixed(4)))
      : recentHistory;

  const snapshot: OracleSnapshot = {
    priceUsd: effectivePriceUsd,
    previousPriceUsd: prevEffectiveRef.current,
    lastDirection,
    tickCount,
    isRealtimeStream: simulatedShockPercent === 0 && isRealtimeStream,
    recentHistory: effectiveHistory,
    change24hPercent: simulatedShockPercent !== 0 ? simulatedShockPercent : change24h,
    source:
      simulatedShockPercent !== 0
        ? `Oráculo Simulado (${simulatedShockPercent > 0 ? '+' : ''}${simulatedShockPercent}%)`
        : source,
    updatedAt,
    oracleUtxoRef: liveOracleUtxoRef,
    oraclePolicyId: PROTOCOL_CONSTANTS.ORACLE_POLICY_ID,
    isLiveApi,
  };

  return {
    snapshot,
    marketPriceUsd,
    simulatedShockPercent,
    setSimulatedShockPercent,
    refreshOracle: fetchMarketPrice,
    isRefreshing,
  };
}
