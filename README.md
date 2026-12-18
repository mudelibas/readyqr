# ReadyQR

**TR** — QR kod ve barkod üretir, tamamen bilgisayarında. URL, metin, telefon, e-posta, SMS ve vCard için QR; Code 128, EAN-13, EAN-8, UPC-A, Code 39 ve ITF-14 barkod. Renkleri seç, PNG, JPG veya SVG olarak kaydet. Hesap yok, internet gerekmez.

**EN** — Makes QR codes and barcodes on your own computer. QR for URL, text, phone, email, SMS and vCard; Code 128, EAN-13, EAN-8, UPC-A, Code 39 and ITF-14 barcodes. Pick colors, save as PNG, JPG or SVG. No account, no internet needed.

macOS (Apple Silicon and Intel) and Windows 64-bit.

## Download

Latest release: https://github.com/mudelibas/readyqr/releases/latest

## Development

```bash
npm ci
npm start
```

## Releasing

1. Bump `version` in `package.json` and commit.
2. `npm run dist` builds `dist/ReadyQR-arm64.dmg`, `dist/ReadyQR-x64.dmg` and `dist/ReadyQR-Setup.exe`.
3. Tag `vX.Y.Z`, create a GitHub release and attach the three files.

The file names carry no version, so `https://github.com/mudelibas/readyqr/releases/latest/download/<file>` always serves the newest release and the download links on graymars.studio never need changing.

## License

MIT
