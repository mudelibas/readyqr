# ReadyQR

**TR** — QR kod ve barkod üretir, tamamen bilgisayarında. URL, metin, telefon, e-posta, SMS ve vCard için QR; Code 128, EAN-13, EAN-8, UPC-A, Code 39 ve ITF-14 barkod. Renkleri seç, PNG, JPG veya SVG olarak kaydet. Hesap yok, internet gerekmez.

**EN** — Makes QR codes and barcodes on your own computer. QR for URL, text, phone, email, SMS and vCard; Code 128, EAN-13, EAN-8, UPC-A, Code 39 and ITF-14 barcodes. Pick colors, save as PNG, JPG or SVG. No account, no internet needed.

macOS (Apple Silicon and Intel) and Windows 64-bit.

## Download

Latest release: https://github.com/mudelibas/readyqr/releases/latest

The app is not signed yet. On macOS open System Settings → Privacy & Security → Open Anyway. On Windows choose More info → Run anyway.

## Privacy and security

ReadyQR makes no network requests, has no accounts and collects nothing. The page runs sandboxed without Node access, every network request and permission is refused, and links open in your browser from a fixed list. To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Development

Needs Node 22.12 or newer.

```bash
npm ci
npm start
npm test          # content and save rules
npm run smoke     # drives the real app: every code type, all formats, menus, security limits
```

## Releasing

1. Set `version` in `package.json` and commit.
2. `npm run dist` collects the third-party licences and builds `dist/ReadyQR.dmg` (Apple Silicon and Intel in one) and `dist/ReadyQR-Setup.exe`.
3. `node tests/packaged.js <path to the packaged program>` checks a finished package.
4. Tag `vX.Y.Z`, create a GitHub release and attach both files. The file names carry no version, so the download links on graymars.studio (`releases/latest/download/<file>`) always serve the newest release.

**Signing.** With an Apple Developer account, export a *Developer ID Application* certificate and set `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID`; `npm run dist:mac` then signs and notarizes. For Windows, set `CSC_LINK` and `CSC_KEY_PASSWORD` to a code-signing certificate.

Electron releases are supported for about six months. Update `electron` and publish a new version regularly, also when nothing else changed.

## License

[MIT](LICENSE) © 2026 Gray Mars LLC. Third-party licence texts ship inside the app (Help → Third-Party Licences).

QR Code is a registered trademark of DENSO WAVE INCORPORATED in Japan and in other countries.
