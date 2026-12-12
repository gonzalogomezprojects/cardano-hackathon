import 'dotenv/config';
import { Blaze, Blockfrost, Core, HotSingleWallet } from '@blaze-cardano/sdk';
import { getVerifiedAdaPrice } from './oraclePriceFeed.ts';

const ORACLE_ASSET_NAME = 'ADA_USD_ORACLE';
const ORACLE_ASSET_NAME_HEX = Buffer.from(ORACLE_ASSET_NAME, 'utf8').toString('hex');
const CONFIRM_TIMEOUT_MS = 120_000;

// --init: único modo que mintea el NFT del oráculo. Se corre a mano, una sola vez.
const INIT_MODE = process.argv.includes('--init');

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
    throw new Error('Faltan BLOCKFROST_PREPROD_API_KEY u ORACLE_PRIVATE_KEY.');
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
  console.log('Modo           :', INIT_MODE ? 'INIT (mintea el NFT)' : 'PUBLICAR (una vez)');
  console.log('Oracle Address :', oracleAddress.toBech32());
  console.log('Policy ID      :', policyId);
  console.log('Asset Name Hex :', ORACLE_ASSET_NAME_HEX);

  const feed = await getVerifiedAdaPrice();

  const utxos = await wallet.getUnspentOutputs();
  const existingOracleUtxo = utxos.find(
    (u) => (u.output().amount().multiasset()?.get(unit) ?? 0n) >= 1n
  );

  const datum = buildOracleDatum(feed.priceUsdMicros, feed.updatedAtPosix);
  const oracleValue = new Core.Value(2_000_000n, new Map([[unit, 1n]]));

  let txBuilder = blaze.newTransaction();

  if (INIT_MODE) {
    if (existingOracleUtxo) {
      throw new Error('El NFT del oráculo ya existe: --init mintearía un segundo. Abortando.');
    }
    console.log('[Init] Minteando NFT oficial del Oráculo en Preprod...');
    txBuilder = txBuilder
      .addMint(policyId, new Map([[Core.AssetName(ORACLE_ASSET_NAME_HEX), 1n]]))
      .provideScript(policyScript);
  } else {
    if (!existingOracleUtxo) {
      throw new Error(
        'No se encontró el UTxO del oráculo. Puede ser retraso de indexación de Blockfrost; ' +
          'si es la primera vez, correr con --init.'
      );
    }
    txBuilder = txBuilder.addInput(existingOracleUtxo);
  }

  const tx = await txBuilder.payAssets(oracleAddress, oracleValue, datum).complete();
  const signed = await blaze.signTransaction(tx);
  const txHash = await blaze.provider.postTransactionToChain(signed);
  console.log(`[Enviada] TxHash: ${txHash}`);

  // VERIFICAR en la doc de Blaze: nombre y firma exactos de este método.
  const confirmed = await blaze.provider.awaitTransactionConfirmation(
    txHash,
    CONFIRM_TIMEOUT_MS
  );
  if (!confirmed) {
    throw new Error(`Sin confirmación on-chain en ${CONFIRM_TIMEOUT_MS / 1000}s: ${txHash}`);
  }

  console.log(`[OK] Precio publicado: $${feed.priceUsd} (${feed.sourcesUsed.join(', ')})`);
  console.log(`     UTxO Ref: ${txHash}#0`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[Error del oráculo]:', err instanceof Error ? err.message : err);
    process.exit(1);
  });