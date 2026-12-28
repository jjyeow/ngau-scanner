# Ngau Scanner 牛

A phone web app for the Malaysian Chinese card game Ngau. You photograph your 5-card hand and it
reads the cards and works out the best way to play it, using your table's house rules.

The card reader is a YOLO model that runs **inside the phone's browser** (onnxruntime-web).
Photos never leave the phone, there is no server, and each scan is free. It works offline once installed.

Scanning is live: "Scan cards" opens the camera inside the app and reads cards as you point the phone, closing
by itself once all 5 are found. The in-app camera needs https (or localhost); on plain http, for example the dev
server opened from a phone by its LAN address, it falls back to the phone's own camera app and a single photo.

## Run it

```bash
npm install
npm run dev            # http://localhost:5173 - also prints a Network URL for your phone (same Wi-Fi)
npm test               # Ngau rule tests
npm run build          # static site in dist/ - host anywhere (S3+CloudFront, Vercel, Netlify...)
```

## Hosting (free)

It's a static site: `npm run build`, then upload the `dist/` folder. No server, no database, no API.
Recommended: **Cloudflare Pages** (free plan, unlimited bandwidth, 25 MB per-file limit - our largest file is 15 MB).
Dashboard → Workers & Pages → Create → Pages → *Upload assets* → drag in `dist/`. Or `npx wrangler pages deploy dist`.

First visit downloads ~14 MB (AI engine ~4 MB compressed + card model ~9 MB), then it's cached on the phone
and works offline. Update the app by rebuilding and uploading `dist/` again.

## The card model (one-time setup)

The app needs `public/model/cards.onnx` and `public/model/classes.json`. Without them it still
works: you pick the cards by hand.

The model is a free YOLO11n trained on the Roboflow playing-cards dataset (all 52 cards, reads the
corner index). Source: huggingface.co/shrimantasatpati/yolov11_playing_cards_detection, MIT licence.
It scored 99.9% precision / 99.96% recall on that dataset's validation set.

```bash
cd training
.venv/bin/python tools/scan_pickle.py downloaded/best.pt   # optional safety check: lists what the file imports
.venv/bin/python tools/export_onnx.py downloaded/best.pt   # writes public/model/cards.onnx + classes.json
```

If `training/.venv` or `training/downloaded/best.pt` are missing:

```bash
cd training
python3.12 -m venv .venv && .venv/bin/pip install ultralytics onnx onnxslim onnxruntime
mkdir -p downloaded && curl -L -o downloaded/best.pt \
  https://huggingface.co/shrimantasatpati/yolov11_playing_cards_detection/resolve/main/detect/yolo11n_playing_cards/weights/best.pt
```

Licence note: Ultralytics (used only for the export step) is AGPL-3.0. Fine for personal use; check
the terms before selling the app.

## How to play

The app has a **How to play** page (top right) that walks through the whole game with drawn example
hands, and a best-to-worst table built from your own house rules. Its example hands live in
`src/guideExamples.js` and are checked by the tests.

## Taking a good photo

- Fan or spread the cards so every **top-left corner** (rank + suit) shows.
- Good light, no strong glare, hold the phone flat above the cards.
- One hand per photo. Wrong or missing cards: tap a card to remove it, or use **Pick cards**.

## Rules (change them from the ☰ menu)

- A = 1, 2-10 face value, J/Q/K = 10.
- Pick 3 cards adding to 10/20/30 (the Ngau). The other 2 give the points: last digit of their sum.
  A last digit of 0 is **Ngau Ngau**. If no 3 cards make a multiple of 10 it's **No Ngau**.
- 3 and 6 may swap (a 3 counts as 6 or a 6 as 3, whichever helps).
- Specials, strongest first: **Five Dukes** (5 picture cards, x5), **Ace of Spades + J/Q/K 大冬菇** as the point cards (x5),
  **Bou Bou**, the two point cards the same number (x3). Then Ngau Ngau (x3), Ngau 7-9 (x2), Ngau 1-6 (x1), No Ngau (x1).
- **Jokers** (off by default; switch on in ☰ → Cards, then Pick cards → Joker 1 / 2) are fully wild: each plays as whichever card gives the best hand,
  never a card already in the hand. The camera can't read jokers, so they're always picked by hand.
- Each special can be switched off (it then counts as a normal hand) and every multiplier changed.

Those are the defaults. Changes made in the ☰ menu are saved on that phone only (browser localStorage);
anyone else opening the app gets the defaults.

**Sharing rules:** ☰ → *Share these rules* makes a link like `https://your-site/#rules=1.1.1.5.1.5.0.3.1.1.1.1.1.1.1.1.1.2`.
The rules are in the link itself (nothing is stored on a server). Whoever opens it sees the rules and
chooses *Use these rules* or *Keep mine*. The defaults themselves live in `DEFAULT_RULES` in `src/rules.js`.

The app always picks the split that scores best for you.

## Files

- `src/rules.js`: default house rules, and saving/loading this device's rules
- `src/RulesMenu.jsx`: the ☰ rules menu
- `src/ngau.js`: hand evaluator (tested in `src/ngau.test.js`)
- `src/detector.js`: runs the YOLO model on a photo
- `src/App.jsx`, `src/HandPanel.jsx`, `src/CardPicker.jsx`: screens
- `public/sw.js`: offline cache (active only when served over https)
