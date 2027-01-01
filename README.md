# FairSplit

[![CI](https://github.com/Dhruvdubey17/FairSplit/actions/workflows/ci.yml/badge.svg)](https://github.com/Dhruvdubey17/FairSplit/actions/workflows/ci.yml)

Snap a group dinner receipt, tap who ate what, and everyone gets their exact share including tax and tip.

Demo GIF: TBD

The phone sends the photo to a small server on the same Wi-Fi. The server reads the text with OCR, asks a language model to lay it out as a receipt, and checks that the lines add up before the app shows it. Splitting happens on the phone, in integer cents, so the shares always add up to the total.

## Results

Measured on the 100 receipts of the CORD v2 test set with doctr OCR and `qwen/qwen3.8-27b`, the default setup. Every number comes from a file in [`eval/results/`](eval/results), and [`eval/RESULTS.md`](eval/RESULTS.md) has all runs, how each metric is defined, and an iteration log.

| Setup | Item F1 | Price acc. | Total acc. | Reconciles | p50 | p95 |
|---|---|---|---|---|---|---|
| doctr + qwen3.8-27b (hosted, default) | 88.8% | 95.7% | 97.9% | 89.0% | 11.6 s | 30.0 s |
| paddle + qwen3.8-27b (hosted) | 90.7% | 98.3% | 96.8% | 88.0% | 16.3 s | 36.6 s |
| doctr + qwen3:4b (local, Ollama) | 67.8% | 82.5% | 85.3% | 43.0% | 19.3 s | 72.1 s |

- Latency is OCR plus model time on an Apple M3, before the API overhead. For the hosted model it includes waits for Groq's free-tier rate limits.
- Through the API, the way the app sends a photo (a 1600 px JPEG), 20 CORD receipts took 7.5 s at p50 and 26.0 s at p95 from upload to answer, with no errors. OCR was 1.0 s of the p50.
- The retry helps: one extra model call when a receipt does not add up raises item F1 from 87.8% to 88.8% with the default setup.
- SROIE, Malaysian receipts scored on the total only: 97.3% total accuracy with the default setup on the first 73 test receipts (the daily request cap stopped the run there), against 93.2% for the local qwen3:4b on the same receipts and 91.1% on all 361.
- Preprocessing the photo before OCR is worth it: without it, item F1 drops to 87.2% and total accuracy to 93.7% on CORD.
- 40 synthetic receipts in eight countries' styles (US, UK, Germany, India, Singapore, Japan, Canada, Mexico), made by `eval/synth.py` to cover tax and currency conventions the public sets do not: 100.0% item F1 and 97.5% total accuracy with the default setup. They are cleaner than real photos, so this shows the conventions are handled, not real-world accuracy.
- Own receipts: TBD.
- Real groups using it: TBD (counted by `/stats`).

## Run it

You need [uv](https://docs.astral.sh/uv/), Node 22, and the Expo Go app on your phone. The default model is on Groq's free tier: get a key at console.groq.com.

```sh
make setup
cp .env.example .env               # put your key in FAIRSPLIT_LLM_API_KEY
cp mobile/.env.example mobile/.env # set EXPO_PUBLIC_API_URL to http://<this machine's LAN IP>:8000
make backend                       # API on port 8000
make mobile                        # then scan the QR code with Expo Go
```

To keep everything on your machine, install [Ollama](https://ollama.com), run `ollama pull qwen3:4b`, and use the commented-out lines in `.env.example` instead. It is less accurate (see Results).

Other commands:

- `make check` runs ruff, mypy, pytest, eslint, tsc, vitest and jest. CI runs exactly this.
- `make eval ARGS="--dataset cord --ocr doctr"` scores the pipeline and rebuilds `eval/RESULTS.md`.
- `uv run --extra eval python -m eval.label` drafts labels for your own receipt photos in `eval/own_receipts/images/` and opens each in `$EDITOR`.
- `make stats` prints the anonymous usage counts.

## How it works

```
phone:   photo -> shrink to 1600 px -> POST /receipts/parse -> review -> who had what -> tip -> split
server:  decode -> preprocess -> OCR -> model -> validate -> reconcile -> retry once if it does not add up
```

- `backend/fairsplit` is the FastAPI server: OCR engines (doctr, PaddleOCR, Tesseract), model providers (Ollama and any OpenAI-compatible API), money parsing and the reconciliation check.
- `packages/split` is the split engine in TypeScript, shared by the app and its tests.
- `mobile` is the Expo app.
- `eval` loads CORD, SROIE and your own labelled receipts, scores the pipeline and writes `eval/RESULTS.md`.

## Design decisions

- The model never does arithmetic. It returns each amount as the string printed on the receipt, and `money.py` converts it to integer minor units with `Decimal`, handling `1,234.56`, `1.234,56` and rupiah's `45.000`. No float touches money anywhere.
- The split is exact. Items are divided among the people who shared them, then tax, service, tip and discount are divided in proportion to each person's items. Both steps use the largest remainder method on integers, so the shares add up to the total to the cent. Property tests check this on random receipts.
- Every receipt is checked before anyone sees it: each line's quantity times unit price, the items against the subtotal, and the subtotal plus charges against the total. If a check fails, the model gets one retry with the failure spelled out, and the closer of the two answers wins. The app shows anything still off so the group can fix it.
- OCR text is treated as untrusted input. It goes into the prompt marked as data, and the model's answer is validated against a schema before it is used.
- The phone's currency is sent as a hint. Small models guessed USD for Indonesian receipts.
- Switching OCR engine, model or provider is one environment variable. Interfaces exist only where there are two real implementations.
- Usage stats are anonymous: group size, item count, time from photo to split, and whether the receipt added up. No names and no images are stored.

## Limitations

- With the default settings, the receipt's OCR text is sent to Groq. The photo stays on your server. Use the Ollama settings to keep everything local, at lower accuracy.
- Groq's free tier allows 100 requests a day and 8,000 tokens a minute for this model (its rate-limit headers, January 2027), shared by everyone using one server. A receipt that does not add up the first time uses two requests. One CORD receipt's prompt measured 683 tokens before the answer, and a retry sends a second, longer prompt.
- The server reads one receipt at a time, because the OCR models are not thread safe.
- The phone and the server must be on the same network. There is no offline mode and no on-device OCR, which would need a custom build instead of Expo Go.
- Accuracy is measured on Indonesian (CORD) and Malaysian (SROIE) receipts. Results on other receipt styles are TBD until the own-receipts set is labelled.
- Prices that already include tax, as with GST or VAT, are spotted from the numbers alone: when a receipt adds up only without the printed tax, the server sets the tax to 0 and the review screen says why. A misread that happens to fit that pattern would drop a real tax, so the warning stays visible.
- 16 of the 100 CORD ground-truth labels do not pass the reconciliation rules themselves, so some correct readings get flagged for review.
- Recent splits are stored on the phone only. There are no accounts or sync.

## Data and credits

- CORD v2: Park et al., Naver Clova, [`naver-clova-ix/cord-v2`](https://huggingface.co/datasets/naver-clova-ix/cord-v2), CC BY 4.0.
- SROIE: Huang et al., ICDAR 2019, with label fixes and the 14 missing test labels from [`jsdnrs/ICDAR2019-SROIE`](https://huggingface.co/datasets/jsdnrs/ICDAR2019-SROIE), CC BY 4.0.

## License

MIT
