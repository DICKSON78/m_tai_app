@php
    /*
     | Customer invoice -- A4, black and white; the M-TAI logo is the only
     | colour, with the business's own name and contacts under it.
     */
    $money = fn ($v) => number_format((float) $v, 2);
    $currency = $invoice->currency_code ?: 'TZS';
    $balance = (float) $invoice->total - (float) $invoice->amount_paid;
    $status = strtoupper(match (true) {
        $balance <= 0 && (float) $invoice->total > 0 => 'paid',
        (float) $invoice->amount_paid > 0 => 'partly paid',
        default => (string) ($invoice->status ?: 'unpaid'),
    });
@endphp
<!doctype html><html><head><meta charset=utf-8><title>Invoice {{ $invoice->invoice_number }}</title><style>
@page{size:A4;margin:14mm 14mm 20mm 14mm}
@include('pdf.partials.a4')
</style></head><body>
<table class=top><tr>
 <td class=brand>@include('pdf.partials.brand', ['brand' => $brand])</td>
 <td class="tr ttl"><h1>INVOICE</h1><div class=no>{{ $invoice->invoice_number }}</div><span class=badge>{{ $status }}</span>
  <table class=meta>
   <tr><td>Issue date</td><td class=v>{{ $invoice->date?->format('d M Y') }}</td></tr>
   <tr><td>Due date</td><td class=v>{{ $invoice->due_date?->format('d M Y') }}</td></tr>
   <tr><td>Currency</td><td class=v>{{ $currency }}</td></tr>
  </table></td>
</tr></table>
<hr>
<table class=two><tr>
 <td><small class=lb>Bill to</small><div class=big>{{ $invoice->customer?->full_name ?? 'Customer' }}</div></td>
 <td><small class=lb>Contact</small>{{ $invoice->customer?->phone ?: '—' }}<br>{{ $invoice->customer?->email ?? '' }}</td>
</tr></table>
<table class=itm><colgroup><col style="width:42%"><col style="width:12%"><col style="width:16%"><col style="width:10%"><col style="width:20%"></colgroup>
 <tr><th>Description</th><th class=r>Qty</th><th class=r>Unit price</th><th class=r>Tax</th><th class=r>Total ({{ $currency }})</th></tr>
 @foreach ($invoice->items as $item)
 <tr><td>{{ $item->description }}</td><td class=r>{{ rtrim(rtrim(number_format((float) $item->quantity, 2), '0'), '.') }}</td><td class=r>{{ $money($item->unit_price) }}</td><td class=r>{{ rtrim(rtrim(number_format((float) $item->tax_rate, 1), '0'), '.') }}%</td><td class=r>{{ $money($item->amount) }}</td></tr>
 @endforeach
</table>
<table class=cols><tr>
 <td class=cl>
  <h3>Payment terms</h3>
  <div class=sub>Payment is due by {{ $invoice->due_date?->format('d M Y') }}. Please quote invoice {{ $invoice->invoice_number }} with your payment.</div>
  @if (filled($invoice->notes))<h3 style="margin-top:5mm">Notes</h3><div class=sub>{{ $invoice->notes }}</div>@endif
 </td><td class=cg></td>
 <td class=cr>
  <table class=led>
   <tr class=row><td class=lb>Subtotal</td><td class=am>{{ $money($invoice->subtotal) }}</td></tr>
   @if ((float) $invoice->discount_amount > 0)<tr class=row><td class=lb>Discount</td><td class=am>-{{ $money($invoice->discount_amount) }}</td></tr>@endif
   @if ((float) $invoice->tax_amount > 0)<tr class=row><td class=lb>Tax</td><td class=am>{{ $money($invoice->tax_amount) }}</td></tr>@endif
   <tr class=tot><td class=lb>TOTAL ({{ $currency }})</td><td class=am><span>{{ $money($invoice->total) }}</span></td></tr>
   <tr class=row><td class=lb>Paid</td><td class=am>{{ $money($invoice->amount_paid) }}</td></tr>
   <tr class="row bal"><td class=lb>Balance due</td><td class=am>{{ $money(max(0, $balance)) }}</td></tr>
  </table>
 </td></tr></table>
<div class=foot>{{ $brand['name'] ?? '' }}{{ filled($brand['phone'] ?? null) ? ' · '.$brand['phone'] : '' }} · Generated {{ now()->format('d M Y H:i') }} · Powered by M-TAI</div>
</body></html>
