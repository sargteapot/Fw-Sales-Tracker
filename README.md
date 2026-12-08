# FW Sales Tracker — Falcon Blue business edition

Offline Android sales and inventory app for any product or service. Version 0.3.0. No real records or catalogue items are seeded. Clean start, with optional publishing royalties. Application ID nz.co.fordwalls.salestracker.

## Features
- Catalogue: product/service name, category, SKU, default price, optional stock tracking.
- Multi-item orders: historical line description and tracking flags, per-item price and quantity, customer, source, shipping, cumulative payment, payment method/reference, fulfilment and dispatch status.
- Inventory: reserve on open physical orders, deduct on dispatch/completion, external fulfilment and untracked items excluded. Receipts/restock movements, giveaways and adjustments. Negative stock is flagged.
- Business identity settings and optional royalties module (payouts by currency).
- Payment receipt preview for orders with received money, native PDF saved through Android document picker and shareable plain text. Receipt references derive from stable order IDs. A receipt acknowledges cumulative payment and is not a GST tax invoice; it is not a locked transaction snapshot. No individual payment-event history yet.
- Atomic JSON storage, validated schema upgrades and portable import/export, previous recovery copy. V1 book ledgers upgrade to generic schema V2 without discarding records. No Internet permission or automatic cloud sync.

## Build
Java 17, Gradle 8.9, Android SDK 35; run gradle :app:assembleDebug. GitHub Actions runs syntax/model tests and uploads debug APK. Debug signing on ephemeral runners is unstable; do not enter irreplaceable data without exporting backups. Configure repository secrets FW_KEYSTORE_BASE64, FW_KEYSTORE_PASSWORD, FW_KEY_ALIAS, FW_KEY_PASSWORD for stable release signing; never commit signing material. Back up before upgrading.

## Handover
Native shell in app/src/main/java/nz/co/fordwalls/salestracker/MainActivity.java; bundled UI in app/src/main/assets. Data model uses integer NZD cents, stable IDs and JSON schema V2. Native PDF receipt uses Android PdfDocument and Storage Access Framework. No customer data belongs in the public repository. See docs/FW-DESIGN-SYSTEM.md for brand tokens. 
Initial build passed; verify this revision separately. Test on device: create tracked part and untracked service, mixed order and partial payment, dispatch, export receipt PDF and share text, backup and restore. No GST calculation, tax invoice compliance, immutable receipt archive, individual payments, multi-business ledgers, XLSX import or CSV reporting yet. 
