# FairSplit

[![CI](https://github.com/Dhruvdubey17/FairSplit/actions/workflows/ci.yml/badge.svg)](https://github.com/Dhruvdubey17/FairSplit/actions/workflows/ci.yml)

Snap a group dinner receipt, tap who ate what, and everyone gets their exact share including tax and tip.

FairSplit is an Expo app and a small Python server. The server turns a receipt photo into structured lines with OCR and a language model, then checks that the lines add up to the printed total before the app shows them. The app splits the bill on the phone, in integer cents, so the shares always add up to the total. Everything runs on free tiers or on your own machine: the cost is $0.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/receipt.jpg" width="190" alt="Photo of a restaurant receipt"></td>
    <td align="center"><img src="docs/screenshots/review.png" width="190" alt="Review screen: the extracted lines add up to the printed total"></td>
    <td align="center"><img src="docs/screenshots/assign.png" width="190" alt="Assign screen: each person's chip on the dishes they had"></td>
    <td align="center"><img src="docs/screenshots/summary.png" width="190" alt="Summary: each person's share with tax and tip"></td>
  </tr>
  <tr>
    <td align="center">The photo</td>
    <td align="center">Read and checked</td>
    <td align="center">Chips on dishes</td>
    <td align="center">Exact shares</td>
  </tr>
</table>

These are real screens from the app running on Expo web, reading a synthetic test receipt from [`eval/synth.py`](eval/synth.py) with the default server setup. The three shares (41.91, 36.12, 42.20) add up to the printed 120.23.

## Results

Every number here comes from a file in [`eval/results/`](eval/results). [`eval/RESULTS.md`](eval/RESULTS.md) has every run, how each metric is defined, and an iteration log of what changed and why.

| Dataset | Receipts | Item F1 | Price acc. | Total acc. | p50 |
|---|---|---|---|---|---|
| CORD v2 test (Indonesian) | 100 | 88.8% | 95.7% | 97.9% | 11.6 s |
| SROIE test (Malaysian, totals only) | 73 | n/a | n/a | 97.3% | 16.7 s |
| Synthetic, 8 countries' tax styles | 40 | 100.0% | 100.0% | 97.5% | 15.0 s |

Default setup: doctr OCR and `qwen/qwen3.8-27b` on Groq's free tier, on an Apple M3.

- Through the API, sending a photo the way the app does (a 1600 px JPEG), 20 CORD receipts took 7.5 s at p50 and 26.0 s at p95 from upload to answer, with no errors.
- The hosted 27B model beats the best local pair (doctr with `qwen3:4b` on Ollama) by 21 points of item F1 and 12.6 points of total accuracy on CORD.
- The reconcile-and-retry loop adds a point of item F1 on CORD (87.8% to 88.8%) for one extra model call on the receipts that do not add up.
- Preprocessing the photo before OCR earns its place: without it, CORD total accuracy drops from 97.9% to 93.7%.
- The synthetic set covers conventions the public sets miss: US sales tax with printed tips, VAT inside the prices (UK, Germany, Japan, Mexico), Indian CGST and SGST, Singapore service charge plus GST, and Canadian GST plus PST. It is cleaner than real photos, so read it as coverage of those rules.
- 196 tests run in CI: 133 pytest, 46 vitest (with fast-check property tests on the split) and 17 jest.

## Architecture

```mermaid
flowchart LR
    subgraph Phone["Expo app"]
        A[Camera or gallery] --> B[Shrink to 1600 px]
        D[Review and fix lines] --> E[Chips on dishes]
        E --> F[Tip] --> G["Split engine<br/>packages/split"]
    end
    subgraph Server["FastAPI server"]
        P[Decode and preprocess] --> O[OCR] --> L[LLM to JSON] --> V[Pydantic validation] --> R{Adds up?}
        R -- no, once --> L
    end
    B -- "POST /receipts/parse" --> P
    R -- "Receipt JSON" --> D
```

The server pipeline, one request:

1. Decode and preprocess (`preprocess.py`). OpenCV decodes with EXIF orientation applied, converts to gray, straightens tilted text, and lifts faded thermal print with CLAHE.
2. OCR (`ocr/`). doctr by default, PaddleOCR and Tesseract behind the same interface. Words come back with boxes, and `reading_order` rebuilds the printed lines from them.
3. Structure (`prompt.py`, `llm/`). The OCR lines go into the prompt fenced as data. The model fills a JSON schema in which every amount is the string as printed. Ollama and any OpenAI-compatible API work as providers.
4. Validate and convert (`schema.py`, `money.py`). Pydantic checks the shape, and `money.py` turns each printed string into integer minor units with `Decimal`, handling `1,234.56`, `1.234,56` and rupiah's `45.000`.
5. Reconcile (`reconcile.py`). Three rules: quantity times unit price per line, items against the subtotal, and subtotal plus charges against the total. A receipt that adds up only without its printed tax has the tax already inside its prices, so the tax is set to 0 with a warning.
6. Retry once. If a rule fails, the model sees its answer and the failures spelled out, and the closer of the two answers wins. What is still off goes to the app as messages for the review screen.

On the phone, `packages/split` splits the bill: items among the people who shared them, then tax, service, tip and discount in proportion to each person's items. Both steps use the largest remainder method on integers, so each charge's column adds up exactly and the shares add up to the total to the cent.

### Repository layout

| Path | What it is |
|---|---|
| `backend/fairsplit` | FastAPI server: pipeline, OCR engines, LLM providers, money parsing, reconciliation, anonymous usage events |
| `packages/split` | Split engine and money helpers in TypeScript, no dependencies, shared by the app and its tests |
| `mobile` | Expo Router app: capture, review, people, assign, tip, summary |
| `eval` | Dataset loaders (CORD, SROIE, synthetic, your own), metrics, the eval runner, the API latency benchmark and the report |

### API

| Endpoint | Purpose |
|---|---|
| `POST /receipts/parse` | Multipart `image` (JPEG or PNG) and an optional 3-letter `currency` hint. Returns the receipt: items, subtotal, tax, service charge, tip, discount and total in minor units, the reconciliation result, warnings and timings. |
| `GET /health` | The OCR engine and LLM provider in use. |
| `POST /events` | One anonymous record per finished split: group size, item count, time from photo to split, and whether the receipt added up. |
| `GET /stats` | Counts from those records. |

## Design decisions

- The model never does arithmetic. It copies amounts as printed and code converts them. No float touches money anywhere, in Python or in TypeScript.
- The printed total is the ground truth the pipeline already has, so every answer is reconciled against it, and a failure buys exactly one retry with the reason attached.
- OCR text is untrusted input. It is fenced as data in the prompt, and the model's answer only reaches the app after schema validation.
- Interfaces exist only where there are two real implementations: OCR engines and LLM providers. Switching engine, model or provider is one environment variable (`FAIRSPLIT_*`), and heavy libraries load only inside their own engine module.
- The phone's currency is sent as a hint. Small models called Indonesian receipts USD, so the app sends the locale's currency and it overrides the model's guess.
- Tests never need a camera, a model or the network. `FakeProvider` and recorded OCR lines drive the pipeline tests, and shared JSON fixtures keep the Python and TypeScript reconciliation rules in step.

## Evaluation

```sh
make eval ARGS="--dataset cord --ocr doctr"        # score the pipeline, rebuild eval/RESULTS.md
uv run --extra eval python -m eval.synth           # regenerate the synthetic receipts
uv run --extra eval python -m eval.latency         # API latency, with `make backend` running
```

OCR output is cached per engine and receipt, so trying another model or prompt re-runs only the LLM. `--wait` lets a long run pause on a provider's daily request cap instead of failing, and `--rescore` recomputes every result from the saved per-receipt predictions after a metric change.

## Run it

You need [uv](https://docs.astral.sh/uv/), Node 22, and the Expo Go app on your phone. The default model is on Groq's free tier: get a key at console.groq.com.

```sh
make setup
cp .env.example .env               # put your key in FAIRSPLIT_LLM_API_KEY
cp mobile/.env.example mobile/.env # set EXPO_PUBLIC_API_URL to http://<this machine's LAN IP>:8000
make backend                       # API on port 8000
make mobile                        # then scan the QR code with Expo Go
```

To keep everything on your machine, install [Ollama](https://ollama.com), run `ollama pull qwen3:4b`, and use the commented-out lines in `.env.example` instead.

- `make check` runs ruff, mypy (strict), pytest, eslint, tsc, vitest and jest. CI runs exactly this.
- `uv run --extra eval python -m eval.label` drafts labels for your own receipt photos in `eval/own_receipts/images/` and opens each in `$EDITOR`.
- `make stats` prints the anonymous usage counts.

## Data and credits

- CORD v2: Park et al., Naver Clova, [`naver-clova-ix/cord-v2`](https://huggingface.co/datasets/naver-clova-ix/cord-v2), CC BY 4.0.
- SROIE: Huang et al., ICDAR 2019, with label fixes and the 14 missing test labels from [`jsdnrs/ICDAR2019-SROIE`](https://huggingface.co/datasets/jsdnrs/ICDAR2019-SROIE), CC BY 4.0.

## License

MIT
