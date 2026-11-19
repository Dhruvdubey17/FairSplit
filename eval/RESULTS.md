# Results

Every number here is generated from a file in `eval/results/` by `make eval` (or `uv run --extra eval python -m eval.run --report`). Each result file records the chip, OS, Python, Ollama and OCR library versions it ran with. Anything not run yet says TBD.

## How it is measured

- Dataset: CORD v2 test split (100 Indonesian receipts, `naver-clova-ix/cord-v2`, CC BY 4.0). Ground truth is converted to the FairSplit schema in whole rupiah.
- An item counts as correct when its normalized name is a fuzzy match (rapidfuzz ratio at least 0.8) and its price is exact. Precision, recall and F1 are micro-averaged over all items.
- Price accuracy: of the truth items whose name was found, how many have the exact price.
- Total accuracy: the extracted printed total equals the labelled total.
- Reconciles: the extracted receipt passes all three reconciliation rules. Only 84 of the 100 CORD ground-truth labels pass them. The check runs on the extracted receipt alone, so a prediction can reconcile where its label does not, and this rate can go above 84%.
- The app sends the phone's currency as a hint, so the eval passes IDR the same way.
- Latency: OCR time is measured on the first run, then cached; LLM time is measured on every run. End to end is OCR plus LLM, on the machine listed in the result file. p50 and p95 are nearest-rank.

<!-- tables:start -->
### OCR engines on CORD (does the OCR text contain each item's name and price?)

| OCR | Preprocess | Item found | Name found | Price found | p50 | p95 |
|---|---|---|---|---|---|---|
| doctr | yes | 98.0% | 100.0% | 98.0% | 1.5 s | 2.7 s |
| paddle | yes | 98.4% | 100.0% | 98.4% | 5.4 s | 16.4 s |
| tesseract | yes | 32.9% | 67.1% | 37.0% | 0.2 s | 0.5 s |

### Full pipeline on CORD v2 test (100 receipts)

| OCR | Model | Variant | Item F1 | F1 no retry | Precision | Recall | Price acc. | Total acc. | Reconciles | Retried | p50 | p95 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| doctr | llama3.2:3b |  | 60.4% | 60.4% | 50.1% | 76.0% | 94.4% | 56.8% | 45.0% | 57.0% | 22.6 s | 84.9 s |
| doctr | qwen/qwen3.8-27b |  | 88.8% | 87.8% | 87.4% | 90.2% | 95.7% | 97.9% | 89.0% | 24.0% | 11.6 s | 30.0 s |
| doctr | qwen3:4b |  | 67.8% | 63.2% | 64.8% | 71.1% | 82.5% | 85.3% | 43.0% | 64.0% | 19.3 s | 72.1 s |
| paddle | llama3.2:3b |  | 64.2% | 66.1% | 56.9% | 73.6% | 93.3% | 56.8% | 43.0% | 62.0% | 19.9 s | 65.1 s |
| paddle | qwen/qwen3.8-27b |  | 90.7% | 89.6% | 88.7% | 92.7% | 98.3% | 96.8% | 88.0% | 22.0% | 16.3 s | 36.6 s |
| paddle | qwen3:4b |  | 66.7% | 59.2% | 63.7% | 69.9% | 82.7% | 86.3% | 42.0% | 75.0% | 32.3 s | 77.2 s |

### SROIE (totals only: it has no line-item labels)

TBD

### Own receipts

TBD
<!-- tables:end -->

## Iteration log
