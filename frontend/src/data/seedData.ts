import type {
  EscrowAgreement,
  MarketplaceListing,
  WalletAccount,
  WalletTxHistoryItem,
} from '../types/escrow';
import {
  PROTOCOL_CONSTANTS,
  calculateLockDeposit,
  calculateReleaseSplit,
  calculateStablecoinLock,
} from './escrowMath';

export const INITIAL_WALLET_ACCOUNTS: WalletAccount[] = [
  {
    id: 'acc-client',
    role: 'CLIENT',
    name: 'Cuenta Cliente (Empresa / Comprador)',
    subtitle: 'Fondea acuerdos, aprueba Release y reclama Refund',
    address:
      'addr_test1qz8k4m9x2v5c7n3p1r6t8u0w2y4a6b8c0d2e4f6g8h0j2k4m9x',
    pubKeyHash: '8a4f2c91e7b03d6512f8a9c40e71b3d52a6c8e90f1a2b3c4d5e6f7a8',
    balanceAda: 24500.0,
    stablecoins: {
      USDM: 18500.0,
      USDA: 7200.0,
      USDCx: 5400.0,
    },
  },
  {
    id: 'acc-worker',
    role: 'WORKER',
    name: 'Cuenta Trabajador (Freelancer / Proveedor)',
    subtitle: 'Registra entregas (Deliver) y recibe el 100% pactado en USD',
    address:
      'addr_test1qp4v8w2n6m1k9j7h5g3f1d9s7a5p3o1i9u7y5t3r1e9w8w2n',
    pubKeyHash: '4b9e1d73c2a65f0891e3b7d42c60a8f15e9d3b2c7a4f6e8d0c1b2a3f',
    balanceAda: 1420.0,
    stablecoins: {
      USDM: 1250.0,
      USDA: 400.0,
      USDCx: 310.0,
    },
  },
  {
    id: 'acc-treasury',
    role: 'TREASURY',
    name: 'Tesorería ADA Escrow (Fee 1%)',
    subtitle: 'Recibe automáticamente el 1% de protocolo en cada Release',
    address: PROTOCOL_CONSTANTS.TREASURY_ADDRESS_PREPROD,
    pubKeyHash: '9c7e5a31b8d64f2091a3c5e7b9d1f3a5c7e9b1d3f5a7c9e1b3d5f7a9',
    balanceAda: 385.5,
    stablecoins: {
      USDM: 142.0,
      USDA: 54.0,
      USDCx: 28.5,
    },
  },
];

export const INITIAL_MARKETPLACE_LISTINGS: MarketplaceListing[] = [
  {
    id: 'mkt-1',
    title: 'Auditoría y Validador Plutus V3 en Aiken',
    providerName: 'Camila Navarro',
    providerRole: 'Ingeniera Smart Contracts · Aiken & Cardano',
    avatarUrl: '/src/assets/images/avatar_aiken_dev_1796958164154.jpg',
    mode: 'B2B',
    productType: 'ELECTRONIC',
    category: 'Smart Contracts',
    priceUsd: 1200,
    deliveryDays: 10,
    completedEscrows: 24,
    workerAddress: INITIAL_WALLET_ACCOUNTS[1].address,
    deliverables: [
      'Validador Aiken Plutus V3 con Datum inline y Redeemers tipados',
      'Suite de tests unitarios (cobertura >95% en edge cases)',
      'Reporte de costos de memoria/CPU (ExUnits) en Preprod',
    ],
    description:
      'Desarrollo o revisión de contratos inteligentes en Aiken optimizados para modelo eUTxO con soporte de oráculos CIP-31.',
    createdAt: '2026-12-02T10:15:00.000Z',
  },
  {
    id: 'mkt-2',
    title: 'Frontend dApp Web3 + Integración MeshJS CIP-30',
    providerName: 'Mateo Salgado',
    providerRole: 'Arquitecto Frontend · React & MeshJS',
    avatarUrl: '/src/assets/images/avatar_fullstack_studio_1796958163567.jpg',
    mode: 'P2P',
    productType: 'ELECTRONIC',
    category: 'Desarrollo dApp',
    priceUsd: 500,
    deliveryDays: 7,
    completedEscrows: 19,
    workerAddress: INITIAL_WALLET_ACCOUNTS[1].address,
    deliverables: [
      'Conector multi-wallet CIP-30 (Lace, Eternl, Vespr)',
      'Constructores de transacciones MeshJS con vista previa de UTxO',
      'Panel responsive listo para despliegue en Preprod y Mainnet',
    ],
    description:
      'Diseño e implementación de interfaces dApp de alto rendimiento conectadas a Cardano sin fricción para el usuario final.',
    createdAt: '2026-12-03T14:30:00.000Z',
  },
  {
    id: 'mkt-3',
    title: 'Arquitectura de Oráculos ADA/USD y Testing en Yaci',
    providerName: 'Andrés Castellanos',
    providerRole: 'Especialista Seguridad DeFi · Criptografía',
    avatarUrl: '/src/assets/images/avatar_security_auditor_1796958163722.jpg',
    mode: 'B2C',
    productType: 'ELECTRONIC',
    category: 'Seguridad & Oráculos',
    priceUsd: 850,
    deliveryDays: 6,
    completedEscrows: 31,
    workerAddress: INITIAL_WALLET_ACCOUNTS[1].address,
    deliverables: [
      'Feed de Reference Input firmado con NFT de autenticidad',
      'Validación estricta de frescura temporal con validity_range',
      'Pipeline CI automatizado sobre Yaci DevKit y Cardano Preprod',
    ],
    description:
      'Implementación segura de feeds de precio y pruebas de estrés ante alta volatilidad para protocolos financieros en Cardano.',
    createdAt: '2026-12-04T16:45:00.000Z',
  },
  {
    id: 'mkt-4',
    title: 'Pasarela de Pagos Corporativa en Cardano (B2B API)',
    providerName: 'Valeria Mendoza',
    providerRole: 'Arquitecta Soluciones Enterprise · Web3',
    avatarUrl: '/src/assets/images/avatar_b2b_architect_1796959370904.jpg',
    mode: 'B2B',
    productType: 'ELECTRONIC',
    category: 'Infraestructura B2B',
    priceUsd: 2400,
    deliveryDays: 14,
    completedEscrows: 17,
    workerAddress: INITIAL_WALLET_ACCOUNTS[1].address,
    deliverables: [
      'Microservicio de conciliación de facturas USD a UTxOs Cardano',
      'Webhooks en tiempo real vía Blockfrost / Ogmios para ERP',
      'Despliegue en Docker con monitoreo y documentación técnica',
    ],
    description:
      'Integración llave en mano para empresas que liquidan proveedores internacionales en ADA manteniendo contabilidad exacta en USD.',
    createdAt: '2026-12-05T11:20:00.000Z',
  },
  {
    id: 'mkt-5',
    title: 'Diseño UI/UX de Producto Web3 y Sistema de Diseño',
    providerName: 'Lucas Quiroga',
    providerRole: 'Diseñador de Producto · FinTech & DeFi',
    avatarUrl: '/src/assets/images/avatar_p2p_designer_1796959372411.jpg',
    mode: 'P2P',
    productType: 'ELECTRONIC',
    category: 'Diseño & Producto',
    priceUsd: 420,
    deliveryDays: 5,
    completedEscrows: 28,
    workerAddress: INITIAL_WALLET_ACCOUNTS[1].address,
    deliverables: [
      'Flujos interactivos completos en Figma (Desktop y Mobile)',
      'Sistema de componentes listos para Tailwind CSS',
      'Prototipo validado para firmas de wallet y estados de transacción',
    ],
    description:
      'Diseño de interfaces claras para aplicaciones descentralizadas, optimizando conversión y comprensión de flujos on-chain.',
    createdAt: '2026-12-06T09:10:00.000Z',
  },
  {
    id: 'mkt-6',
    title: 'Estructuración Legal y Contratos Web3 para Freelancers',
    providerName: 'Sofía Lin',
    providerRole: 'Asesora Legal Tech · Cumplimiento Digital',
    avatarUrl: '/src/assets/images/avatar_b2c_consultant_1796959372090.jpg',
    mode: 'B2C',
    productType: 'ELECTRONIC',
    category: 'Legal & Cumplimiento',
    priceUsd: 350,
    deliveryDays: 4,
    completedEscrows: 42,
    workerAddress: INITIAL_WALLET_ACCOUNTS[1].address,
    deliverables: [
      'Anexo de prestación de servicios vinculado a Tx Hash en Cardano',
      'Cláusulas de entrega verificable por SHA-256 y plazo de reembolso',
      'Guía práctica de facturación y trazabilidad USD/ADA',
    ],
    description:
      'Paquete directo para clientes y creadores independientes que desean respaldo contractual claro en acuerdos mediados por smart contracts.',
    createdAt: '2026-12-07T18:05:00.000Z',
  },
  {
    id: 'mkt-7',
    title: 'Exportación Café Arábiga Especialidad (2,500 kg · Cauca)',
    providerName: 'Cooperativa Cafetalera Andina',
    providerRole: 'Exportador Certificado · Granos de Especialidad',
    avatarUrl: '/src/assets/images/commodity_coffee_export_1796959561091.jpg',
    mode: 'B2B',
    productType: 'TANGIBLE',
    category: 'Granos / Café',
    priceUsd: 14500,
    deliveryDays: 21,
    completedEscrows: 14,
    workerAddress: INITIAL_WALLET_ACCOUNTS[1].address,
    deliverables: [
      '2,500 kg Café Verde Arábiga Lavado (86.5 pts SCA, cosecha actual)',
      'Certificado fitosanitario, origen ICO y Conocimiento de Embarque (B/L)',
      'Liquidación en ADA al llegar a puerto sin riesgo de volatilidad',
    ],
    description:
      'Lote de exportación directa desde fincas de altura en Colombia hacia tostadores en Europa con garantía on-chain hasta confirmación de embarque.',
    createdAt: '2026-12-09T13:40:00.000Z',
    logistics: {
      commodityType: 'Granos / Café',
      quantityLabel: '2,500 kg (36 sacos de 70 kg)',
      incoterm: 'CIF',
      originCountry: 'Colombia',
      destinationCountry: 'Alemania',
      privateOriginAddress:
        'Bodega Zona Franca Puerto de Buenaventura, Muelle 4, Nave 12, Valle del Cauca, Colombia',
      privateDestinationAddress:
        'Speicherstadt Coffee Terminal, Am Sandtorkai 72, 20457 Hamburgo, Alemania',
      encryptedAddressHash:
        'blake2b256:8f4e2a19c7d30b5614e8a9c2f7b1d4e60a3c5f8b2d9e1a4c7f0b3d6e9a2c5f81',
    },
  },
  {
    id: 'mkt-8',
    title: 'Lingotes de Cobre Electrolítico Grado A 99.99% (500 kg)',
    providerName: 'Minera Austral Metales S.A.',
    providerRole: 'Proveedor Industrial · Metales Refinados',
    avatarUrl: '/src/assets/images/commodity_copper_ingots_1796959548027.jpg',
    mode: 'B2B',
    productType: 'TANGIBLE',
    category: 'Metales',
    priceUsd: 4850,
    deliveryDays: 18,
    completedEscrows: 22,
    workerAddress: INITIAL_WALLET_ACCOUNTS[1].address,
    deliverables: [
      '500 kg lingotes Cu 99.99% (20 barras de 25 kg seriadas)',
      'Certificado de ensaye químico SGS y póliza de transporte',
      'Hash de Bill of Lading registrado en Datum Aiken antes de liberar fondos',
    ],
    description:
      'Suministro industrial de cobre refinado con envío internacional FOB/CIF asegurado mediante contrato de garantía en Cardano.',
    createdAt: '2026-12-10T15:10:00.000Z',
    logistics: {
      commodityType: 'Metales',
      quantityLabel: '500 kg (20 lingotes de 25 kg)',
      incoterm: 'FOB',
      originCountry: 'Chile',
      destinationCountry: 'Estados Unidos',
      privateOriginAddress:
        'Terminal Portuario de Antofagasta, Patio Metales Sector B-9, Antofagasta, Chile',
      privateDestinationAddress:
        'Port of Houston Industrial Metals Depot, 111 East Loop North, Houston, TX 77029, EE. UU.',
      encryptedAddressHash:
        'blake2b256:3c9a7e51d2b48f60a1c3e5f7b9d1a3c5e7f9b1d3a5c7e9f1b3d5a7c9e1f3b5d7',
    },
  },
  {
    id: 'mkt-9',
    title: 'Barras de Plata Fina .999 Certificadas LBMA (4 kg)',
    providerName: 'Refinería del Pacífico Sur',
    providerRole: 'Comercio Certificado · Metales Preciosos',
    avatarUrl: '/src/assets/images/commodity_silver_bullion_1796959548793.jpg',
    mode: 'P2P',
    productType: 'TANGIBLE',
    category: 'Metales',
    priceUsd: 4200,
    deliveryDays: 9,
    completedEscrows: 16,
    workerAddress: INITIAL_WALLET_ACCOUNTS[1].address,
    deliverables: [
      '4 barras de 1 kg Plata Fina 999.0 con número de serie grabado',
      'Envío aéreo asegurado puerta a puerta (Incoterm DAP)',
      'Verificación fotográfica y número de guía sellado en cadena',
    ],
    description:
      'Compraventa directa P2P de lingotes certificados de plata fina con despacho internacional blindado y protección bilateral frente a la volatilidad de ADA.',
    createdAt: '2026-12-11T04:20:00.000Z',
    logistics: {
      commodityType: 'Metales',
      quantityLabel: '4 kg (4 barras de 1,000 g .999)',
      incoterm: 'DAP',
      originCountry: 'Perú',
      destinationCountry: 'España',
      privateOriginAddress:
        'Bóveda Logística Callao Cargo Center, Av. Elmer Faucett 3480, Callao, Perú',
      privateDestinationAddress:
        'Centro de Custodia Barajas Valores, Calle de la Estación 18, 28042 Madrid, España',
      encryptedAddressHash:
        'blake2b256:7e1b4d9a2c6f0835a9e1c4b7d2f5a8c1e4b7d0f3a6c9e2b5d8f1a4c7e0b3d6f9',
    },
  },
];

export function createInitialEscrows(currentAdaPrice: number): EscrowAgreement[] {
  const lockCoffee = calculateLockDeposit(6200, currentAdaPrice, 15);
  const lockCopperStable = calculateStablecoinLock(3400, 1);
  const lockCocoaPrice = Number((currentAdaPrice * 1.08).toFixed(4));
  const lockCocoa = calculateLockDeposit(4100, lockCocoaPrice, 15);
  const splitCocoa = calculateReleaseSplit(
    4100,
    lockCocoa.totalLockedAda,
    lockCocoaPrice,
    currentAdaPrice,
    1,
    'ADA'
  );

  const lock1 = calculateLockDeposit(500, currentAdaPrice, 15);
  const lock2 = calculateLockDeposit(1200, currentAdaPrice * 1.04, 15);
  const lock3Price = Number((currentAdaPrice * 1.09).toFixed(4));
  const lock3 = calculateLockDeposit(750, lock3Price, 15);
  const split3 = calculateReleaseSplit(
    750,
    lock3.totalLockedAda,
    lock3Price,
    currentAdaPrice,
    1,
    'ADA'
  );
  const lock4 = calculateLockDeposit(320, currentAdaPrice * 0.98, 15);

  const now = Date.now();
  const dayMs = 86_400_000;

  return [
    {
      id: 'ESC-2026-018',
      title: 'Exportación Café Arábiga Lavado 1,000 kg (Colombia → Alemania)',
      description:
        'Compraventa B2B de 1,000 kg de café verde de especialidad (86.5 pts SCA). Despacho CIF Hamburgo con Conocimiento de Embarque verificado on-chain.',
      mode: 'B2B',
      productType: 'TANGIBLE',
      category: 'Granos / Café',
      currency: 'ADA',
      status: 'DELIVERED',
      amountUsd: 6200,
      bufferPercent: 15,
      protocolFeePercent: 1,
      lockPriceUsd: currentAdaPrice,
      lockedAda: lockCoffee.totalLockedAda,
      baseAdaAtLock: lockCoffee.baseAda,
      bufferAdaAtLock: lockCoffee.bufferAda,
      clientAddress: INITIAL_WALLET_ACCOUNTS[0].address,
      clientLabel: 'Hanseatic Roasters GmbH',
      workerAddress: INITIAL_WALLET_ACCOUNTS[1].address,
      workerLabel: 'Cooperativa Cafetalera Andina',
      scriptAddress: PROTOCOL_CONSTANTS.SCRIPT_ADDRESS_PREPROD,
      utxoRef:
        'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90#0',
      createdAt: new Date(now - 6 * dayMs).toISOString(),
      deadlineIso: new Date(now + 14 * dayMs).toISOString(),
      logistics: {
        commodityType: 'Granos / Café',
        quantityLabel: '1,000 kg · Café Arábiga Lavado SCA 86.5',
        incoterm: 'CIF',
        originCountry: 'Colombia',
        destinationCountry: 'Alemania',
        privateOriginAddress:
          'Bodega Zona Franca Puerto de Buenaventura, Muelle 4, Nave 12, Valle del Cauca, Colombia',
        privateDestinationAddress:
          'Speicherstadt Coffee Terminal, Am Sandtorkai 72, 20457 Hamburgo, Alemania',
        encryptedAddressHash:
          'blake2b256:8f4e2a19c7d30b5614e8a9c2f7b1d4e60a3c5f8b2d9e1a4c7f0b3d6e9a2c5f81',
      },
      deliveryUrl: 'ipfs://bafybeih2x5bl7coffee88export90bill22oflading44hamburg',
      deliveryHash: 'sha256:7d3e9a1b5c8f0246a1e3c5b7d9f1a3c5e7b9d1f3a5c7e9b1d3f5a7c9e1b3d5f7',
      deliveredAt: new Date(now - 8 * 3600_000).toISOString(),
      txHashes: {
        lock: 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90',
        deliver: 'c4d5e6f7a8b90123c4d5e6f7a8b90123c4d5e6f7a8b90123c4d5e6f7a8b90123',
      },
      events: [
        {
          id: 'ev-18-1',
          action: 'Lock',
          timestamp: new Date(now - 6 * dayMs).toISOString(),
          actorRole: 'CLIENT',
          actorAddress: INITIAL_WALLET_ACCOUNTS[0].address,
          txHash: 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90',
          note: `Fondeados ${lockCoffee.totalLockedAda.toFixed(2)} ADA ($6,200 USD + 15% colchón) con ruta Colombia → Alemania.`,
          oraclePriceAtAction: currentAdaPrice,
        },
        {
          id: 'ev-18-2',
          action: 'Deliver',
          timestamp: new Date(now - 8 * 3600_000).toISOString(),
          actorRole: 'WORKER',
          actorAddress: INITIAL_WALLET_ACCOUNTS[1].address,
          txHash: 'c4d5e6f7a8b90123c4d5e6f7a8b90123c4d5e6f7a8b90123c4d5e6f7a8b90123',
          note: 'Conocimiento de embarque (B/L) y certificado fitosanitario registrados en el Datum.',
        },
      ],
    },
    {
      id: 'ESC-2026-019',
      title: 'Suministro Lingotes de Cobre 99.99% — 350 kg (Chile → EE. UU.)',
      description:
        'Contrato de suministro de cobre electrolítico grado A fondeado directamente en Stablecoin USDM (paridad 1:1 USD sin colchón de volatilidad).',
      mode: 'B2B',
      productType: 'TANGIBLE',
      category: 'Metales',
      currency: 'USDM',
      status: 'LOCKED',
      amountUsd: 3400,
      bufferPercent: 0,
      protocolFeePercent: 1,
      lockPriceUsd: 1.0,
      lockedAda: lockCopperStable.minUtxoAda,
      lockedTokenAmount: lockCopperStable.totalLockedToken,
      baseAdaAtLock: lockCopperStable.minUtxoAda,
      bufferAdaAtLock: 0,
      clientAddress: INITIAL_WALLET_ACCOUNTS[0].address,
      clientLabel: 'Gulf Coast Metals Corp.',
      workerAddress: INITIAL_WALLET_ACCOUNTS[1].address,
      workerLabel: 'Minera Austral Metales S.A.',
      scriptAddress: PROTOCOL_CONSTANTS.SCRIPT_ADDRESS_PREPROD,
      utxoRef:
        'f9e8d7c6b5a493827160f9e8d7c6b5a493827160f9e8d7c6b5a493827160abcd#0',
      createdAt: new Date(now - 2 * dayMs).toISOString(),
      deadlineIso: new Date(now + 16 * dayMs).toISOString(),
      logistics: {
        commodityType: 'Metales',
        quantityLabel: '350 kg · Cobre Electrolítico Cu 99.99%',
        incoterm: 'FOB',
        originCountry: 'Chile',
        destinationCountry: 'Estados Unidos',
        privateOriginAddress:
          'Terminal Portuario de Antofagasta, Patio Metales Sector B-9, Antofagasta, Chile',
        privateDestinationAddress:
          'Port of Houston Industrial Metals Depot, 111 East Loop North, Houston, TX 77029, EE. UU.',
        encryptedAddressHash:
          'blake2b256:3c9a7e51d2b48f60a1c3e5f7b9d1a3c5e7f9b1d3a5c7e9f1b3d5a7c9e1f3b5d7',
      },
      txHashes: {
        lock: 'f9e8d7c6b5a493827160f9e8d7c6b5a493827160f9e8d7c6b5a493827160abcd',
      },
      events: [
        {
          id: 'ev-19-1',
          action: 'Lock',
          timestamp: new Date(now - 2 * dayMs).toISOString(),
          actorRole: 'CLIENT',
          actorAddress: INITIAL_WALLET_ACCOUNTS[0].address,
          txHash: 'f9e8d7c6b5a493827160f9e8d7c6b5a493827160f9e8d7c6b5a493827160abcd',
          note: `Fondeo directo en Stablecoin: ${lockCopperStable.totalLockedToken.toFixed(2)} USDM ($3,400 + 1% fee) + 2.00 ADA minUTxO.`,
          oraclePriceAtAction: 1.0,
        },
      ],
    },
    {
      id: 'ESC-2026-016',
      title: 'Lote Cacao Fino de Aroma 800 kg (Ecuador → Países Bajos)',
      description:
        'Exportación completada de cacao nacional arriba fermentado con recepción confirmada en Puerto de Róterdam y split de 3 salidas ejecutado.',
      mode: 'B2B',
      productType: 'TANGIBLE',
      category: 'Granos / Café',
      currency: 'ADA',
      status: 'RELEASED',
      amountUsd: 4100,
      bufferPercent: 15,
      protocolFeePercent: 1,
      lockPriceUsd: lockCocoaPrice,
      lockedAda: lockCocoa.totalLockedAda,
      baseAdaAtLock: lockCocoa.baseAda,
      bufferAdaAtLock: lockCocoa.bufferAda,
      clientAddress: INITIAL_WALLET_ACCOUNTS[0].address,
      clientLabel: 'Lowlands Cacao B.V.',
      workerAddress: INITIAL_WALLET_ACCOUNTS[1].address,
      workerLabel: 'Asociación Cacaotera Guayas',
      scriptAddress: PROTOCOL_CONSTANTS.SCRIPT_ADDRESS_PREPROD,
      utxoRef:
        '66778899aabbccddeeff00112233445566778899aabbccddeeff001122334455#0',
      createdAt: new Date(now - 15 * dayMs).toISOString(),
      deadlineIso: new Date(now - 2 * dayMs).toISOString(),
      logistics: {
        commodityType: 'Granos / Café',
        quantityLabel: '800 kg · Cacao Fino de Aroma Grado 1',
        incoterm: 'CIF',
        originCountry: 'Ecuador',
        destinationCountry: 'Países Bajos',
        privateOriginAddress:
          'Puerto Marítimo de Guayaquil, Bodega Agrícola Sur #7, Guayaquil, Ecuador',
        privateDestinationAddress:
          'Port of Rotterdam Cocoa Warehouse, Waalhaven Oostzijde 145, 3087 BM Róterdam, Países Bajos',
        encryptedAddressHash:
          'blake2b256:5a2c8e4b1d9f0736a8c2e5b8d1f4a7c0e3b6d9f2a5c8e1b4d7f0a3c6e9b2d5f8',
      },
      deliveryUrl: 'ipfs://bafybeicocoa800rotterdam99customs77cleared',
      deliveryHash: 'sha256:2a4c6e8b0d2f4a6c8e0b2d4f6a8c0e2b4d6f8a0c2e4b6d8f0a2c4e6b8d0f2a4c',
      deliveredAt: new Date(now - 6 * dayMs).toISOString(),
      settledAt: new Date(now - 5 * dayMs).toISOString(),
      settlement: splitCocoa,
      txHashes: {
        lock: '66778899aabbccddeeff00112233445566778899aabbccddeeff001122334455',
        deliver: '11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff',
        release: 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
      },
      events: [
        {
          id: 'ev-16-1',
          action: 'Lock',
          timestamp: new Date(now - 15 * dayMs).toISOString(),
          actorRole: 'CLIENT',
          actorAddress: INITIAL_WALLET_ACCOUNTS[0].address,
          txHash: '66778899aabbccddeeff00112233445566778899aabbccddeeff001122334455',
          note: `Fondeo inicial de $4,100 USD + 15% colchón (Ecuador → Países Bajos).`,
          oraclePriceAtAction: lockCocoaPrice,
        },
        {
          id: 'ev-16-2',
          action: 'Deliver',
          timestamp: new Date(now - 6 * dayMs).toISOString(),
          actorRole: 'WORKER',
          actorAddress: INITIAL_WALLET_ACCOUNTS[1].address,
          txHash: '11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff',
          note: 'Aduana y recepción portuaria confirmadas en IPFS.',
        },
        {
          id: 'ev-16-3',
          action: 'Release',
          timestamp: new Date(now - 5 * dayMs).toISOString(),
          actorRole: 'CLIENT',
          actorAddress: INITIAL_WALLET_ACCOUNTS[0].address,
          txHash: 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
          note: `Exportador recibió exactamente $4,100.00 USD en ADA pese a caída de -7.4% durante el tránsito marítimo.`,
          oraclePriceAtAction: currentAdaPrice,
        },
      ],
    },
    {
      id: 'ESC-2026-014',
      title: 'Integración Frontend MeshJS + Conector Lace/Eternl',
      description:
        'Implementación del flujo CIP-30, constructor de transacciones de depósito y panel de seguimiento de acuerdos en Preprod.',
      mode: 'P2P',
      productType: 'ELECTRONIC',
      category: 'Desarrollo dApp',
      currency: 'ADA',
      status: 'DELIVERED',
      amountUsd: 500,
      bufferPercent: 15,
      protocolFeePercent: 1,
      lockPriceUsd: currentAdaPrice,
      lockedAda: lock1.totalLockedAda,
      baseAdaAtLock: lock1.baseAda,
      bufferAdaAtLock: lock1.bufferAda,
      clientAddress: INITIAL_WALLET_ACCOUNTS[0].address,
      clientLabel: 'Nexo Labs (Cliente)',
      workerAddress: INITIAL_WALLET_ACCOUNTS[1].address,
      workerLabel: 'Mateo Salgado',
      scriptAddress: PROTOCOL_CONSTANTS.SCRIPT_ADDRESS_PREPROD,
      utxoRef:
        '7c81e4b2d9a03f516c84e2a9b7d0134f56a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1#0',
      createdAt: new Date(now - 3 * dayMs).toISOString(),
      deadlineIso: new Date(now + 4 * dayMs).toISOString(),
      deliveryUrl: 'https://github.com/ada-escrow/frontend-meshjs/releases/tag/v1.0-rc1',
      deliveryHash: 'sha256:4f9b2c8e17a3d605f8c1e4a9b2d705c83e1f4a6b9d2c5e8f1a4b7c0d3e6f9a2b',
      deliveredAt: new Date(now - 6 * 3600_000).toISOString(),
      txHashes: {
        lock: '7c81e4b2d9a03f516c84e2a9b7d0134f56a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1',
        deliver: '3a9f6d2e8b14c705a2e8f1d4c6b903a5e7d2f4c8b1a6e9d0c3f5a7b2d4e6f8a0',
      },
      events: [
        {
          id: 'ev-14-1',
          action: 'Lock',
          timestamp: new Date(now - 3 * dayMs).toISOString(),
          actorRole: 'CLIENT',
          actorAddress: INITIAL_WALLET_ACCOUNTS[0].address,
          txHash: '7c81e4b2d9a03f516c84e2a9b7d0134f56a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1',
          note: `Fondeados ${lock1.totalLockedAda.toFixed(2)} ADA ($500 USD + 15% colchón) en validador Aiken.`,
          oraclePriceAtAction: currentAdaPrice,
        },
        {
          id: 'ev-14-2',
          action: 'Deliver',
          timestamp: new Date(now - 6 * 3600_000).toISOString(),
          actorRole: 'WORKER',
          actorAddress: INITIAL_WALLET_ACCOUNTS[1].address,
          txHash: '3a9f6d2e8b14c705a2e8f1d4c6b903a5e7d2f4c8b1a6e9d0c3f5a7b2d4e6f8a0',
          note: 'Entrega registrada on-chain con hash SHA-256 verificado en el Datum.',
        },
      ],
    },
    {
      id: 'ESC-2026-015',
      title: 'Auditoría Validador Plutus V3 y Tests de Estrés',
      description:
        'Revisión formal del validador ada_escrow.ak, validación del Reference Input de oráculo y optimización de ExUnits.',
      mode: 'B2B',
      productType: 'ELECTRONIC',
      category: 'Smart Contracts',
      currency: 'ADA',
      status: 'LOCKED',
      amountUsd: 1200,
      bufferPercent: 15,
      protocolFeePercent: 1,
      lockPriceUsd: Number((currentAdaPrice * 1.04).toFixed(4)),
      lockedAda: lock2.totalLockedAda,
      baseAdaAtLock: lock2.baseAda,
      bufferAdaAtLock: lock2.bufferAda,
      clientAddress: INITIAL_WALLET_ACCOUNTS[0].address,
      clientLabel: 'Andes Fintech S.A.',
      workerAddress: INITIAL_WALLET_ACCOUNTS[1].address,
      workerLabel: 'Camila Navarro',
      scriptAddress: PROTOCOL_CONSTANTS.SCRIPT_ADDRESS_PREPROD,
      utxoRef:
        'e2f4a6b8c0d1e3f5a7b9c1d3e5f7a9b1c3d5e7f9a1b3c5d7e9f1a3b5c7d9e1f3#0',
      createdAt: new Date(now - 2 * dayMs).toISOString(),
      deadlineIso: new Date(now + 8 * dayMs).toISOString(),
      txHashes: {
        lock: 'e2f4a6b8c0d1e3f5a7b9c1d3e5f7a9b1c3d5e7f9a1b3c5d7e9f1a3b5c7d9e1f3',
      },
      events: [
        {
          id: 'ev-15-1',
          action: 'Lock',
          timestamp: new Date(now - 2 * dayMs).toISOString(),
          actorRole: 'CLIENT',
          actorAddress: INITIAL_WALLET_ACCOUNTS[0].address,
          txHash: 'e2f4a6b8c0d1e3f5a7b9c1d3e5f7a9b1c3d5e7f9a1b3c5d7e9f1a3b5c7d9e1f3',
          note: `Fondeados ${lock2.totalLockedAda.toFixed(2)} ADA ($1,200 USD + 15% colchón). En espera de entrega.`,
          oraclePriceAtAction: Number((currentAdaPrice * 1.04).toFixed(4)),
        },
      ],
    },
    {
      id: 'ESC-2026-011',
      title: 'Implementación Feed Oráculo Charli3 / Orcfax en Preprod',
      description:
        'Conexión del Reference Input CIP-31 con validación de frescura temporal de 5 minutos y pruebas automatizadas en Yaci.',
      mode: 'B2C',
      productType: 'ELECTRONIC',
      category: 'Seguridad & Oráculos',
      currency: 'ADA',
      status: 'RELEASED',
      amountUsd: 750,
      bufferPercent: 15,
      protocolFeePercent: 1,
      lockPriceUsd: lock3Price,
      lockedAda: lock3.totalLockedAda,
      baseAdaAtLock: lock3.baseAda,
      bufferAdaAtLock: lock3.bufferAda,
      clientAddress: INITIAL_WALLET_ACCOUNTS[0].address,
      clientLabel: 'Nexo Labs (Cliente)',
      workerAddress: INITIAL_WALLET_ACCOUNTS[1].address,
      workerLabel: 'Andrés Castellanos',
      scriptAddress: PROTOCOL_CONSTANTS.SCRIPT_ADDRESS_PREPROD,
      utxoRef:
        '91a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f80#0',
      createdAt: new Date(now - 9 * dayMs).toISOString(),
      deadlineIso: new Date(now - 1 * dayMs).toISOString(),
      deliveryUrl: 'ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi',
      deliveryHash: 'sha256:9c2e8a1b5f407d63a1e9c4b8d2f507a3c6e8b1d4f7a0c3e6b9d2f5a8c1e4b7d0',
      deliveredAt: new Date(now - 5 * dayMs).toISOString(),
      settledAt: new Date(now - 4 * dayMs).toISOString(),
      settlement: split3,
      txHashes: {
        lock: '91a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f80',
        deliver: '5f6e7d8c9b0a1f2e3d4c5b6a7f8e9d0c1b2a3f4e5d6c7b8a9f0e1d2c3b4a5f6e',
        release: 'b8d4c2a0f9e7d5c3b1a9f7e5d3c1b9a7f5e3d1c9b7a5f3e1d9c7b5a3f1e9d7c5',
      },
      events: [
        {
          id: 'ev-11-1',
          action: 'Lock',
          timestamp: new Date(now - 9 * dayMs).toISOString(),
          actorRole: 'CLIENT',
          actorAddress: INITIAL_WALLET_ACCOUNTS[0].address,
          txHash: '91a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f80',
          note: `Fondeo inicial a $${lock3Price.toFixed(4)} USD/ADA.`,
          oraclePriceAtAction: lock3Price,
        },
        {
          id: 'ev-11-2',
          action: 'Deliver',
          timestamp: new Date(now - 5 * dayMs).toISOString(),
          actorRole: 'WORKER',
          actorAddress: INITIAL_WALLET_ACCOUNTS[1].address,
          txHash: '5f6e7d8c9b0a1f2e3d4c5b6a7f8e9d0c1b2a3f4e5d6c7b8a9f0e1d2c3b4a5f6e',
          note: 'Entregable publicado en IPFS con prueba hash en Datum.',
        },
        {
          id: 'ev-11-3',
          action: 'Release',
          timestamp: new Date(now - 4 * dayMs).toISOString(),
          actorRole: 'CLIENT',
          actorAddress: INITIAL_WALLET_ACCOUNTS[0].address,
          txHash: 'b8d4c2a0f9e7d5c3b1a9f7e5d3c1b9a7f5e3d1c9b7a5f3e1d9c7b5a3f1e9d7c5',
          note: `Split atómico de 3 salidas ejecutado tras caída de ADA (-8.3%): trabajador recibió exactamente $750.00 USD.`,
          oraclePriceAtAction: currentAdaPrice,
        },
      ],
    },
    {
      id: 'ESC-2026-009',
      title: 'Diseño de Identidad Visual para Pool SPO',
      description:
        'Contrato con deadline vencido sin entrega registrada: listo para probar el Redeemer Refund usando validity_range nativo en Aiken.',
      mode: 'P2P',
      productType: 'ELECTRONIC',
      category: 'Diseño & Branding',
      currency: 'ADA',
      status: 'LOCKED',
      amountUsd: 320,
      bufferPercent: 15,
      protocolFeePercent: 1,
      lockPriceUsd: Number((currentAdaPrice * 0.98).toFixed(4)),
      lockedAda: lock4.totalLockedAda,
      baseAdaAtLock: lock4.baseAda,
      bufferAdaAtLock: lock4.bufferAda,
      clientAddress: INITIAL_WALLET_ACCOUNTS[0].address,
      clientLabel: 'Nexo Labs (Cliente)',
      workerAddress: INITIAL_WALLET_ACCOUNTS[1].address,
      workerLabel: 'Estudio Sur',
      scriptAddress: PROTOCOL_CONSTANTS.SCRIPT_ADDRESS_PREPROD,
      utxoRef:
        '44c3b2a1908f7e6d5c4b3a29180f7e6d5c4b3a29180f7e6d5c4b3a29180f7e6d#0',
      createdAt: new Date(now - 12 * dayMs).toISOString(),
      deadlineIso: new Date(now - 2 * dayMs).toISOString(), // Expired for testing Refund!
      txHashes: {
        lock: '44c3b2a1908f7e6d5c4b3a29180f7e6d5c4b3a29180f7e6d5c4b3a29180f7e6d',
      },
      events: [
        {
          id: 'ev-09-1',
          action: 'Lock',
          timestamp: new Date(now - 12 * dayMs).toISOString(),
          actorRole: 'CLIENT',
          actorAddress: INITIAL_WALLET_ACCOUNTS[0].address,
          txHash: '44c3b2a1908f7e6d5c4b3a29180f7e6d5c4b3a29180f7e6d5c4b3a29180f7e6d',
          note: `Fondeado con ${lock4.totalLockedAda.toFixed(2)} ADA. Deadline expirado: elegible para Refund.`,
          oraclePriceAtAction: Number((currentAdaPrice * 0.98).toFixed(4)),
        },
      ],
    },
  ];
}

export const INITIAL_WALLET_HISTORY: WalletTxHistoryItem[] = [
  {
    id: 'hist-1',
    txHash: 'b8d4c2a0f9e7d5c3b1a9f7e5d3c1b9a7f5e3d1c9b7a5f3e1d9c7b5a3f1e9d7c5',
    action: 'Release',
    agreementId: 'ESC-2026-011',
    agreementTitle: 'Implementación Feed Oráculo Charli3 / Orcfax',
    amountDeltaAda: 62.4,
    timestamp: new Date(Date.now() - 4 * 86_400_000).toISOString(),
    role: 'CLIENT',
    network: 'Preprod Testnet',
  },
  {
    id: 'hist-2',
    txHash: '3a9f6d2e8b14c705a2e8f1d4c6b903a5e7d2f4c8b1a6e9d0c3f5a7b2d4e6f8a0',
    action: 'Deliver',
    agreementId: 'ESC-2026-014',
    agreementTitle: 'Integración Frontend MeshJS + Conector Lace/Eternl',
    amountDeltaAda: -0.19,
    timestamp: new Date(Date.now() - 6 * 3600_000).toISOString(),
    role: 'WORKER',
    network: 'Preprod Testnet',
  },
  {
    id: 'hist-3',
    txHash: '7c81e4b2d9a03f516c84e2a9b7d0134f56a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1',
    action: 'Lock',
    agreementId: 'ESC-2026-014',
    agreementTitle: 'Integración Frontend MeshJS + Conector Lace/Eternl',
    amountDeltaAda: -840.64,
    timestamp: new Date(Date.now() - 3 * 86_400_000).toISOString(),
    role: 'CLIENT',
    network: 'Preprod Testnet',
  },
];

export interface ProductionPhase {
  id: string;
  phaseNumber: string;
  stream: 'On-chain (Aiken)' | 'Off-chain (MeshJS + Oráculo)' | 'Frontend & Plugin CIP-30' | 'Auditoría & Mainnet';
  title: string;
  duration: string;
  status: 'Completado' | 'En Preprod' | 'Próximo';
  owner: string;
  deliverables: string[];
  verificationMilestone: string;
}

export const PRODUCTION_ROADMAP: ProductionPhase[] = [
  {
    id: 'phase-1',
    phaseNumber: '01',
    stream: 'On-chain (Aiken)',
    title: 'Validador Plutus V3, Datum/Redeemer y Tests Unitarios',
    duration: 'Semanas 1–2',
    status: 'Completado',
    owner: 'Equipo On-chain (Aiken)',
    deliverables: [
      'Definición de EscrowDatum inline y Redeemers tipados (Deliver, Release, Refund)',
      'Lógica de split obligatorio de 3 salidas (Trabajador 100% USD, Protocolo 1%, Remanente Cliente)',
      'Validación de Reference Input CIP-31 del Oráculo y vencimiento con validity_range',
      'Suite aiken check cubriendo caídas de precio (-12%), subidas (+25%) y expiración',
    ],
    verificationMilestone: '100% tests unitarios aprobados en Aiken v1.1.7 / Plutus V3',
  },
  {
    id: 'phase-2',
    phaseNumber: '02',
    stream: 'Off-chain (MeshJS + Oráculo)',
    title: 'Servicio de Oráculo ADA/USD, Tx Builders y Yaci DevKit',
    duration: 'Semanas 3–4',
    status: 'Completado',
    owner: 'Equipo Off-chain (TypeScript / MeshJS)',
    deliverables: [
      'Agregador de precio ADA/USD con publicación firmada en Reference Input',
      'Constructores MeshTxBuilder: buildLockTx, buildDeliverTx, buildReleaseTx y buildRefundTx',
      'Manejo determinista de colateral Plutus, cambio mínimo (minUTxO) y ExUnits',
      'Tests de integración end-to-end contra Yaci DevKit y red Cardano Preprod',
    ],
    verificationMilestone: 'Transacciones Lock/Deliver/Release/Refund confirmadas en Preprod',
  },
  {
    id: 'phase-3',
    phaseNumber: '03',
    stream: 'Frontend & Plugin CIP-30',
    title: 'Marketplace P2P/B2B/B2C, Simulador de Volatilidad y Extensión Wallet',
    duration: 'Semanas 5–6',
    status: 'En Preprod',
    owner: 'Equipo Frontend & UX Web3',
    deliverables: [
      'Conexión CIP-30 nativa (Lace/Eternl) + Extensión de navegador ADA Escrow estilo MetaMask',
      'Formulario de creación de acuerdo con simulador de volatilidad ADA/USD en vivo',
      'Dashboard multi-rol con trazabilidad de eventos y vista de liquidación con links a Cardanoscan',
      'Directorio Marketplace P2P, B2B y B2C con contratación directa protegida en escrow',
    ],
    verificationMilestone: 'Flujo completo verificable por jurado en Preprod Testnet',
  },
  {
    id: 'phase-4',
    phaseNumber: '04',
    stream: 'Auditoría & Mainnet',
    title: 'Auditoría Externa, Oráculos Descentralizados y Lanzamiento Mainnet',
    duration: 'Semanas 7–8',
    status: 'Próximo',
    owner: 'Seguridad & Gobernanza',
    deliverables: [
      'Integración en producción con feeds descentralizados Charli3 y Orcfax en Mainnet',
      'Auditoría independiente del validador Aiken y revisión de vectores de ataque de doble satisfacción',
      'Empaquetado Chrome Web Store / Firefox Add-ons del plugin de navegador ADA Escrow',
      'Habilitación de resolución de disputas opcional (árbitro multisig 2-de-3) para contratos B2B',
    ],
    verificationMilestone: 'Despliegue auditado en Cardano Mainnet con fee fijo del 1%',
  },
];
