import 'dotenv/config';
import { Blaze, Blockfrost, Core, HotSingleWallet } from '@blaze-cardano/sdk';
import { getVerifiedAdaPrice } from './oraclePriceFeed.ts';

const ORACLE_ASSET_NAME = 'ADA_USD_ORACLE';
const ORACLE_ASSET_NAME_HEX = Buffer.from(ORACLE_ASSET_NAME, 'utf8').toString('hex');
const HEARTBEAT_MS = 180_000; // 3 minutos (el contrato expira a los 5 min)
const DEVIATION_THRESHOLD = 0.005; // 0.5% de desvío dispara actualización inmediata
const CHECK_INTERVAL_MS = 30_000;

function buildOracleDatum(priceUsdMicros: bigint, updatedAtPosix: bigint): Core.PlutusData {
  const fields = new Core.PlutusList();
  fields.add(Core.PlutusData.newInteger(priceUsdMicros));
  fields.add(Core.PlutusData.newInteger(updatedAtPosix));
  return Core.PlutusData.newConstrPlutusData(new Core.ConstrPlutusData(0n, fields));
}

function buildOraclePolicy(keyHash: Core.Ed25519KeyHashHex): {
  script: Core.Script;
  policyId: Core.PolicyId;
} {
  const pubKeyScript = new Core.ScriptPubkey(keyHash);
  const nativeScript = Core.NativeScript.newScriptPubkey(pubKeyScript);
  const script = Core.Script.newNativeScript(nativeScript);
  return { script, policyId: Core.PolicyId(script.hash()) };
}

async function main() {
  const apiKey = process.env.BLOCKFROST_PREPROD_API_KEY?.trim();
  const privateKeyHex = process.env.ORACLE_PRIVATE_KEY?.trim();

  if (!apiKey || !privateKeyHex) {
    console.error('Faltan BLOCKFROST_PREPROD_API_KEY u ORACLE_PRIVATE_KEY en tu .env');
    process.exit(1);
  }

  const provider = new Blockfrost({
    network: 'cardano-preprod',
    projectId: apiKey,
  });

  const wallet = new HotSingleWallet(
    Core.Ed25519PrivateNormalKeyHex(privateKeyHex),
    Core.NetworkId.Testnet,
    provider
  );

  const blaze = await Blaze.from(provider, wallet);
  const oracleAddress = await wallet.getChangeAddress();
  const keyHash = oracleAddress.asBase()?.getPaymentCredential().hash
    ?? oracleAddress.asEnterprise()?.getPaymentCredential().hash;

  if (!keyHash) throw new Error('No se pudo extraer el PaymentKeyHash de la wallet del oráculo.');

  const { script: policyScript, policyId } = buildOraclePolicy(Core.Ed25519KeyHashHex(keyHash));
  const unit = Core.AssetId(`${policyId}${ORACLE_ASSET_NAME_HEX}`);

  console.log('=== ADA-ESCROW ORACLE PUBLISHER (PREPROD) ===');
  console.log('Oracle Address :', oracleAddress.toBech32());
  console.log('Policy ID      :', policyId);
  console.log('Asset Name Hex :', ORACLE_ASSET_NAME_HEX);

  let lastPublishedPrice: number | null = null;
  let lastPublishedAt = 0;

  const tick = async () => {
    try {
      const feed = await getVerifiedAdaPrice();
      const now = Date.now();
      const elapsed = now - lastPublishedAt;
      const deviation =
        lastPublishedPrice !== null
          ? Math.abs(feed.priceUsd - lastPublishedPrice) / lastPublishedPrice
          : 1;

      if (lastPublishedPrice !== null && deviation < DEVIATION_THRESHOLD && elapsed < HEARTBEAT_MS) {
        console.log(
          `[Skip] $${feed.priceUsd} (desvío ${(deviation * 100).toFixed(2)}%, hace ${Math.round(elapsed / 1000)}s)`
        );
        return;
      }

      const utxos = await wallet.getUnspentOutputs();
      const existingOracleUtxo = utxos.find((u) => (u.output().amount().multiasset()?.get(unit) ?? 0n) >= 1n);

      const datum = buildOracleDatum(feed.priceUsdMicros, feed.updatedAtPosix);
      const oracleValue = new Core.Value(2_000_000n, new Map([[unit, 1n]]));

      let txBuilder = blaze.newTransaction();

      if (!existingOracleUtxo) {
        console.log('[Init] Minteando NFT oficial del Oráculo en Preprod...');
        txBuilder = txBuilder
          .addMint(policyId, new Map([[Core.AssetName(ORACLE_ASSET_NAME_HEX), 1n]]))
          .provideScript(policyScript);
      } else {
        txBuilder = txBuilder.addInput(existingOracleUtxo);
      }

      const tx = await txBuilder
        .payAssets(oracleAddress, oracleValue, datum)
        .complete();

      const signed = await blaze.signTransaction(tx);
      const txHash = await blaze.provider.postTransactionToChain(signed);

      lastPublishedPrice = feed.priceUsd;
      lastPublishedAt = now;

      console.log(`[OK] Precio publicado: $${feed.priceUsd} (${feed.sourcesUsed.join(', ')})`);
      console.log(`     TxHash  : ${txHash}`);
      console.log(`     UTxO Ref: ${txHash}#0`);
    } catch (err) {
      console.error('[Error en ciclo del oráculo]:', err instanceof Error ? err.message : err);
    }
  };

  await tick();
  setInterval(tick, CHECK_INTERVAL_MS);
}

main();