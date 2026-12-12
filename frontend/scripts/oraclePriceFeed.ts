export interface VerifiedPrice {
  priceUsd: number;
  priceUsdMicros: bigint;
  updatedAtPosix: bigint;
  sourcesUsed: string[];
}

async function fetchWithTimeout(url: string, ms = 4000): Promise<any> {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(id);
  }
}

export async function getVerifiedAdaPrice(): Promise<VerifiedPrice> {
  const fetchers: Array<{ name: string; fn: () => Promise<number> }> = [
    {
      name: 'Binance',
      fn: async () => Number((await fetchWithTimeout('https://api.binance.com/api/v3/ticker/price?symbol=ADAUSDT')).price),
    },
    {
      name: 'Kraken',
      fn: async () => {
        const j = await fetchWithTimeout('https://api.kraken.com/0/public/Ticker?pair=ADAUSD');
        const pair: any = j?.result?.ADAUSD ?? Object.values(j?.result ?? {})[0];
        return Number(pair?.c?.[0]);
      },
    },
    {
      name: 'Coinbase',
      fn: async () => Number((await fetchWithTimeout('https://api.coinbase.com/v2/prices/ADA-USD/spot')).data?.amount),
    },
    {
      name: 'CoinGecko',
      fn: async () => Number((await fetchWithTimeout('https://api.coingecko.com/api/v3/simple/price?ids=cardano&vs_currencies=usd')).cardano?.usd),
    },
  ];

  const settled = await Promise.allSettled(
    fetchers.map(async (f) => ({ name: f.name, price: await f.fn() }))
  );

  const valid = settled
    .filter((r): r is PromiseFulfilledResult<{ name: string; price: number }> =>
      r.status === 'fulfilled' && Number.isFinite(r.value.price) && r.value.price > 0
    )
    .map((r) => r.value);

  // Regla Synthetix (V3): mínimo 3 fuentes vivas
  if (valid.length < 3) {
    throw new Error(`Faltan fuentes válidas (solo ${valid.length}/4). Abortando actualización.`);
  }

  // Mediana inicial
  const sorted = [...valid].sort((a, b) => a.price - b.price);
  const mid = Math.floor(sorted.length / 2);
  const rawMedian =
    sorted.length % 2 === 0
      ? (sorted[mid - 1].price + sorted[mid].price) / 2
      : sorted[mid].price;

  // Filtro de outliers > 5% (V4)
  const clean = sorted.filter((x) => Math.abs(x.price - rawMedian) / rawMedian <= 0.05);
  if (clean.length < 3) {
    throw new Error('Desviación extrema entre exchanges (>5%). Abortando para evitar manipulación.');
  }

  const cleanMid = Math.floor(clean.length / 2);
  const finalPrice =
    clean.length % 2 === 0
      ? (clean[cleanMid - 1].price + clean[cleanMid].price) / 2
      : clean[cleanMid].price;

  return {
    priceUsd: Number(finalPrice.toFixed(6)),
    priceUsdMicros: BigInt(Math.round(finalPrice * 1_000_000)),
    updatedAtPosix: BigInt(Date.now()),
    sourcesUsed: clean.map((c) => c.name),
  };
}