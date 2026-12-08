# FW Sales Tracker — author edition

Fresh offline Android rebuild of the original Author Sales Tracker. Project owner: Jesse Walls. Repository: sargteapot/Fw-Sales-Tracker. Application ID: nz.co.fordwalls.salestracker (deliberately separate from the legacy app). Version: 0.2.0, Falcon Blue — Literary Edition. Owner confirmed a clean start; no legacy app data migration required.

## Features
- Multi-book orders with customer/reference, arbitrary source, unit prices, quantities, total payment received, postage charged and actual postage, fulfilment and dispatch status.
- Physical orders reserve available stock until posted/delivered, then reduce on-hand stock. External fulfilment never changes personal stock.
- Stock ledger: opening adjustments, receipts, incoming restock orders, partial or complete receiving, giveaways and personal copies. Negative availability is flagged for reconciliation rather than inventing opening balances.
- Paid royalties only, separate by original currency and from direct sales.
- NZD amounts stored as integer cents. Dashboard shows book revenue, receipts, outstanding money, dispatch queue, stock cost and cash after postage (not profit).
- JSON full export and validated restore through Android document picker; previous local recovery copy; atomic file writes. No internet permission or automatic data upload.
- Four initial catalogue entries; prices are editable. No actual sales or quantities are preloaded.

## Build and install
Use Java 17, Gradle 8.9, Android SDK 35; run gradle :app:assembleDebug. GitHub Actions runs ledger tests then builds a debug APK in the Actions artifact. Debug signing on ephemeral runners is not stable; **do not enter irreplaceable data in a debug build without exporting backups**. Configure repository secrets FW_KEYSTORE_BASE64, FW_KEYSTORE_PASSWORD, FW_KEY_ALIAS, FW_KEY_PASSWORD to build stable signed releases. Never commit the key. Use the same key for every production upgrade. Export a backup before installing upgrades.

## Recovery
Original source code not located. The old app used Kotlin/Compose/Room and failed with a missing downgrade migration (2 to 1). Do not uninstall, clear data or attempt destructive migration on the old app. A separate live workbook, Book Sales and Stock LIVE.xlsx, is in Drive; preserve it and reconcile quantities before importing. Workbook conversion/import is not implemented yet and is optional, not a requirement for the clean start. No private customer names, data, backups or signing secrets belong in this public repo.

## Architecture and handover
Native Android shell hosts a bundled local UI with network access blocked. Java bridge uses AtomicFile for ledger.json and previous.json, Android Storage Access Framework for user-selected exports/imports. JS model validates schema and calculates stock, orders and royalties; UI in app/src/main/assets/app.js. Schema version 1 contains books, orders, movements, royalties. Unsupported schemas are rejected rather than erased. A future migration must be explicit and tested, preserving original bytes. Never reuse old app package without confirming original signing and schema. 
Run node tests/ledger.test.cjs and node --check app/src/main/assets/app.js for model and syntax checks. Test installation, order/stock editing, backup export to Drive and restore on actual device before production use. 
Initial build passed CI. The themed build requires its own CI and physical-phone verification. Next: establish stable release signing; implement safe workbook import preview, duplicate handling and reconciliation; add CSV reporting, payment event history, tracking numbers and filtering. The initial implementation stores cumulative payment per order, not individual payment events. No automatic Drive sync; user chooses export location.

## Brand system
See [FW Design System](docs/FW-DESIGN-SYSTEM.md). The author website preview is the reference for the exact dark palette and Georgia headings. The app adapts those tokens to mobile controls and ledger information; no remote fonts or assets.
