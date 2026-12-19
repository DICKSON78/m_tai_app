# Phase 0 — Decision Register

Date: 29 November 2026

Status: Phase 0 gate for the four newly supplied specifications. Confirmed decisions below may be implemented. Items marked **Owner confirmation required** must not be hard-coded as binding policy.

## Source inputs

- `M_TAI_Create_Order_Developer_Design.docx`
- `M_TAI_Developer_Requirements_Resent.docx`
- `M_TAI_Social_Shop_Developer_Requirements.docx`
- `M_TAI_Transport_Developer_Requirements.docx`
- Existing dispatch decisions from the completed Uber-style transporter-load work.
- Big Brain transport source: `https://bigbraintz.com/transport` and its JS bundle `https://bigbraintz.com/assets/index-9Xfmb5wF.js`.

## Confirmed product / dispatch decisions

| ID | Decision | Implementation rule |
|---|---|---|
| D-01 | Production domains remain `mtai.co.tz` and `www.mtai.co.tz`. | Do not change public URLs or deploy to a staging domain. |
| D-02 | Deploy target is `root@167.99.11.244:/var/www/mtai/`. | Keep existing deployment path and asset workflow. |
| D-03 | Contact details are fixed. | `+255 713 646 300`, `info@bigbraintz.com`, `www.bigbraintz.com`, `Dar es Salaam Tanzania`, `Victory Kilindo`. |
| D-04 | Use `CPA. Alfaksa Boniface` with the dot. | Do not remove or rename the `CPA.` prefix. |
| D-05 | Logo source is `logo_mpya.jpeg`; web logo is `/img/logo-mpya.png`. | Do not switch back to `logo_new.jpeg`. |
| D-06 | Currency is TZS only. | Do not offer USD/KES or other currencies in customer-facing flows. |
| D-07 | No emoji as icons. | Use SVG/icon components, not emoji glyphs. |
| D-08 | Users must be able to create accounts. | Do not remove or gate normal registration. |
| D-09 | Delivery work extends existing `mtai-mobile`; do not create a new app. | All mobile changes stay in `mtai-mobile`. |
| D-10 | Delivery is `pending` while offered. | `transporter_id` marks the active offer; `offer_expires_at` bounds the response. |
| D-11 | Explicit acceptance sets delivery status to `accepted`. | Reject/expire releases the offer for re-offer to the next eligible online transporter. |
| D-12 | Matching uses Haversine distance from `pickup_latitude` / `pickup_longitude`. | Fallback: region match, then first online driver. |
| D-13 | Offer timing is fixed. | `OFFER_SECONDS=120`, `MAX_RADIUS_KM=60`. |
| D-14 | Push uses existing `PushNotificationController::sendNotification()`. | Type `delivery_update`, status `offered`, link `/(transporter)/delivery-request?id=...`, plus `UserNotification`. |
| D-15 | Mobile stays push taps + polling + pull-to-refresh + action refetch. | No websockets, Pusher or FCM in this phase. |
| D-16 | Driver dashboard polls offers every 5s and reports location every 15s. | Keep existing intervals. |
| D-17 | Backend delivery statuses are `pending`, `accepted`, `in_transit`, `delivered`, `cancelled`. | Customer mobile must not use `assigned` or `picked_up` for backend-backed flows. |
| D-18 | Transport CTA matches Big Brain source. | Public transport CTA targets `/contact`, not `/register/seller`. |
| D-19 | Exact service labels are `Don't Worry` and `Door-to-Door`. | Use these labels consistently in EN/SW transport copy. |
| D-20 | Public transport categories must include road/vehicle, mail, air, sea and rail. | Launch availability/booking per category remains an owner decision. |
| D-21 | Public copy must tell customers to inspect goods before giving the Delivery Completion Code. | Keep the notice short; detailed workflow belongs in the app. |
| D-22 | No auto cargo shifting, auto fault, auto deduction or unpublished active completion codes. | Incident work must preserve approval, audit and linkage. |

## Confirmed Phase 1 implementation decisions

| ID | Decision | Implementation rule |
|---|---|---|
| P1-01 | Public marketplace APIs return explicit DTO resources. | Exclude `buying_price`, internal `quantity`, `payment_code`, `bank_account_number`, `opening_capital` and `settings`. Protected `/api/shop/products` keeps its existing consumer fields. |
| P1-02 | Public shop/product endpoints only expose active, published businesses. | Enforce `businesses.status='active'` and `is_published=true`; published products must not be drafts. |
| P1-03 | Checkout also enforces active/published business state. | Reject checkout for dormant, suspended, unpublished or missing businesses before any stock movement. |
| P1-04 | Checkout is idempotent. | Accept `Idempotency-Key` header or `idempotency_key` body; auto-fingerprint when absent; replay completed responses; release failed/old pending records. |
| P1-05 | Catalog price is authoritative at checkout. | Use current selling/retail/wholesale price by `price_type`; reject a client-supplied price that differs from the catalog price. |
| P1-06 | Customer delivery status flow is `pending → accepted → in_transit → delivered`. | Remove `picked_up`/`assigned` as customer-facing backend statuses. |
| P1-07 | Phase 1 does not change stock movement timing or introduce incident/completion-code behavior. | Stock still decrements at submission; workflow changes are later phases. |

## Confirmed Phase 2A implementation decisions

| ID | Decision | Implementation rule |
|---|---|---|
| P2A-01 | Create Order is store-scoped. | `POST /api/shops/{business}/orders` accepts products only from the entered store; mixed-store carts are rejected. |
| P2A-02 | A published product listing is not stock confirmation. | Checkout accepts listed products with zero or insufficient recorded stock; the store confirms after submission. |
| P2A-03 | Submission does not move inventory. | Checkout creates order items as `pending` with no `sale` stock movement and no stock decrement. |
| P2A-04 | Store feedback is per order item. | Owner/employee confirms every item as `available`, `partially_available` or `out_of_stock` with a confirmed quantity. |
| P2A-05 | Stock deduction follows confirmation. | Deduct `min(confirmed_quantity, recorded stock)`; externally sourced remainder is recorded as confirmed but never drives stock negative. |
| P2A-06 | Confirmation is idempotent and revisable. | Repeat confirmation does not double-deduct; revisions adjust the difference and write an audit movement. |
| P2A-07 | Cancellation restores only what was deducted. | `sale_return` uses `deducted_quantity`, not the originally requested quantity. |
| P2A-08 | Legacy orders keep their original stock state. | Migration marks active pre-Phase-2A items as already deducted so cancellations can still restore stock. |
| P2A-09 | Units, Excel upload, saved templates, 30-day hiding and trusted stock view are deferred. | Do not invent schema or policy for unresolved Create Order items. |

## Confirmed Phase 3A implementation decisions

| ID | Decision | Implementation rule |
|---|---|---|
| P3A-01 | Normal customer accounts stay free and open. | Do not gate `/register/customer` or personal customer shopping behind a subscription. |
| P3A-02 | Person identity and shop identity stay separate. | `users` and `businesses` remain distinct; account context reports ownership links without merging records. |
| P3A-03 | Phone numbers are canonicalised for authentication. | Strip separators; convert Tanzania `+255`/`255` to `0` + 9 digits on new registration; keep other `+dial` forms; login and duplicate checks also match legacy stored `+255`/`255` records. |
| P3A-04 | Account context is read-only. | `GET /api/account-context` returns explicit non-confidential user, business and subscription facts only. |
| P3A-05 | No subscription lifecycle policy is inferred. | Report stored `active|expired|suspended` status and dates as-is; do not derive GRACE/WARNING/DORMANT state, deadlines, hidden storefronts or feature blocking. |
| P3A-06 | Deferred Phase 3 items stay untouched. | Guest Device, Du4Me sessions, OTP/approval, purchasing-list upload, new staff roles/order claims, tablet isolation, multi-shop subscription policy and renewal pricing are not implemented. |
| P3A-07 | Personal customer mode is independent of business subscription. | An expired or suspended business subscription does not block personal customer ordering. |

## Confirmed Phase 3B implementation decisions

| ID | Decision | Implementation rule |
|---|---|---|
| P3B-01 | Personal shopping is an explicit mode, not a stored role change. | Callers use the `/api/personal/*` family; the user's `role`, `current_business_id` and `active_business_id` are not changed. |
| P3B-02 | Any active authenticated user may use personal shopping. | `business_owner`, `employee`, `transporter`, `customer` and other roles can check out personally and read their own personal orders/deliveries/wishlist. |
| P3B-03 | Personal shopping is independent of business subscription state. | Do not check, derive or enforce subscription status before personal checkout or personal reads. |
| P3B-04 | Existing `/api/customer/*` endpoints remain unchanged for backward compatibility. | Do not relax their `role:customer` middleware; add parallel personal endpoints instead. |
| P3B-05 | Only explicit personal checkout links the buyer's user ID. | `/api/personal/checkout` and `/api/personal/shops/{business}/orders` create/link `Customer.user_id` and set `is_guest=false`; generic `/api/orders/checkout` and employee POS behavior stay unchanged. |
| P3B-06 | Business-context permissions stay role-scoped. | Owner/employee/admin routes and middleware are untouched; personal access never grants business management rights. |
| P3B-07 | UI mode switching and tablet/Guest Device behavior remain deferred. | This slice proves server-side capability first; no nav, device session or Du4Me behavior is added. |

## Confirmed Phase 3C implementation decisions

| ID | Decision | Implementation rule |
|---|---|---|
| P3C-01 | Personal mode is an explicit UI context. | Web uses `/personal/*` routes; mobile uses an in-memory mode flag. Neither changes stored `role`, `current_business_id` or `active_business_id`. |
| P3C-02 | Entry is from the signed-in user's normal dashboard/menu; exit returns to the role dashboard. | No new login screen, credential flow or role promotion is added. |
| P3C-03 | Personal screens reuse the existing customer screens. | Only role-gated customer API paths are remapped to `/api/personal/*`; public and generic endpoints stay unchanged. |
| P3C-04 | Legacy customer behavior stays unchanged. | `/customer/*` routes and existing customer API calls keep their original paths when not in personal mode. |
| P3C-05 | Mobile personal mode is not persisted. | App restart and logout return the user to the normal role home; no personal-mode token or device identity is stored. |
| P3C-06 | Du4Me, Guest Device, OTP approval, purchasing-list upload, tablet isolation and subscription lifecycle remain out of scope. | Do not infer or implement those policies in this UI slice. |
| P3C-07 | Personal wishlist API surface must match the personal-mode client remap. | Add `/api/personal/wishlist` add/check/remove routes reusing the existing ownership-scoped `WishlistController`; no new wishlist policy. |

## Confirmed Phase 4A implementation decisions

| ID | Decision | Implementation rule |
|---|---|---|
| P4A-01 | Shared shop links carry public-only Open Graph metadata. | `/marketplace/{businessId}` injects active, published shop name, category/location and logo URL into `app.blade.php`; suspended/unpublished/missing shops render neutral unavailable metadata. |
| P4A-02 | Owners share shops from existing web and mobile screens without redesign. | Web (`BusinessDetailPage`, `BusinessListPage`) and mobile (`(owner)/(tabs)/profile`) provide `Share My Shop` for active, published shops using `/marketplace/{id}`. |
| P4A-03 | Post-auth redirect from social shop `BUY` preserves destination safely. | `LoginPage`, `RegisterTypePage` and `RegisterCustomerPage` accept internal-only `?redirect=` targets validated against open redirects. |
| P4A-04 | Store-scoped Create Order UI is available in both web and mobile shop views. | Web (`ShopDetailPage`) and mobile (`(customer)/shop-detail`) offer `Browse & Add to Cart` and `Create Order` using store-only catalog search (`include_out_of_stock=1`), grey unit price text, `Not listed in this store`, `Preview Order` and `Submit Without Preview` posting to `/api/shops/{business}/orders` (or `/api/personal/shops/{business}/orders`). |
| P4A-05 | Deferred Social Shop items remain untouched. | Official Play Store / App Store listing URLs, Facebook/X/Apple OAuth app credentials, deferred deep-linking providers and analytics dashboards remain gated on owner confirmation. |

## Confirmed Phase 8 implementation decisions

| ID | Decision | Implementation rule |
|---|---|---|
| P8-01 | Delivery Completion Code is held by the receiver (Transport spec §7, owner-confirmed 2026-12-18). | Only the receiver (customer user, business owner or admin) can issue/see the code, after an "inspect your goods" notice. The assigned transporter (or admin) enters it while `in_transit`. Code is stored encrypted, hidden from every other JSON response, 24h expiry, single use; admin can invalidate (D-10). `delivered` is unreachable without the code once a transporter is assigned. |
| P8-02 | Incident form and statuses follow Transport spec §3–4 (supersedes D-11 status list). | Types accident/breakdown/theft/other (other requires description); vehicle condition 25/50/75/100, cargo damage 0–100, cargo status safe/damaged/missing/unknown, vehicle identifier (defaults to transporter plate), GPS or text location, up to 10 evidence files. Statuses: submitted, under_review, more_info_required, approved_for_shifting, not_approved, in_progress, resolved, disputed. Legacy reported/reviewing mapped. Any signed-in user may report by delivery reference (witness) and sees only their own report. |
| P8-03 | Incident history is append-only. | Every submit/respond/review/dispute/shift/fee/responsibility action writes a `delivery_incident_updates` row; fee amounts are `delivery_fee_events` rows and are never overwritten. Resolved incidents are locked. |
| P8-04 | Cargo shifting creates a linked second leg only after admin approval (D-12). | Admin sets `approved_for_shifting`, then explicitly creates the next leg: leg 1 → `transferred` (code cleared), leg 2 is a new pending delivery linked by `parent_delivery_id`/`incident_id`, pickup = incident location, offered to transporters other than the first. A breakdown report alone never creates a leg. |
| P8-05 | Shifting fees, deductions and loading cost are records only. | Leg-2 transporter files a handover report (cargo condition, reported fee); admin assesses/approves/rejects fees; deduction only for `first_transporter` and ≤ approved fees; blocked while disputed. Customer verifies or disputes the initial loading cost. No automatic charge or payout. |
| P8-06 | Transporter choice UI (D-09). | Receiver sees available transporters ranked online → distance → rating with a "Suggested" label and no phone numbers; choosing sends an offer the transporter must accept. Implemented on mobile customer, web customer and web owner. |
| P8-07 | Subscription closure notice and dormancy (Requirements §9–10, D-17). | States active / grace / warning (last 3 days of grace) / dormant at end_date + 7 days 23:59:59 EAT. Warning shows a bilingual notice with exact date/time on shop pages; dormant shops are excluded from search/listing/OG metadata and checkout returns 422. Owner personal shopping elsewhere stays allowed (P3A-07). |
| P8-08 | Saved Orders are per customer + per store (Create Order §7). | Lists never cross stores; loading gives an editable working copy (Save Changes / Ignore Changes / Save New). Lines whose product is later hidden stay in the template as `hidden_items` but are excluded from the orderable list. |
| P8-09 | Staff order claims (Requirements §8). | Claim is an atomic conditional update (409 if taken); stages move forward only (preparing → packed → ready); claimer or owner can release; each action is audit-logged. |
| P8-10 | Transporter mobile app matches the customer app design. | Tabs Home / Jobs / Reports / Profile using the shared theme; detail screens hidden from the tab bar; routes pushed with their group to avoid customer/transporter path collisions. |
| P8-11 | Still owner decisions (not implemented as policy). | Meaning of the 25/50/75/100 scale beyond "as reported", fee amount rules, appeal process, selling units/pack conversion, Excel upload, 30-day OOS timer, trusted stock, Du4Me OTP redesign, extra OAuth providers, mobile-money integration. |

## Confirmed Phase 9 implementation decisions

| ID | Decision | Implementation rule |
| --- | --- | --- |
| P9-01 | Designed dialogs everywhere (owner request 2026-12-19). | No `window.confirm/alert` or native `Alert.alert`: mobile uses `DialogHost` (confirm/info/success/error, optional detail rows), web uses `services/dialog.js` with a global `alert` override for legacy calls. |
| P9-02 | English is the default language; Swahili is an option. | API: `X-Locale` header → `users.locale` → session → `Accept-Language` only when it starts with `sw` → `en`; English source strings with `lang/sw.json`. Web detects only the saved choice. Mobile uses i18next with English-text keys, saves the choice on the device and the account, and sends `X-Locale`. |
| P9-03 | Live map on OpenStreetMap (owner choice). | Leaflet + OSM tiles, OSRM route with straight-line fallback, Nominatim geocoding limited to Tanzania. `GET /deliveries/{d}/tracking` only for receiver, assigned transporter or admin; phone only while live; ETA = 1.3 × straight line at 25 km/h. Polls every 15 s (D-16). The public OSRM/Nominatim/tile servers are demo services; production needs its own or a paid provider. |
| P9-04 | Continue with Google on web and Android. | Firebase ID token → `POST /auth/google`. Android needs the app's SHA-1/SHA-256 registered in Firebase, `google-services.json` and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`; until then the Android button reports "not configured". Facebook/X/Apple stay deferred (D-07). |
| P9-05 | Dormant shops can still fulfil orders placed before dormancy (Req §10/§14). | `SubscriptionReadOnlyMiddleware` allows owner delivery create/update for orders created before `dormant_at`; new orders, products and stock edits stay blocked. Checkout shows the closure notice for each shop in the cart. |
| P9-06 | 30-day out-of-stock visibility (Create Order §8). | `products.out_of_stock_since` is set when stock reaches 0 and cleared on restock (both audited). Days 1–29 stay listed; from day 30 the product is hidden from customers, search and new orders. Nothing is deleted. `is_discontinued` is separate from zero stock. Hourly sweep command. |
| P9-07 | Trusted Customer Stock View (Create Order §9). | Owner issues a code bound to one customer, optionally expiring, revocable. The customer sees name + In/Out of stock only (no quantities, cost or margin). Code entry throttled 6/min and audited. |
| P9-08 | Selling units have their own merchant price (Create Order §2/§4, D-19). | `product_units` (label, price, optional pack size, default). Checkout prices by the chosen unit, otherwise the default unit; order items keep unit label and pack size; stock confirmation deducts qty × pack size. No automatic conversion between units. |
| P9-09 | Excel/CSV upload in Create Order is preview-only (Create Order §3, D-14). | `POST /shops/{business}/orders/import` matches only that store's visible products and returns matched / not listed / ambiguous rows; nothing is submitted until the customer confirms in the preview. A CSV template is downloadable. |
| P9-10 | Guest Device (Req §3–4). | Login option "Shared or borrowed device": token kept in memory (mobile) or sessionStorage (web), 12 h token, server-side sign-out after 10 min idle (401 `guest_idle_timeout`), local cart/cache cleared on sign-out. Every user can list devices and sign out one or all others (`/sessions`). |
| P9-11 | Du4Me assisted purchasing (Req §5–6). | Initiators: owner or employee of the selling shop only. Customer located by Customer ID (`user_code`) or Shop ID (`business_code`, resolves to the shop owner); assistant sees masked name + city only. Authorization: in-app Approve, or a 6-digit code shown only in the customer's app (10 min, 5 attempts, single use, never returned to the assistant). Workspace: that shop's catalogue only, 60 min. The customer reviews and confirms (or sends back) within 24 h; the order is then created in the customer's name through the normal store checkout with `placed_by` and `assisted_session_id`, and the session closes. No customer token, orders, history, profile or balances are ever exposed. The existing D-13 flow remains as "Request a purchase". |
| P9-12 | Still deferred. | Facebook/X/Apple login, store deep links, mobile-money settlement integration, Du4Me purchasing-list upload, mobile owner selling-units editor (units are edited on the web product form). |

## Source conflicts, gaps and unclear items

| ID | Finding | Treatment |
|---|---|---|
| S-01 | Big Brain source says “The customer selects a transporter”; M TAI dispatch auto-offers the nearest online transporter. | Preserve current dispatch behavior; escalate as a product conflict before any selection UI is added. |
| S-02 | Big Brain source has no `Get Fast`, `Normal Delivery`, `Don't Worry`, `Door-to-Door`, inspection, incident, completion-code, fee or dispute copy. | Do not claim these are sourced from Big Brain. Use exact owner-supplied labels and the short notice from the transport specification. |
| S-03 | Big Brain source has no `mail` category; it lists Motorcycle, Small Van, Lorry, Semi-Trailer, Train, Ship and Plane. | Add `Mail` because the owner specification requires it; mark availability for confirmation. |
| S-04 | Big Brain app badges point to generic store homepages, not official M TAI listings. | Do not copy those URLs. Official store URLs still require owner confirmation. |
| S-05 | Big Brain source has no transport notice about incidents or inspection. | Add the short notice from the supplied specification; do not invent escalation, insurance or compensation claims. |
| S-06 | `Don't Worry` and `Door-to-Door` are owner-supplied exact labels but absent from the source bundle. | Implement labels only; do not expand their promise until confirmed. |

## Open decisions — owner confirmation required

### Create Order / purchasing

- Store type is Wholesale **or** Retail at registration; confirm current database mapping and whether owners can change it.
- Selling units and per-unit prices are merchant-entered; confirm where units are stored (variants, separate table or product fields).
- Unit pack conversion example `1 carton = 24 pieces`; confirm required precision and stock accounting behavior.
- Confirm the 30-day out-of-stock visibility timer source event and whether it can be reset legitimately on replenishment.
- Confirm trusted customer stock-view code issuance, revocation and security rules.
- Confirm Excel upload schema and “Not Found” reporting format.
- Confirm saved-order behavior when a product is hidden/discontinued.

### Registration / Guest Device / Du4Me / subscription

- Du4Me closure point: submission, customer approval or verified payment.
- Whether Du4Me may upload an external purchasing list/file, or only create a new order manually/form-based.
- Customer approval method when the customer phone is offline or no smartphone is available.
- Exact grace cutoff, billing anchor, timezone and behavior for orders pending at dormancy.
- Which business-management features remain read-only during dormancy.
- Whether one subscription covers multiple shops or is per shop.
- Who may initiate Du4Me: shop staff only, any authorized user, or both.
- How the shop tablet isolates sessions in low-connectivity environments.

### Social shop / deep links / OAuth

- Official Play Store and App Store listing URLs.
- Which OAuth providers to launch: Facebook is requested; X, Google and Apple are conditional.
- Provider developer approvals, redirect URIs, privacy permissions and supported OS versions.
- Deferred-deep-link mechanism and fallback continuation-code rules.
- Analytics event names/storage and abuse-report handling.
- Confirmation that BUY requires the installed app for this product decision.

### Transport incidents / cargo shifting

- Meaning of vehicle condition percentages 25/50/75/100.
- Incident response/approval timing and escalation targets, if any.
- Which transport categories are operational at launch and bookable in M TAI.
- Exact promise and inclusions for `Don't Worry`.
- Shifting fee calculation, evidence requirements and limits/rates.
- Responsibility decision-maker, appeal process, notification and deduction-release rules.
- Initial loading cost verification screen, dispute path and proof requirements.
- Theft/police/insurer escalation guidance.
- Completion-code issue, expiry, reissue and invalidation rules for transferred or disputed legs.
- Incident-data visibility by role, especially evidence, personal data and cost/responsibility decisions.

## Guardrails for all later phases

- Do not publish internal business mechanisms, confidential strategy or unnecessary operational detail on public pages.
- Do not promise availability, delivery time, insurance, compensation, refunds or liability outcomes without explicit approval.
- Do not auto-shift cargo, auto-assign fault or auto-deduct fees from an incident report.
- Do not erase original transport history when creating a second leg.
- Preserve audit records: reporter/reviewer identity, timestamps, old/new values and reasons.
- Keep detailed workflow logic in authenticated app screens, not in long public notices.

## Confirmed owner defaults (2026-05-13, user-approved for implementation)

User instruction: "Tumia default hizi" + "social login acha google kwanza peke yake". These defaults unblock implementation; they remain product defaults and can be revised by later owner decision.

| ID | Decision | Implementation rule |
|---|---|---|
| D-07 | Social login scope is Google only for now. | Do not expose/enable Facebook/X/Apple login until credentials and owner approval exist. Existing non-Google social buttons/flows must be hidden or disabled safely. |
| D-08 | Store links use normal HTTPS links; deep links/analytics deferred. | No fake Play/App Store URLs, no fake deep-link provider, no analytics provider integration until selected. Share links remain `https://www.mtai.co.tz/marketplace/{id}` (and existing web paths). |
| D-09 | Transport selection is customer-visible. | Customer can choose an available/quoted transporter; M-TAI may rank/suggest only. No hidden reassignment. Existing auto-offer backend may remain as fallback suggestion, but UI must not claim customer had no choice when choice is shown. |
| D-10 | Delivery completion uses one-time completion code/POD confirmation. | Completion requires receiver confirmation. System issues one-time code (OTP-style) at handover context; code expires after 24 hours, single-use, reissue/invalidate by admin/support, invalid after successful use. Optional photo/signature/GPS evidence may be attached. No unpublished active codes. |
| D-11 | Incidents are manual records, never auto-enforced. | Incident report captures time/location, parties, vehicle/cargo condition percent (25/50/75/100 as reported values), photos, notes, police/insurer references. Statuses: reported/reviewing/resolved/disputed. No auto-fault, no auto-deduction, no auto cargo shifting. |
| D-12 | Cargo shifting/cost responsibility is manual and evidenced. | Any cargo shift requires explicit recorded approval by responsible party. Fees/cost responsibility are recorded by support/admin after evidence/contract review; no automatic charge. |
| D-13 | Du4Me closes on receiver confirmation. | Du4Me/requested-purchase flow closes only after customer confirms receipt/acceptance. Before that status remains in-progress. |
| D-14 | External purchase list upload is attachment-only. | Allow PDF/image/CSV attachment for review; do not auto-import into stock/orders without explicit confirmation. |
| D-15 | Offline approval uses recorded reference, no silent commit. | Staff may record a system-issued reference/OTP after connectivity returns; no offline silent mutation/approval. |
| D-16 | Tablet/session isolation requires separate sessions. | Each device/session uses its own login; logout/PIN lock required before another user uses the session. No shared always-on session for sensitive actions. |
| D-17 | Subscription defaults (TZS, mobile-money reality). | Monthly TZS whole-number plans. Renewal is a fresh approval/payment prompt. Billing anchor = subscription start date. Grace = 7 days after due date, EAT cutoff 23:59:59. Reminders before due, due day, day 2, day 6. After grace business becomes read-only (view/report/history allowed; no new order/sale/stock-changing transaction) until paid. Data retained 90 days after suspension before deletion workflow. |
| D-18 | Multi-shop subscription default. | Each business/shop has its own subscription by default. Group billing deferred. |
| D-19 | Create-order defaults. | No hidden pack/unit auto-conversion. Product uses registered selling unit; wholesale/retail handled as explicit price tiers/labels where configured, not silent conversion. Out-of-stock items are not auto-deleted by timer; they remain records and are hidden from public listing when stock is unavailable. Trusted-stock code and Excel bulk upload remain manual/admin-assisted until schema is finalized. |
