# Big Brain Transport Source → M TAI Transport Page Mapping

Date: 29 November 2026

Status: Phase 0 source-notice review. This document records what the Big Brain source actually says, what M TAI currently says, and what must not be invented.

## Source reviewed

- Page: `https://bigbraintz.com/transport`
- Rendered HTML does not contain the transport content; content is in the SPA bundle.
- Source bundle: `https://bigbraintz.com/assets/index-9Xfmb5wF.js`
- Local extraction used for review: `/tmp/opencode/bigbrain-index.js`
- The transport source text starts at `xr=[` in the bundle.

## Big Brain source text

### Hero

- Eyebrow: `Transport platform`
- Title: `Every truck, trailer and tricycle in Tanzania, moving on one platform.`
- Text: `M TAI Transport connects customers who need cargo moved with transporters who can move it, from a farm to a market, a shop to a doorstep, or a port to an upcountry town. Post it, carry it, get paid.`
- Primary CTA: `Register as a Transporter` → `/contact`
- Secondary CTA: `Get the App` → `#download`

### Categories

Source order and exact text:

| Category | Source description |
|---|---|
| Motorcycle | `Boda riders handling quick, local drop-offs across town.` |
| Small Van | `Compact loads, market runs and same-day city deliveries.` |
| Lorry | `Mid-size cargo moving between regions and upcountry routes.` |
| Semi-Trailer | `Bulk freight and heavy consignments on long-haul highways.` |
| Train | `Scheduled rail freight for high-volume, cross-country cargo.` |
| Ship | `Port-to-port and coastal freight for import and export cargo.` |
| Plane | `Time-critical or high-value cargo moving across long distances.` |

### “How cargo moves on M TAI” steps

1. `Cargo is posted` — customer posts cargo with size or quantity, value, pickup point and destination.
2. `Details are attached` — purchase receipts, item photos or extra explanation are attached before acceptance.
3. `Transporters respond` — every registered transporter on the route can view the posting and respond with an offer.
4. `Job is confirmed` — `The customer selects a transporter, the job is confirmed in the app, and pickup details are shared.`
5. `Cargo moves` — transporter collects and moves cargo, tracked from pickup to delivery.
6. `Payment is settled` — payment is settled through M TAI once delivered and confirmed by the customer.

### Transporter benefits

- `A steady stream of cargo`
- `Every fleet size welcome`
- `Clear cargo details upfront`
- `Reliable, on-time payment`
- `A wider reach`
- `Manage jobs from your phone`

### Download / subscription

- Heading: `Subscribe, download M TAI, and start carrying cargo.`
- CTA: `Subscribe as a Transporter` → `/contact`
- App badges link to generic `https://play.google.com/store` and `https://www.apple.com/app-store/`.

## Current M TAI transport page mapping

| Item | Current state | Required Phase 1 action |
|---|---|---|
| Hero title | `Every Cargo. Every Route. One Connected Platform.` | Keep; broader than source but consistent with approved M TAI wording. |
| Hero copy | Motorcycle → aircraft examples, farm/market/doorstep/Zanzibar/China examples. | Keep; aligns with source meaning. |
| Post-cargo CTA | `/register/customer` | Change to `/contact` to match source’s contact-led transport CTA. |
| Transporter CTA | `/register/seller` | Change to `/contact`; `/register/seller` is a business-seller registration path, not the source CTA. |
| Categories | Motorcycles/Tricycles, Vans, Lorries, Semi-Trailers, Trains, Ships, Aircraft. | Add `Mail`; keep existing road/vehicle, rail, sea and air coverage. |
| Services | Get Fast, Normal Delivery, `Don't Worry / Usihofu`, `Door-to-Door Delivery`. | Use exact labels `Don't Worry` and `Door-to-Door`. Keep Get Fast/Normal Delivery labels; do not add time promises. |
| How it works | Customer posts, cargo board, transporter accepts, cargo moves, inspect/confirm, completion code. | Keep as M TAI-specific workflow, but do not claim it is copied from Big Brain. |
| Incident/inspection notice | Generic problem-resolution note exists; no incident-reporting instruction. | Replace/extend with the short notice below. |
| Store badges | Existing M TAI page does not use the generic Big Brain badge URLs. | Do not copy generic store homepages; wait for official URLs. |

## Required short notice

Use this exact public notice in EN, with an accurate Swahili translation in `sw.json`:

> M TAI provides transport and delivery options across available service categories, including road, mail, air, sea and rail. Available options may include Get Fast, Normal Delivery, Don't Worry and Door-to-Door. Please inspect your goods before sharing the Delivery Completion Code. If an accident, breakdown, theft or other incident occurs, report it through the M TAI Incident Reporting feature and follow the instructions shown in the app.

Do not add promises about delivery time, insurance, compensation, automatic refunds or liability.

## Missing from Big Brain source

The following are **not present** in the reviewed source bundle and must be attributed to the owner-supplied M TAI specifications, not to Big Brain:

- `Get Fast`
- `Normal Delivery`
- `Don't Worry`
- `Door-to-Door`
- Delivery Completion Code / inspection-before-code instruction
- Incident reporting, accident/breakdown/theft workflow
- Vehicle condition percentages
- Cargo damage percentages
- Cargo shifting, second transporter, fees, responsibility or deductions
- `mail` transport category
- Official M TAI app-store URLs

## Unclear or inconsistent source items

1. **Selection model conflict.** Source step 4 says the customer selects a transporter. Implemented M TAI dispatch auto-offers the nearest eligible online transporter. Do not silently replace one with the other; owner decision required.
2. **Source category list vs owner list.** Source has seven vehicle categories and no `mail`; owner requires road/vehicle, mail, air, sea and rail. Implement the owner list while keeping useful vehicle detail.
3. **Service labels absent from source.** The four owner service labels are exact strings, but their customer promises are not defined. Do not elaborate beyond neutral descriptions.
4. **Store badges.** Source uses generic store homepages. Official M TAI listings are not confirmed; do not reuse those links.
5. **Payment wording.** Source says payment is settled through M TAI after confirmation; current checkout/payment workflows are separate. Do not claim settlement timing that the application does not implement.
6. **Incident workflow absent from source.** The public notice may mention Incident Reporting because the owner specification requires it; detailed workflow belongs in the authenticated app after approval.

## Phase 1 mapping decisions

- Change both public transport CTAs to `/contact`.
- Use exact labels `Don't Worry` and `Door-to-Door`.
- Add `Mail` to transport categories in EN/SW.
- Add the short inspection/incident notice in EN/SW.
- Do not implement incident report forms, cargo shifting, fault, fees or completion-code lifecycle in Phase 1.
- Keep existing backend delivery statuses and align customer mobile labels to `accepted`/`in_transit`.

## Deferred source-derived work

- Confirm official store URLs before replacing app badges/CTAs.
- Decide whether customer transporter selection must replace or augment auto-offer dispatch.
- Confirm which categories are bookable at launch.
- Obtain owner approval for service definitions and incident workflow labels before building forms and permissions.
