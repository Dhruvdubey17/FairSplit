# Results

Every number here is generated from a file in `eval/results/` by `make eval` (or `uv run --extra eval python -m eval.run --report`). Each result file records the chip, OS, Python, Ollama and OCR library versions it ran with. Anything not run yet says TBD.

## How it is measured

- Dataset: CORD v2 test split (100 Indonesian receipts, `naver-clova-ix/cord-v2`, CC BY 4.0). Ground truth is converted to the FairSplit schema in whole rupiah.
- SROIE: the test split of `jsdnrs/ICDAR2019-SROIE` (CC BY 4.0), 361 Malaysian receipts: the original 347 plus 14 whose labels the original release left out. Its labels have no line items, so only total accuracy is scored, with MYR as the currency hint. Two adjustment notes are labelled with a negative total, and the label is kept as printed.
- An item counts as correct when its normalized name is a fuzzy match (rapidfuzz ratio at least 0.8) and its price is exact. Precision, recall and F1 are micro-averaged over all items.
- Price accuracy: of the truth items whose name was found, how many have the exact price.
- Total accuracy: the extracted printed total equals the labelled total.
- Reconciles: the extracted receipt passes all three reconciliation rules. Only 84 of the 100 CORD ground-truth labels pass them. The check runs on the extracted receipt alone, so a prediction can reconcile where its label does not, and this rate can go above 84%.
- The app sends the phone's currency as a hint, so the eval passes IDR the same way.
- Latency: OCR time is measured on the first run, then cached; LLM time is measured on every run. For the hosted model, LLM time includes any waits for Groq's free-tier rate limits. End to end is OCR plus LLM, on the machine listed in the result file. p50 and p95 are nearest-rank.

<!-- tables:start -->
### OCR engines on CORD (does the OCR text contain each item's name and price?)

| OCR | Preprocess | Item found | Name found | Price found | p50 | p95 |
|---|---|---|---|---|---|---|
| doctr | yes | 98.0% | 100.0% | 98.0% | 1.5 s | 2.7 s |
| doctr | no | 99.2% | 100.0% | 99.2% | 1.9 s | 3.2 s |
| paddle | yes | 98.4% | 100.0% | 98.4% | 5.4 s | 16.4 s |
| tesseract | yes | 32.9% | 67.1% | 37.0% | 0.2 s | 0.5 s |

### Full pipeline on CORD v2 test (100 receipts)

| OCR | Model | Variant | Item F1 | F1 no retry | Precision | Recall | Price acc. | Total acc. | Reconciles | Retried | p50 | p95 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| doctr | llama3.2:3b |  | 60.4% | 60.4% | 50.1% | 76.0% | 94.4% | 56.8% | 45.0% | 57.0% | 22.6 s | 84.9 s |
| doctr | qwen/qwen3.8-27b |  | 88.8% | 87.8% | 87.4% | 90.2% | 95.7% | 97.9% | 89.0% | 24.0% | 11.6 s | 30.0 s |
| doctr | qwen/qwen3.8-27b | prompt-sublines | 88.0% | 88.2% | 86.9% | 89.0% | 94.8% | 97.9% | 87.0% | 21.0% | 10.6 s | 29.6 s |
| doctr | qwen/qwen3.8-27b | raw | 87.2% | 86.6% | 85.8% | 88.6% | 94.4% | 93.7% | 88.0% | 24.0% | 11.3 s | 26.5 s |
| doctr | qwen3:4b |  | 67.8% | 63.2% | 64.8% | 71.1% | 82.5% | 85.3% | 43.0% | 64.0% | 19.3 s | 72.1 s |
| paddle | llama3.2:3b |  | 64.2% | 66.1% | 56.9% | 73.6% | 93.3% | 56.8% | 43.0% | 62.0% | 19.9 s | 65.1 s |
| paddle | qwen/qwen3.8-27b |  | 90.7% | 89.6% | 88.7% | 92.7% | 98.3% | 96.8% | 88.0% | 22.0% | 16.3 s | 36.6 s |
| paddle | qwen3:4b |  | 66.7% | 59.2% | 63.7% | 69.9% | 82.7% | 86.3% | 42.0% | 75.0% | 32.3 s | 77.2 s |

### Photo to receipt through the API (1600 px JPEG, as the app uploads it)

| OCR | Model | Receipts | Errors | p50 | p95 | OCR p50 | LLM p50 |
|---|---|---|---|---|---|---|---|
| doctr | qwen/qwen3.8-27b | 20 | 0 | 7.5 s | 26.0 s | 1.0 s | 6.5 s |

### SROIE (totals only: it has no line-item labels)

| OCR | Model | Receipts | Total acc. | p50 |
|---|---|---|---|---|
| doctr | qwen/qwen3.8-27b | 73 | 97.3% | 16.7 s |
| doctr | qwen3:4b | 361 | 91.1% | 23.2 s |

### Synthetic receipts (40 photos in 8 countries' styles, made by `eval/synth.py`)

| OCR | Model | Variant | Item F1 | F1 no retry | Precision | Recall | Price acc. | Total acc. | Reconciles | Retried | p50 | p95 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| doctr | qwen/qwen3.8-27b |  | 100.0% | 97.9% | 100.0% | 100.0% | 100.0% | 97.5% | 97.5% | 7.5% | 15.0 s | 29.0 s |

### Own receipts

TBD
<!-- tables:end -->

## Iteration log

Newest last. Each entry names the result files it compares.

1. 2026-11-19, baselines. Six runs: {paddle, doctr} x {llama3.2:3b, qwen3:4b, qwen/qwen3.8-27b}. The 27B model runs on Groq's free tier through the OpenAI-compatible provider. The local models run on Ollama. The 27B model beats both local models by more than 20 points of item F1 with either OCR engine. With the 27B model, doctr scores 88.8% item F1 against paddle's 90.7%, with 97.9% against 96.8% total accuracy, at 11.6 s p50 end to end against 16.3 s. Default set to doctr with the 27B model. Best local pair: doctr with qwen3:4b, 67.8% item F1 and 85.3% total accuracy.
2. 2026-11-19, metric fix. Price accuracy paired items by name alone, so two lines with the same name could swap prices. It now pairs exact-price matches first. Every result was rescored from its saved predictions. Only price accuracy changed, for example paddle with the 27B model went from 95.7% to 98.3%.
3. 2026-11-19, reconcile rule change. The line check now allows a unit price worked out from the line total to be off by half a unit per item. Runs from here on retry less often, so compare their retry rate and latency only with each other, not with the baselines. "F1 no retry" does not depend on this rule.
4. 2026-11-19, prompt: leave out zero-priced sub-lines (`cord__doctr__qwen-qwen3.8-27b__prompt-sublines`). About a third of the 27B model's extra items were toppings or set parts priced 0. One prompt rule asked the model to leave them out. Zero-priced items in its answers went from 14 to 12, and F1 no retry went from 87.8% to 88.2%, one item. That is too small to tell apart from run-to-run variation without a repeat run, so the prompt was reverted.
5. 2026-11-19, crash found by the eval. The first run without preprocessing stopped at receipt 61: on a retry the model returned a discount with more than 28 digits, and `Decimal` raised an error the pipeline did not catch. Amounts over 15 digits now count as "not an amount". The restarted run then hit Groq's free-tier cap of 200,000 tokens per day, which this day's runs had used up. It runs again once the quota is back.
6. 2026-11-20, SROIE baseline with the local model (`sroie__doctr__qwen3-4b`). 361 receipts, 91.1% total accuracy with or without the retry, 23.2 s p50. Only 18.8% of the extracted receipts reconcile, so 82.0% were retried. The retry changed one total, from one wrong value to another. In 150 of the 293 receipts that do not add up, the items alone already match the total: the prices include GST, and the check adds the printed tax on top. The same run showed that the "checked twice" note was being added to the reconciliation messages as well as the warnings. It is now only a warning. No score reads those messages, so nothing was rescored.
7. 2027-01-01, tax already in the prices. When a receipt adds up only without the printed tax, the pipeline now sets the tax to 0 and adds a warning, instead of flagging a mismatch and retrying. Replayed on the saved first answers of `sroie__doctr__qwen3-4b`, receipts that reconcile went from 65 to 153 of 361, and none of the newly passing ones has a wrong total. On the saved CORD answers of the 27B model it changed one receipt, cord-000, whose label also has its tax inside the total. No metric reads the tax field, so only the retry rate and reconciliation rate move. Runs from here on use this rule.
8. 2027-01-01, synthetic receipts (`synth__doctr__qwen-qwen3.8-27b`). 40 photos made by `eval/synth.py`, five in each of eight styles: US sales tax with printed tips and decoy suggested-tip lines, UK VAT inside the prices with a service charge, German, Japanese and Mexican tax inside the prices, Indian CGST and SGST, Singapore service charge plus GST, Canadian GST and PST. One photo per style is harder (more tilt, blur and shadow). Item F1 100.0% with the retry and 97.9% without, 97.5% total accuracy, 7.5% retried. The one wrong total is `synth-sg-5`, a hard photo where the model found no total. The tax rule from entry 7 fired on every German, Japanese and Mexican receipt whose tax the model read. These are printed in clean system fonts, so they are easier than real photos: read this as "the pipeline handles these tax and currency conventions", not as accuracy on real receipts.
9. 2027-01-01, preprocessing kept (`cord__doctr__qwen-qwen3.8-27b__raw`). The same setup as the default, with the photo sent to doctr as it is. Item F1 87.2% against 88.8% with preprocessing, 86.6% against 87.8% without the retry, price accuracy 94.4% against 95.7%, total accuracy 93.7% against 97.9%, and p50 11.3 s against 11.6 s. Raw OCR is worse on every accuracy measure and barely faster, so preprocessing stays on. This run was done in two parts with two API keys because of the daily request cap (receipts 1-59, then 60-100). Its retry rate (24.0%) equals the baseline's, though the baseline used the older line check (entry 3), so compare F1 no retry.
10. 2027-01-01, SROIE with the default setup (`sroie__doctr__qwen-qwen3.8-27b`). Stopped at 73 of the planned 100 receipts by the daily request cap. 97.3% total accuracy (71 of 73), against 93.2% for doctr with the local qwen3:4b on the same 73 receipts. 60.3% reconcile on the final answer, against 15.1% for the local model on those receipts; part of that comes from the tax rule in entry 7. 42.5% retried, p50 16.7 s.
