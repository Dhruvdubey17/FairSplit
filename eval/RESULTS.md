# Results

Every number here is generated from a file in `eval/results/` by `make eval` (or `uv run --extra eval python -m eval.run --report`). Each result file records the chip, OS, Python, Ollama and OCR library versions it ran with. Anything not run yet says TBD.

## How it is measured

- Dataset: CORD v2 test split (100 Indonesian receipts, `naver-clova-ix/cord-v2`, CC BY 4.0). Ground truth is converted to the FairSplit schema in whole rupiah.
- An item counts as correct when its normalized name is a fuzzy match (rapidfuzz ratio at least 0.8) and its price is exact. Precision, recall and F1 are micro-averaged over all items.
- Price accuracy: of the truth items whose name was found, how many have the exact price.
- Total accuracy: the extracted printed total equals the labelled total.
- Reconciles: the extracted receipt passes all three reconciliation rules. 84 of the 100 CORD ground-truth receipts pass them themselves, so 84% is the ceiling.
- The app sends the phone's currency as a hint, so the eval passes IDR the same way.
- Latency: OCR time is measured on the first run, then cached; LLM time is measured on every run. End to end is OCR plus LLM, on the machine listed in the result file. p50 and p95 are nearest-rank.

<!-- tables:start -->
<!-- tables:end -->

## Iteration log
