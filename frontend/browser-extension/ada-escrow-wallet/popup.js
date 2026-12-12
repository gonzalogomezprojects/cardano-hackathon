const ADA_ICON_URL =
  'https://s3.coinmarketcap.com/static-gravity/image/4aec70f6f1254e4f89650cc68ae49f3c.png';
const ADA_ICON_FALLBACK =
  'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQC_UgNMegUrjGo8MMqhraKv5_ud-dHZC6eo3WIpts0rQ&s=10';

let currentState = null;
let activeTab = 'assets';
let showCbor = false;
let copiedTimeout = null;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function createAdaImg(small = false) {
  const img = document.createElement('img');
  img.src = ADA_ICON_URL;
  img.alt = 'ADA';
  img.referrerPolicy = 'no-referrer';
  img.className = small ? 'ada-coin-sm' : 'ada-coin';
  img.onerror = () => {
    if (img.src !== ADA_ICON_FALLBACK) img.src = ADA_ICON_FALLBACK;
  };
  return img;
}

function shorten(str, start = 12, end = 6) {
  if (!str || str.length <= start + end + 3) return str || '';
  return `${str.slice(0, start)}…${str.slice(-end)}`;
}

function fmtAda(n, dec = 2) {
  return `${Number(n || 0).toLocaleString('en-US', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  })} ₳`;
}

function fmtUsd(n, dec = 2) {
  return `$${Number(n || 0).toLocaleString('en-US', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  })}`;
}

function sendPopupMsg(payload) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ source: 'ADA_ESCROW_POPUP', ...payload }, (res) => {
      resolve(res || {});
    });
  });
}

function renderSignatureView(container, state) {
  const tx = state.pendingSignature;
  const activeAccount =
    state.accounts.find((a) => a.role === state.activeRole) || state.accounts[0];
  const roleMismatch = tx.requiredRole && tx.requiredRole !== state.activeRole;
  const reqRoleLabel =
    tx.requiredRole === 'CLIENT'
      ? 'Cuenta Cliente'
      : tx.requiredRole === 'WORKER'
        ? 'Cuenta Trabajador'
        : 'Tesorería';

  const header = el('div', 'sig-header');
  header.appendChild(
    el('p', 'accent-label', `Solicitud de firma CIP-30 · Redeemer ${tx.action}`)
  );
  header.appendChild(el('h2', 'sig-title', tx.title));
  header.appendChild(el('p', 'sig-summary', tx.summary));
  header.appendChild(el('p', 'sig-origin', `Origen: ${tx.origin || 'ADA Escrow dApp'}`));
  container.appendChild(header);

  const body = el('div', 'scroll-body');

  if (roleMismatch) {
    const warn = el('div', 'warning-box');
    warn.appendChild(
      el('p', 'warning-title', `Esta firma requiere la clave pública de ${reqRoleLabel}.`)
    );
    warn.appendChild(
      el(
        'p',
        'warning-text',
        `Actualmente estás en ${activeAccount.name}. Cambia de cuenta para firmar en Aiken.`
      )
    );
    const switchBtn = el('button', 'btn-sm dark', `Cambiar a ${reqRoleLabel}`);
    switchBtn.style.marginTop = '8px';
    switchBtn.onclick = async () => {
      const res = await sendPopupMsg({ type: 'POPUP_SWITCH_ROLE', role: tx.requiredRole });
      if (res.state) {
        currentState = res.state;
        render();
      }
    };
    warn.appendChild(switchBtn);
    body.appendChild(warn);
  }

  // Metadata KV list
  const kv = el('div', 'kv-list');
  const rows = [
    [
      'Cuenta firmante',
      `${
        activeAccount.role === 'CLIENT'
          ? 'Cliente'
          : activeAccount.role === 'WORKER'
            ? 'Trabajador'
            : 'Tesorería'
      } (${shorten(activeAccount.address, 8, 5)})`,
      false,
    ],
    ['Oráculo Reference Input', `1 ADA = ${fmtUsd(tx.oraclePriceUsd, 4)}`, true],
    ['Validity Range', tx.validityRangeLabel || 'Preprod', false],
    ['Fee de red estimado', fmtAda(tx.networkFeeAda, 2), false],
  ];

  rows.forEach(([k, v, withAda]) => {
    const row = el('div', 'kv-row');
    row.appendChild(el('span', 'kv-k', k));
    const valEl = el('span', 'kv-v');
    if (withAda) valEl.appendChild(createAdaImg(true));
    valEl.appendChild(document.createTextNode(v));
    row.appendChild(valEl);
    kv.appendChild(row);
  });
  body.appendChild(kv);

  // Outputs
  const outputs = Array.isArray(tx.outputs) ? tx.outputs : [];
  body.appendChild(el('p', 'section-caption', `Salidas UTxO verificadas (${outputs.length})`));
  const outputsBox = el('div', 'outputs-box');
  outputs.forEach((out) => {
    const row = el('div', 'output-row');
    const left = el('div');
    left.appendChild(el('p', 'output-label', out.label));
    left.appendChild(el('p', 'output-addr', shorten(out.address, 11, 6)));

    const right = el('div', 'output-amount');
    if (out.tokenTicker && out.tokenAmount !== undefined) {
      const tok = el('p', null, `${Number(out.tokenAmount).toFixed(2)} ${out.tokenTicker}`);
      tok.style.color = '#008a05';
      right.appendChild(tok);
      if (out.amountAda > 0) {
        right.appendChild(el('p', 'output-sub', `+ ${fmtAda(out.amountAda, 2)} minUTxO`));
      }
    } else {
      const amt = el('p');
      amt.style.display = 'inline-flex';
      amt.style.alignItems = 'center';
      amt.style.gap = '4px';
      amt.appendChild(createAdaImg(true));
      amt.appendChild(document.createTextNode(fmtAda(out.amountAda, 2)));
      right.appendChild(amt);
      if (out.usdEquivalent !== undefined) {
        right.appendChild(el('p', 'output-sub', `≈ ${fmtUsd(out.usdEquivalent, 2)}`));
      }
    }

    row.appendChild(left);
    row.appendChild(right);
    outputsBox.appendChild(row);
  });
  body.appendChild(outputsBox);

  // Datum & CBOR inspector
  const toggleBtn = el(
    'button',
    'cbor-toggle',
    showCbor ? 'Ocultar Plutus Datum y CBOR ▲' : 'Inspeccionar Plutus Datum y CBOR ▼'
  );
  toggleBtn.onclick = () => {
    showCbor = !showCbor;
    render();
  };
  body.appendChild(toggleBtn);

  if (showCbor) {
    const panel = el('div', 'cbor-panel');
    panel.appendChild(el('p', null, 'Inline Datum (Plutus Data JSON):'));
    panel.appendChild(el('pre', null, JSON.stringify(tx.datumJson || {}, null, 2)));
    panel.appendChild(el('p', null, 'Tx CBOR Hex:'));
    panel.appendChild(el('p', null, tx.cborPreviewHex || '84a40081...'));
    body.appendChild(panel);
  }

  container.appendChild(body);

  // Footer actions
  const footer = el('div', 'sig-footer');
  const rejectBtn = el('button', 'btn-outline', 'Rechazar');
  rejectBtn.onclick = async () => {
    rejectBtn.disabled = true;
    await sendPopupMsg({ type: 'POPUP_RESOLVE_SIGNATURE', approved: false });
    window.close();
  };

  const approveBtn = el('button', 'btn-primary', 'Firmar y Enviar');
  approveBtn.disabled = Boolean(roleMismatch);
  approveBtn.onclick = async () => {
    approveBtn.disabled = true;
    approveBtn.textContent = 'Firmando…';
    await sendPopupMsg({ type: 'POPUP_RESOLVE_SIGNATURE', approved: true });
    window.close();
  };

  footer.appendChild(rejectBtn);
  footer.appendChild(approveBtn);
  container.appendChild(footer);
}

function renderNormalWalletView(container, state) {
  const activeAccount =
    state.accounts.find((a) => a.role === state.activeRole) || state.accounts[0];

  // Top Summary
  const summary = el('div', 'summary');
  if (!state.isConnected) {
    summary.appendChild(el('p', 'sig-title', 'Conecta tu wallet de Cardano Preprod'));
    summary.appendChild(
      el(
        'p',
        'sig-summary',
        'Activa la extensión ADA Escrow Wallet para recibir solicitudes CIP-30 directamente desde el sitio web.'
      )
    );
    const connectBtn = el('button', 'btn-primary', 'Activar Plugin ADA Escrow');
    connectBtn.style.marginTop = '12px';
    connectBtn.onclick = async () => {
      const res = await sendPopupMsg({ type: 'POPUP_CONNECT' });
      if (res.state) {
        currentState = res.state;
        render();
      }
    };
    summary.appendChild(connectBtn);
  } else {
    const topRow = el('div', 'summary-row');
    const left = el('div');
    left.appendChild(el('p', 'accent-label', activeAccount.name));
    const copyBtn = el('button', 'addr-btn', shorten(activeAccount.address, 14, 8));
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(activeAccount.address);
        copyBtn.textContent = 'Dirección copiada ✓';
        clearTimeout(copiedTimeout);
        copiedTimeout = setTimeout(() => {
          copyBtn.textContent = shorten(activeAccount.address, 14, 8);
        }, 1600);
      } catch {
        // Ignore clipboard errors
      }
    };
    left.appendChild(copyBtn);

    const discBtn = el('button', 'link-btn', 'Desconectar');
    discBtn.onclick = async () => {
      const res = await sendPopupMsg({ type: 'POPUP_DISCONNECT' });
      if (res.state) {
        currentState = res.state;
        render();
      }
    };

    topRow.appendChild(left);
    topRow.appendChild(discBtn);
    summary.appendChild(topRow);

    const balRow = el('div', 'balance-row');
    const balLeft = el('div');
    const adaLine = el('div', 'balance-ada');
    adaLine.appendChild(createAdaImg(false));
    adaLine.appendChild(document.createTextNode(fmtAda(activeAccount.balanceAda, 2)));
    balLeft.appendChild(adaLine);
    balLeft.appendChild(
      el(
        'p',
        'balance-usd',
        `≈ ${fmtUsd(activeAccount.balanceAda * (state.oraclePriceUsd || 0.684), 2)}`
      )
    );

    const faucetBtn = el('button', 'faucet-btn', '+ Faucet tADA/USDM');
    faucetBtn.onclick = async () => {
      const res = await sendPopupMsg({ type: 'POPUP_FAUCET' });
      if (res.state) {
        currentState = res.state;
        render();
      }
    };

    balRow.appendChild(balLeft);
    balRow.appendChild(faucetBtn);
    summary.appendChild(balRow);

    // Stablecoins row
    const stGrid = el('div', 'stable-grid');
    [
      ['USDM', activeAccount.stablecoins?.USDM || 0, true],
      ['USDA', activeAccount.stablecoins?.USDA || 0, false],
      ['USDCx', activeAccount.stablecoins?.USDCx || 0, false],
    ].forEach(([ticker, amt, isGreen]) => {
      const col = el('div');
      col.appendChild(el('p', 'stable-label', ticker));
      col.appendChild(
        el('p', isGreen ? 'stable-val green' : 'stable-val', `$${Number(amt).toLocaleString('en-US')}`)
      );
      stGrid.appendChild(col);
    });
    summary.appendChild(stGrid);
  }
  container.appendChild(summary);

  // Tabs
  const tabs = el('div', 'tabs');
  const agreements = Array.isArray(state.agreements) ? state.agreements : [];
  [
    ['assets', 'Cuentas'],
    ['contracts', `Contratos (${agreements.length})`],
    ['activity', 'Actividad'],
  ].forEach(([id, label]) => {
    const btn = el('button', activeTab === id ? 'tab active' : 'tab', label);
    btn.onclick = () => {
      activeTab = id;
      render();
    };
    tabs.appendChild(btn);
  });
  container.appendChild(tabs);

  // Body
  const body = el('div', 'scroll-body');

  if (activeTab === 'assets') {
    body.appendChild(
      el('p', 'section-caption', 'Cambiar rol de firma (simulador multi-actor Preprod)')
    );
    const stack = el('div', 'card-stack');
    state.accounts.forEach((acc) => {
      const card = el(
        'button',
        acc.role === state.activeRole ? 'account-card selected' : 'account-card'
      );
      const top = el('div', 'account-top');
      top.appendChild(el('span', 'account-name', acc.name));
      const bal = el('span', 'account-bal');
      bal.appendChild(createAdaImg(true));
      bal.appendChild(document.createTextNode(fmtAda(acc.balanceAda, 2)));
      top.appendChild(bal);
      card.appendChild(top);
      card.appendChild(el('p', 'account-sub', acc.subtitle));
      card.appendChild(el('p', 'account-addr', shorten(acc.address, 14, 7)));

      card.onclick = async () => {
        const res = await sendPopupMsg({ type: 'POPUP_SWITCH_ROLE', role: acc.role });
        if (res.state) {
          currentState = res.state;
          render();
        }
      };
      stack.appendChild(card);
    });
    body.appendChild(stack);
  }

  if (activeTab === 'contracts') {
    if (agreements.length === 0) {
      body.appendChild(
        el(
          'p',
          'empty-state',
          'Abre la aplicación web ADA Escrow para sincronizar tus acuerdos activos con esta extensión.'
        )
      );
    } else {
      const stack = el('div', 'card-stack');
      agreements.forEach((ag) => {
        const card = el('div', 'contract-card');
        card.appendChild(el('p', 'contract-meta', `${ag.id} · ${ag.mode} · ${ag.status}`));
        card.appendChild(el('p', 'contract-title', ag.title));

        const actions = el('div', 'contract-actions');
        const isExpired = new Date(ag.deadlineIso).getTime() < Date.now();
        if (ag.status === 'LOCKED' && !isExpired) {
          const btn = el('button', 'btn-sm dark', 'Registrar Entrega');
          btn.onclick = () =>
            sendPopupMsg({ type: 'POPUP_QUICK_ACTION', agreementId: ag.id, action: 'Deliver' });
          actions.appendChild(btn);
        } else if (ag.status === 'DELIVERED') {
          const btn = el('button', 'btn-sm blue', 'Aprobar Release');
          btn.onclick = () =>
            sendPopupMsg({ type: 'POPUP_QUICK_ACTION', agreementId: ag.id, action: 'Release' });
          actions.appendChild(btn);
        } else if (ag.status === 'LOCKED' && isExpired) {
          const btn = el('button', 'btn-sm red', 'Ejecutar Refund');
          btn.onclick = () =>
            sendPopupMsg({ type: 'POPUP_QUICK_ACTION', agreementId: ag.id, action: 'Refund' });
          actions.appendChild(btn);
        }
        if (actions.childNodes.length > 0) card.appendChild(actions);
        stack.appendChild(card);
      });
      body.appendChild(stack);
    }
  }

  if (activeTab === 'activity') {
    const history = Array.isArray(state.txHistory) ? state.txHistory : [];
    if (history.length === 0) {
      body.appendChild(
        el('p', 'empty-state', 'Aún no hay transacciones firmadas en esta sesión.')
      );
    } else {
      const stack = el('div', 'card-stack');
      history.slice(0, 15).forEach((item) => {
        const card = el('div', 'contract-card');
        const top = el('div', 'account-top');
        top.appendChild(
          el('span', 'account-name', `${item.action}${item.agreementId ? ` · ${item.agreementId}` : ''}`)
        );
        const amountText =
          item.currency && item.currency !== 'ADA' && item.amountDeltaToken !== undefined
            ? `${item.amountDeltaToken >= 0 ? '+' : ''}${Number(item.amountDeltaToken).toFixed(2)} ${item.currency}`
            : `${item.amountDeltaAda >= 0 ? '+' : ''}${fmtAda(item.amountDeltaAda, 2)}`;
        top.appendChild(el('span', 'account-bal', amountText));
        card.appendChild(top);
        card.appendChild(el('p', 'account-addr', shorten(item.txHash, 12, 8)));
        stack.appendChild(card);
      });
      body.appendChild(stack);
    }
  }

  container.appendChild(body);
}

function render() {
  const root = document.getElementById('content');
  if (!root || !currentState) return;
  root.replaceChildren();

  if (currentState.pendingSignature) {
    renderSignatureView(root, currentState);
  } else {
    renderNormalWalletView(root, currentState);
  }
}

async function init() {
  const res = await sendPopupMsg({ type: 'POPUP_GET_STATE' });
  currentState = res.state;
  render();
}

init();
