# FreshFirst

FreshFirst is an offline-first web app for spaza shops and produce traders. It warns early about perishable stock at risk, uses FEFO depletion, and gives one suggested action per at-risk batch. All data stays on the device.

## Run locally

```bash
npm install
npm run dev
```

Open the shown URL in a browser. To test the production build and offline behaviour:

```bash
npm run build
npm run preview
```

## Tests

```bash
npm test
```

## Assumptions

- Prices are in South African rand.
- Stock and sales are stored in `localStorage`; no account or network is required after the first load.
- FEFO order uses expiry date, then the date the batch was received.
- A daily rate is the average sold over the last 7 calendar days, including zero-sale days and excluding sold-out days.
- With fewer than 3 days of history, FreshFirst uses the trader's estimate and labels it "Estimate".
- Best-before dates are quality guidance; use-by dates are safety limits. Food past a use-by date or spoiled food is never suggested for sale or donation.
- Money saved counts only discounted or bundle units that were actually sold.
- Sample data is seeded on the first load and is labelled "Sample".

## 2-minute pitch script

"FreshFirst helps a trader see tomorrow's loss today. It runs on the phone, even with no signal, and needs no login. On the Today screen, batches are sorted by money at risk, so the trader knows what to act on first. Each at-risk batch gets one suggested action: discount, bundle, move to the front, donate, or dispose. FEFO means the oldest safe stock sells first, and the forecast uses the last 7 days, including quiet days, so it does not hide slow stock. Best-before and use-by dates are treated differently: food past a use-by date or spoiled food can only be disposed of, never sold or donated. Before any discount or donation, FreshFirst asks for a visual condition check. The trader can create a reviewable WhatsApp surplus message for customers or nearby buyers. Money saved is only counted when discounted units are actually sold. Let me show the demo: tomatoes, bread, milk and spinach are sample data. We add a batch, record a sale, see the risk warning, apply a discount, create the WhatsApp message, then reload offline and the data is still there."
