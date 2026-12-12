# ADA Escrow Wallet — Extensión de Navegador (CIP-30 · Cardano Preprod)

Extensión Manifest V3 para Chrome, Brave, Edge y Arc que expone el proveedor `window.cardano.adaEscrow` y permite firmar acuerdos (`Lock`, `Deliver`, `Release`, `Refund`) mediante ventanas emergentes de aprobación, al igual que MetaMask o Lace.

## Instalación local (Modo desarrollador)

1. Descomprime `ada-escrow-wallet-extension.zip` en una carpeta local.
2. Abre `chrome://extensions` (o `brave://extensions` / `edge://extensions`) y activa **Modo desarrollador**.
3. Pulsa **Cargar descomprimida (Load unpacked)** y selecciona la carpeta descomprimida.

## Publicación en Chrome Web Store (instalación en 1 clic)

El archivo `public/ada-escrow-wallet-extension.zip` ya está empaquetado con `manifest.json` en la raíz, únicamente con archivos de ejecución y con permisos mínimos (`storage` + `content_scripts` acotados):

1. Abre el [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) y sube `ada-escrow-wallet-extension.zip`.
2. Si publicas la dApp en un dominio personalizado (por ejemplo `https://app.tudominio.com/*`), agrégalo en `content_scripts.matches` y `web_accessible_resources.matches` dentro de `manifest.json` antes de subir.
3. En la sección **Privacidad** de Google, pega la URL pública de la política de privacidad de tu plataforma (`?section=wallet&view=privacy`) y justifica el permiso `storage` (persistencia local del estado de cuentas y firma pendiente en `chrome.storage.local`).
4. Una vez aprobada, copia el **ID de 32 caracteres** asignado por Google y configúralo en el módulo **ADA Escrow Wallet** (o en la variable `VITE_ADA_ESCROW_CWS_ID`) para activar el botón directo **Añadir a Chrome**.
