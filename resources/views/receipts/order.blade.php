@php
    /*
     | Order receipt -- 80mm thermal slip: black and white, monospace, the
     | M-TAI logo on top and the business's own name and contacts under it.
     | The page height is set by ReceiptController from the number of lines.
     */
    $business = $receipt['business'];
    $meta = $receipt['order'];
    $page_height_mm = $page_height_mm ?? 200;
@endphp
<!doctype html><html><head><meta charset=utf-8><title>Receipt {{ $meta['transaction_code'] }}</title><style>
@page{size:80mm {{ $page_height_mm }}mm;margin:0}
@include('pdf.partials.fonts')
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'DejaVu Sans Mono','Courier New',monospace;color:#000;font-size:8.4pt;line-height:1.45;width:72mm;margin:0 auto;padding:5mm 0 6mm}
.c{text-align:center}.b{font-weight:700}.r{text-align:right}
.logo{height:16mm}.logowrap{text-align:center;margin-bottom:2mm}
.name{font-family:'Poppins',sans-serif;font-size:12.5pt;font-weight:700;line-height:1.25}
.when{margin-top:1mm}.ttl{font-weight:700;letter-spacing:.3pt}
.dash{border-top:.3mm dashed #000;margin:1.6mm 0}
.dt{border-top:.25mm dotted #888;margin:.8mm 0 .6mm}
.dots{border-top:.7mm dotted #000;margin:2.4mm 0}
table{width:100%;border-collapse:collapse}td{padding:.6mm 0;vertical-align:top}td.r{text-align:right;white-space:nowrap;padding-left:2mm}
.row td{padding:1mm 0}
.tot td{font-size:11.5pt;font-weight:700;padding:1mm 0}
.sm{font-size:7.4pt}
</style></head><body>
<div class=logowrap><img class=logo src="data:image/png;base64,{{ \App\Helpers\Branding::logoDataUri() }}" alt="M-TAI"></div>
<div class="c name">{{ $business['name'] ?: 'M-TAI' }}</div>
@if (filled($business['address'] ?? null))<div class="c sm">{{ $business['address'] }}</div>@endif
@if (filled($business['phone'] ?? null))<div class="c sm">{{ $business['phone'] }}</div>@endif
<div class="c when">{{ $meta['date'] }}</div>
<div class="c ttl">SALES RECEIPT</div>
<div class=dash></div>
<div>Receipt No: {{ $meta['transaction_code'] }}</div>
@if (filled($receipt['customer'] ?? null))<div>Customer: {{ $receipt['customer'] }}</div>@endif
<div>Status: {{ ucfirst(str_replace('_', ' ', (string) $meta['status'])) }}</div>
<div class=dash></div>
@foreach ($receipt['items'] as $item)
<div>{{ $item['name'] }}</div>
<table><tr><td></td><td class=r>{{ $item['quantity'] }}{{ filled($item['unit'] ?? null) ? ' '.$item['unit'] : '' }} x {{ $item['price'] }}</td></tr></table>
<table><tr><td></td><td class="r b">{{ $item['total'] }}</td></tr></table>
<div class=dt></div>
@endforeach
<table>
<tr class=row><td>Subtotal</td><td class=r>{{ $receipt['subtotal'] }}</td></tr>
@if ((float) str_replace(',', '', $receipt['discount']) > 0)<tr class=row><td>Discount</td><td class=r>-{{ $receipt['discount'] }}</td></tr>@endif
@if ((float) str_replace(',', '', $receipt['tax']) > 0)<tr class=row><td>Tax</td><td class=r>{{ $receipt['tax'] }}</td></tr>@endif
</table>
<div class=dots></div>
<table class=tot><tr><td>TOTAL TZS</td><td class=r>{{ $receipt['total'] }}</td></tr></table>
<div class=dots></div>
<table>
<tr class=row><td colspan=2>Payment: {{ $receipt['payment_label'] ?? $meta['payment_method'] }}</td></tr>
<tr class=row><td>Paid</td><td class=r>{{ $receipt['amount_paid'] }}</td></tr>
<tr class=row><td>Change</td><td class=r>{{ $receipt['change'] }}</td></tr>
</table>
<div class=dash></div>
<div class="c b">{{ $receipt['footer'] }}</div>
<div class="c sm">Powered by M-TAI</div>
</body></html>
