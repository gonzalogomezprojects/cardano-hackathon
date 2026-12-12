import { Core } from '@blaze-cardano/sdk';
import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const BLOCKFROST_PREPROD_ORIGIN = 'https://cardano-preprod.blockfrost.io/api/v0';
const BLOCKFROST_PROXY_URL = '/api/blockfrost';

type CardanoPublicConfig = {
  supported: boolean;
  network: string;
  networkId: number | null;
  providerUrl: typeof BLOCKFROST_PROXY_URL;
  oracleNftPolicyId: string | null;
  oracleNftAssetNameHex: string | null;
  reason: string | null;
};

function getCardanoPublicConfig(): CardanoPublicConfig {
  const network = (process.env.CARDANO_NETWORK ?? 'preview').trim().toLowerCase();
  const networkId = network === 'mainnet' ? 1 : network === 'preview' || network === 'preprod' ? 0 : null;
  const policyId = (process.env.ORACLE_NFT_POLICY_ID ?? '').trim().toLowerCase();
  const assetNameHex = (process.env.ORACLE_NFT_ASSET_NAME_HEX ?? '').trim().toLowerCase();
  const hasBlockfrostKey = Boolean(process.env.BLOCKFROST_PREPROD_API_KEY?.trim());

  let reason: string | null = null;
  if (network !== 'preprod') {
    reason = 'Set CARDANO_NETWORK=preprod in the root .env to enable this frontend provider.';
  } else if (!hasBlockfrostKey) {
    reason = 'BLOCKFROST_PREPROD_API_KEY is not configured on the server.';
  } else if (!/^[0-9a-f]{56}$/.test(policyId)) {
    reason = 'ORACLE_NFT_POLICY_ID must be a 28-byte hex policy id in the root .env.';
  } else if (!/^(?:[0-9a-f]{2})+$/.test(assetNameHex)) {
    reason = 'ORACLE_NFT_ASSET_NAME_HEX must be a non-empty, even-length hex asset name in the root .env.';
  }

  return {
    supported: reason === null,
    network,
    networkId,
    providerUrl: BLOCKFROST_PROXY_URL,
    oracleNftPolicyId: /^[0-9a-f]{56}$/.test(policyId) ? policyId : null,
    oracleNftAssetNameHex: /^(?:[0-9a-f]{2})+$/.test(assetNameHex) ? assetNameHex : null,
    reason,
  };
}

// Strict SSRF allowlist for Cardano Preprod Blockfrost v0 endpoints only.
const ALLOWED_GET_PATTERNS: RegExp[] = [
  /^\/epochs\/latest\/parameters$/,
  /^\/blocks\/latest$/,
  /^\/network$/,
  /^\/addresses\/[a-zA-Z0-9_]{20,140}$/,
  /^\/addresses\/[a-zA-Z0-9_]{20,140}\/utxos$/,
  /^\/addresses\/[a-zA-Z0-9_]{20,140}\/utxos\/[0-9a-fA-F]{56,120}$/,
  /^\/assets\/[0-9a-fA-F]{56,120}\/addresses$/,
  /^\/txs\/[0-9a-fA-F]{64}$/,
  /^\/txs\/[0-9a-fA-F]{64}\/utxos$/,
  /^\/txs\/[0-9a-fA-F]{64}\/cbor$/,
  /^\/txs\/[0-9a-fA-F]{64}\/metadata\/cbor$/,
  /^\/scripts\/[0-9a-fA-F]{56}$/,
  /^\/scripts\/[0-9a-fA-F]{56}\/(?:cbor|json|utxos)$/,
  /^\/scripts\/datum\/[0-9a-fA-F]{64}$/,
  /^\/scripts\/datum\/[0-9a-fA-F]{64}\/cbor$/,
];

const ALLOWED_POST_PATTERNS: RegExp[] = [
  /^\/tx\/submit$/,
  /^\/utils\/txs\/evaluate$/,
  /^\/utils\/txs\/evaluate\/utxos$/,
];

const ALLOWED_QUERY_KEYS = new Set(['page', 'count', 'order']);

function isAllowedBlockfrostPath(method: string, subPath: string): boolean {
  if (
    subPath.includes('..') ||
    subPath.includes('//') ||
    subPath.includes('@') ||
    subPath.includes('\\')
  ) {
    return false;
  }
  if (method === 'GET') {
    return ALLOWED_GET_PATTERNS.some((re) => re.test(subPath));
  }
  if (method === 'POST') {
    return ALLOWED_POST_PATTERNS.some((re) => re.test(subPath));
  }
  return false;
}

function buildSafeQueryString(query: Request['query']): string {
  const params = new URLSearchParams();
  for (const [key, rawValue] of Object.entries(query)) {
    if (!ALLOWED_QUERY_KEYS.has(key)) continue;
    const value = Array.isArray(rawValue) ? String(rawValue[0] ?? '') : String(rawValue ?? '');
    if (/^[a-zA-Z0-9_-]{1,20}$/.test(value)) {
      params.set(key, value);
    }
  }
  const encoded = params.toString();
  return encoded ? `?${encoded}` : '';
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Public frontend config only. Provider credentials remain on this server.
  app.get('/api/cardano/config', (_req: Request, res: Response) => {
    res.json(getCardanoPublicConfig());
  });

  // Status check for Blockfrost Preprod configuration (never leaks secrets)
  app.get('/api/preprod/status', (_req: Request, res: Response) => {
    const publicConfig = getCardanoPublicConfig();
    res.json({
      configured: publicConfig.supported,
      network: 'cardano-preprod',
      explorerBaseUrl: 'https://preprod.cardanoscan.io',
      faucetUrl: 'https://docs.cardano.org/cardano-testnets/tools/faucet',
      reason: publicConfig.reason,
    });
  });

  const ORACLE_MAX_AGE_MS = 300_000;

  app.get('/api/oracle/latest', async (_req: Request, res: Response) => {
    const apiKey = process.env.BLOCKFROST_PREPROD_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({ error: 'BlockfrostNotConfigured' });
      return;
    }

    const publicConfig = getCardanoPublicConfig();
    if (!publicConfig.supported || !publicConfig.oracleNftPolicyId || !publicConfig.oracleNftAssetNameHex) {
      res.status(503).json({ error: 'OracleNotConfigured', reason: publicConfig.reason });
      return;
    }
    const oracleUnit = `${publicConfig.oracleNftPolicyId}${publicConfig.oracleNftAssetNameHex}`;

    try {
      const headers = { project_id: apiKey, Accept: 'application/json' };

      const addrRes = await fetch(`${BLOCKFROST_PREPROD_ORIGIN}/assets/${oracleUnit}/addresses`, { headers });
      if (!addrRes.ok) throw new Error(`Blockfrost /assets fallo (${addrRes.status})`);
      const holders = (await addrRes.json()) as Array<{ address: string; quantity: string }>;
      const holder = holders.find((h) => BigInt(h.quantity) >= 1n);
      if (!holder) {
        res.status(404).json({ error: 'OracleNftNotFound' });
        return;
      }

      const utxoRes = await fetch(
        `${BLOCKFROST_PREPROD_ORIGIN}/addresses/${holder.address}/utxos/${oracleUnit}`,
        { headers },
      );
      if (!utxoRes.ok) throw new Error(`Blockfrost /utxos fallo (${utxoRes.status})`);
      const utxos = (await utxoRes.json()) as Array<{
        tx_hash: string;
        output_index: number;
        inline_datum: string | null;
      }>;

      const latest = utxos.find((u) => Boolean(u.inline_datum));
      if (!latest || !latest.inline_datum) {
        res.status(404).json({ error: 'OracleInlineDatumMissing' });
        return;
      }

      const constr = Core.PlutusData.fromCbor(Core.HexBlob(latest.inline_datum)).asConstrPlutusData();
      const fields = constr?.getData();
      const priceUsdMicros = fields?.get(0)?.asInteger();
      const updatedAtPosix = fields?.get(1)?.asInteger();

      if (priceUsdMicros === undefined || updatedAtPosix === undefined) {
        res.status(500).json({ error: 'InvalidOracleDatum' });
        return;
      }

      const ageMs = Date.now() - Number(updatedAtPosix);
      res.json({
        policyId: publicConfig.oracleNftPolicyId,
        assetNameHex: publicConfig.oracleNftAssetNameHex,
        utxoRef: `${latest.tx_hash}#${latest.output_index}`,
        txHash: latest.tx_hash,
        outputIndex: latest.output_index,
        priceUsdMicros: priceUsdMicros.toString(),
        priceUsd: Number(priceUsdMicros) / 1_000_000,
        updatedAtPosix: Number(updatedAtPosix),
        updatedAt: new Date(Number(updatedAtPosix)).toISOString(),
        ageMs,
        isFresh: ageMs >= 0 && ageMs <= ORACLE_MAX_AGE_MS,
      });
    } catch (err) {
      res.status(502).json({
        error: 'OracleFetchError',
        message: err instanceof Error ? err.message : 'Error consultando el oráculo on-chain.',
      });
    }
  });

  // Raw parser for CBOR / text / JSON payloads sent to Blockfrost Preprod proxy
  app.use(
    '/api/blockfrost',
    express.raw({
      type: ['application/cbor', 'application/json', 'text/plain', 'application/octet-stream'],
      limit: '256kb',
    }),
  );

  // Strict allowlisted server-side Blockfrost Preprod proxy
  app.all('/api/blockfrost/*', async (req: Request, res: Response) => {
    const apiKey = process.env.BLOCKFROST_PREPROD_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        status_code: 503,
        error: 'BlockfrostNotConfigured',
        message:
          'BLOCKFROST_PREPROD_API_KEY no está configurada en el servidor. Agrégala en Settings -> Secrets para operar en Cardano Preprod real.',
      });
      return;
    }

    const method = req.method.toUpperCase();
    if (method !== 'GET' && method !== 'POST') {
      res.status(405).json({ status_code: 405, error: 'MethodNotAllowed', message: 'Método no permitido.' });
      return;
    }

    // Blaze's Blockfrost provider appends `/path` to a trailing-slash base URL (`/api/blockfrost/`),
    // resulting in a leading `//` right after `/api/blockfrost`. Normalize only that boundary slash.
    const subPath = req.path.replace(/^\/api\/blockfrost\/{1,2}/, '/') || '/';
    if (!isAllowedBlockfrostPath(method, subPath)) {
      res.status(403).json({
        status_code: 403,
        error: 'ForbiddenEndpoint',
        message: 'Ruta de Blockfrost fuera de la lista blanca permitida.',
      });
      return;
    }

    const targetUrl = `${BLOCKFROST_PREPROD_ORIGIN}${subPath}${buildSafeQueryString(req.query)}`;

    try {
      const headers: Record<string, string> = {
        project_id: apiKey,
        Accept: 'application/json',
      };

      let body: BodyInit | undefined;
      if (method === 'POST') {
        const incomingCt = String(req.headers['content-type'] || '').toLowerCase();
        if (subPath === '/tx/submit' || subPath === '/utils/txs/evaluate') {
          headers['Content-Type'] = 'application/cbor';
        } else if (incomingCt.includes('application/json')) {
          headers['Content-Type'] = 'application/json';
        } else {
          headers['Content-Type'] = 'application/cbor';
        }

        if (Buffer.isBuffer(req.body)) {
          body = new Uint8Array(req.body);
        } else if (typeof req.body === 'string') {
          body = req.body;
        }
      }

      const upstream = await fetch(targetUrl, {
        method,
        headers,
        body,
      });

      const contentType = upstream.headers.get('content-type') || 'application/json';
      const rawText = await upstream.text();
      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      res.send(rawText);
    } catch {
      res.status(502).json({
        status_code: 502,
        error: 'BlockfrostUpstreamError',
        message: 'No se pudo contactar a Blockfrost Preprod en este momento.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[ADA Escrow Server] Listening on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('[ADA Escrow Server] Failed to start:', err);
  process.exit(1);
});
