# FW Sales Tracker — Falcon Blue business edition

Offline Android sales and inventory app for any product or service. Version 0.4.0. No real records or catalogue items are seeded. Clean start, with optional publishing royalties. Application ID nz.co.fordwalls.salestracker.

## Features
- Catalogue: product/service name, category, SKU, default price, optional stock tracking.
- Multi-item orders: historical line description and tracking flags, per-item price and quantity, customer, source, shipping, cumulative payment, payment method/reference, fulfilment and dispatch status.
- Inventory: reserve on open physical orders, deduct on dispatch/completion, external fulfilment and untracked items excluded. Receipts/restock movements, giveaways and adjustments. Negative stock is flagged.
- Business identity settings and optional royalties module (payouts by currency).
- Payment receipt preview for orders with received money, native PDF saved through Android document picker and shareable plain text. Receipt references derive from stable order IDs. Unregistered sales issue payment acknowledgements. Registered standard-rated sales issue taxable supply information with frozen seller/tax details and locked supply amounts; cumulative payment remains editable. No individual payment-event history yet.
- Atomic JSON storage, validated schema upgrades and portable import/export, previous recovery copy. V1 book ledgers upgrade to generic schema V2 without discarding records. No Internet permission or automatic cloud sync.

## Build
Java 17, Gradle 8.9, Android SDK 35; run gradle :app:assembleDebug. GitHub Actions runs syntax/model tests and uploads debug APK. Debug signing on ephemeral runners is unstable; do not enter irreplaceable data without exporting backups. Configure repository secrets FW_KEYSTORE_BASE64, FW_KEYSTORE_PASSWORD, FW_KEY_ALIAS, FW_KEY_PASSWORD for stable release signing; never commit signing material. Back up before upgrading.

## Handover
Native shell in app/src/main/java/nz/co/fordwalls/salestracker/MainActivity.java; bundled UI in app/src/main/assets. Data model uses integer NZD cents, stable IDs and JSON schema V2. Native PDF receipt uses Android PdfDocument and Storage Access Framework. No customer data belongs in the public repository. See docs/FW-DESIGN-SYSTEM.md for brand tokens. 
Initial build passed; verify this revision separately. Test on device: create tracked part and untracked service, mixed order and partial payment, dispatch, export receipt PDF and share text, backup and restore. GST mode supports standard-rated NZ domestic sales only; no return preparation, input tax, correction document, immutable receipt archive, individual payments, multi-business ledgers, XLSX import or CSV reporting yet. 

## NZ GST scope and safeguards
Default not registered. User must confirm registration with IR, enter their own GST number (format checked, not verified with IR), seller name and effective date. Inclusive calculation 3/23; exclusive 15/100; integer-cent half-up rounding on entire standard-rated supply including charged shipping. Saved GST supply fields cannot be edited or deleted; handle corrections separately outside the app. Buyer name and identifier required above NZD 1000 conservatively for all buyers. Schema V3 migration preserves earlier sales as unregistered. Only ordinary NZ domestic standard-rated supplies supported; exempt, zero-rated, mixed-rate, marketplace-specific, special supplies and deregistration history need external accounting advice/workflows. No GST registration verification, filing, tax return calculation or legal certification. Sources: https://www.ird.govt.nz/charging-gst ; https://www.ird.govt.nz/gst/tax-invoices-for-gst/how-tax-invoices-for-gst-work ; https://www.ird.govt.nz/registering-for-gst .

## LIVE handover and verified checkpoint (9 December 2026)
- Last verified application build: v0.4.0 (code 4), commit [61025c0](https://github.com/sargteapot/Fw-Sales-Tracker/commit/61025c0cbeecc24b974b5d0d50011875c02ee9ec), [successful Android CI run](https://github.com/sargteapot/Fw-Sales-Tracker/actions/runs/48121977293). APK test build only; device tests not yet recorded.
- [Download debug APK ZIP](https://github.com/sargteapot/Fw-Sales-Tracker/actions/runs/48121977293/artifacts/16195626464) (GitHub login; expires 8 March 2027). Retained separately in the private Drive Builds folder.
- Private Drive project under Chat gpt / FW projects / FW Sales Tracker: live handover, Builds, Private backups, Legacy records and Source snapshots. Drive folder access is managed separately; never publish actual customer data, GST identifiers or signing material. The old workbook was preserved unchanged in Legacy records, not imported into the app.
- Before modifying: read this README, docs/FW-DESIGN-SYSTEM.md, inspect current source and CI status. Preserve the app ID, never destructively migrate, bump version code, run regression tests, verify actual device backup/restore and keep the previous successful build. Keep the Drive handover synchronized after material changes.
- Immediate priorities: stable signing and on-device tests (mixed tracked/untracked items, payment/dispatch, PDF documents, GST inclusive/exclusive and rounding, lock enforcement, recovery). Add proper correction documents and payment event history before relying on GST accounting. Proposed later: expenses, profit reports, multiple business profiles, CSV/XLSX, customer records, shipment tracking. No automatic Drive sync currently.
