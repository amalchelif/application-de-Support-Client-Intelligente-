# Laytek Widget QA Checklist (KB CSV Round)

Use this after uploading `laytek-products.csv` in Knowledge Base.

## 1) Confirm indexing is ready

Open Dashboard -> Knowledge Base -> Uploaded Files.

Pass criteria:
- `laytek-products.csv` appears in file list.
- Status is `ready`.
- In the summary line, indexed count increases.

If status stays `pending` for more than 2-3 minutes, refresh and retry once.

## 2) RAG Search Test (before widget)

Open Dashboard -> Knowledge Base -> RAG Search Test.

Run these prompts and verify response includes correct values:

1. Prompt: `What is the price and stock of iPhone 15 Pro 256GB?`
   Expected: price `4599 TND`, stock `19`.

2. Prompt: `Do you have MacBook Pro M4 16GB RAM available?`
   Expected: available/in stock, stock `9`, price `7899 TND`.

3. Prompt: `Which Laytek product is cheapest and how much is it?`
   Expected: `Pulse Buds ANC`, `349 TND`.

4. Prompt: `Show me gaming products with their stock.`
   Expected includes: `RX900 Gaming Monitor 32"`, stock `8`.

Pass criteria:
- Answers are grounded in uploaded CSV values.
- No hallucinated products or wrong currency.

## 3) Widget Q&A test on Laytek site

Prerequisite env in `apps/laytek/.env`:
- `NEXT_PUBLIC_LAYTEK_WIDGET_ORG_ID`
- `NEXT_PUBLIC_LAYTEK_WIDGET_SCRIPT_URL`
- `NEXT_PUBLIC_LAYTEK_WIDGET_APP_URL`

Then run Laytek and open homepage. Ask in widget:

1. `How much is iPhone 15 Pro 256GB and is it in stock?`
2. `What is the stock for MacBook Pro M4 16GB RAM?`
3. `What is the cheapest product you have?`
4. `Give me all laptop products and prices.`

Pass criteria:
- Widget answers match CSV values exactly.
- Currency remains `TND`.
- If question asks unknown product, assistant says it cannot find it instead of inventing data.

## 4) Quick fail triage

If answers are wrong:
- Re-check file status (`ready`).
- Re-upload CSV once (remove old duplicate if needed).
- Re-run 2 RAG Search Test prompts before widget prompts.

If widget does not appear:
- Verify org id is set in Laytek env.
- Verify script URL and widget app URL are reachable.
- Hard-refresh browser after env change.
