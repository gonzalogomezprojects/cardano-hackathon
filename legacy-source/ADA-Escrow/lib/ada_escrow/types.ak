use aiken/crypto.{VerificationKeyHash}

/// Fee del protocolo: 1% = 100 basis points (vs 10-20% en plataformas Web2)
pub const protocol_fee_bps: Int = 100

/// Máxima antigüedad permitida del precio del oráculo: 5 minutos (300_000 ms)
pub const oracle_max_age_ms: Int = 300_000

pub type EscrowState {
  /// Fondeado con ADA equivalente al acuerdo en USD + colchón del 15%
  Locked
  /// El trabajador envió prueba criptográfica de entrega (SHA-256 / CID)
  Delivered { delivery_hash: ByteArray }
}

pub type EscrowDatum {
  /// Clave pública del cliente (fondeador y aprobador)
  client: VerificationKeyHash,
  /// Clave pública del trabajador / proveedor
  worker: VerificationKeyHash,
  /// Monto pactado en centavos de dólar (ej. $500.00 USD = 50_000)
  amount_usd_cents: Int,
  /// Fecha límite en milisegundos POSIX para habilitar Refund nativo
  deadline_posix: Int,
  /// Estado actual dentro del circuito
  state: EscrowState,
}

pub type EscrowRedeemer {
  /// Paso 2: Trabajador registra la entrega on-chain
  Deliver { delivery_hash: ByteArray }
  /// Paso 3: Cliente aprueba y dispara el split de 3 salidas vía Oráculo
  Release
  /// Paso 4: Cliente recupera el 100% de sus ADA vencido el deadline
  Refund
}

/// Datum estándar del Reference Input publicado por el Oráculo ADA/USD
pub type OraclePriceDatum {
  /// Precio ADA/USD escalado por 1_000_000 (ej. $0.6840 USD = 684_000)
  price_usd_micros: Int,
  /// Timestamp POSIX en ms cuando el oráculo firmó la cotización
  updated_at_posix: Int,
}
