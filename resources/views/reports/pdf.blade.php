@php
    /*
     | Business report -- A4, black and white; the M-TAI logo is the only
     | colour. Issued in the business's name. Revenue counts completed orders.
     */
    $currency = 'TZS';
    $money = fn ($v) => number_format((float) $v, 2);
    $qty = fn ($v) => rtrim(rtrim(number_format((float) $v, 2, '.', ','), '0'), '.');
    $s = $sales['summary'];
    $p = $profit['summary'];
    $methods = ['cash' => 'Cash', 'mobile_money' => 'Mobile money', 'card' => 'Card', 'bank_transfer' => 'Bank transfer', 'credit' => 'On credit'];
    $days = $from->diffInDays($to) + 1;
    $rangeLabel = $days === 1 ? 'DAILY' : ($days <= 7 ? 'WEEKLY' : ($days <= 31 ? 'MONTHLY' : 'CUSTOM'));
@endphp
<!doctype html><html><head><meta charset=utf-8><title>Business report</title><style>
@page{size:A4;margin:14mm 14mm 20mm 14mm}
@include('pdf.partials.a4')
.sec{margin-top:7mm}
.sec h3,.cols h3{text-transform:uppercase;letter-spacing:.6pt;font-size:8.4pt}
.kpi{width:100%;table-layout:fixed;margin-top:2mm;border:.38mm solid #000}
.kpi td{border:.3mm solid #000;padding:2.4mm 2.8mm;vertical-align:top}
.kpi small{display:block;color:#555;font-size:6.6pt;text-transform:uppercase;letter-spacing:.6pt}
.kpi b{display:block;font-size:11pt;font-weight:700;margin-top:.6mm}
.kpi span{display:block;color:#444;font-size:6.8pt;margin-top:.3mm}
</style></head><body>
<table class=top><tr>
 <td class=brand>@include('pdf.partials.brand', ['brand' => $brand])</td>
 <td class="tr ttl"><h1>REPORT</h1><div class=no>Business summary</div><span class=badge>{{ $rangeLabel }}</span>
  <table class=meta>
   <tr><td>Period</td><td class=v>{{ $from->format('d M Y') }} – {{ $to->format('d M Y') }}</td></tr>
   <tr><td>Generated</td><td class=v>{{ now()->format('d M Y, H:i') }}</td></tr>
   <tr><td>Currency</td><td class=v>{{ $currency }}</td></tr>
  </table></td>
</tr></table>
<hr>

<table class=kpi><tr>
 <td><small>Revenue</small><b>{{ $money($s['total_revenue']) }}</b><span>Completed orders</span></td>
 <td><small>Orders</small><b>{{ number_format((int) $s['total_orders']) }}</b><span>{{ number_format((int) $s['items_sold']) }} items sold</span></td>
 <td><small>Net profit</small><b>{{ $money($p['grand_daily_profit']) }}</b><span>Margin {{ $p['profit_margin'] }}%</span></td>
 <td><small>Average order</small><b>{{ $money($s['average_order_value']) }}</b><span>Per completed order</span></td>
</tr></table>

<table class=cols><tr>
 <td class=cl>
  <h3>Sales</h3>
  <table class=led>
   <tr class=row><td class=lb>Orders completed</td><td class=am>{{ number_format((int) $s['total_orders']) }}</td></tr>
   <tr class=row><td class=lb>Items sold</td><td class=am>{{ number_format((int) $s['items_sold']) }}</td></tr>
   <tr class=row><td class=lb>Discounts given</td><td class=am>({{ $money($s['total_discount']) }})</td></tr>
   <tr class=row><td class=lb>Tax collected</td><td class=am>{{ $money($s['total_tax']) }}</td></tr>
   <tr class=tot><td class=lb>REVENUE</td><td class=am><span>{{ $money($s['total_revenue']) }}</span></td></tr>
  </table>
 </td><td class=cg></td>
 <td class=cr>
  <h3>Profit &amp; loss</h3>
  <table class=led>
   <tr class=row><td class=lb>Revenue</td><td class=am>{{ $money($p['total_revenue']) }}</td></tr>
   <tr class=row><td class=lb>Cost of goods sold</td><td class=am>({{ $money($p['total_cost_of_goods']) }})</td></tr>
   <tr class="row bal"><td class=lb>Gross profit</td><td class=am>{{ $money($p['grand_total_profit']) }}</td></tr>
   <tr class=row><td class=lb>Expenses</td><td class=am>({{ $money($p['total_expenses']) }})</td></tr>
   <tr class=tot><td class=lb>NET PROFIT</td><td class=am><span>{{ $money($p['grand_daily_profit']) }}</span></td></tr>
  </table>
 </td></tr></table>

<div class=sec><h3>Top products</h3>
<table class=itm style="margin-top:2mm"> <tr><th style="width:8%">#</th><th style="width:52%">Product</th><th class=r style="width:18%">Units sold</th><th class=r style="width:22%">Sales ({{ $currency }})</th></tr>
 @forelse ($sales['top_products'] as $i => $product)
 <tr><td>{{ $i + 1 }}</td><td>{{ $product['product']['name'] ?? 'Product' }}</td><td class=r>{{ $qty($product['total_quantity']) }}</td><td class=r>{{ $money($product['total_revenue']) }}</td></tr>
 @empty
 <tr><td colspan=4>No sales in this period.</td></tr>
 @endforelse
</table></div>

<table class=cols><tr>
 <td class=cl>
  <h3>Expenses</h3>
  <table class=itm style="margin-top:2mm">   <tr><th style="width:60%">Category</th><th class=r style="width:40%">Amount ({{ $currency }})</th></tr>
   @forelse ($expenses as $expense)
   <tr><td>{{ $expense['name'] }}</td><td class=r>{{ $money($expense['amount']) }}</td></tr>
   @empty
   <tr><td colspan=2>No expenses recorded.</td></tr>
   @endforelse
   <tr class=sub><td>Total</td><td class=r>{{ $money(collect($expenses)->sum('amount')) }}</td></tr>
  </table>
 </td><td class=cg></td>
 <td class=cr>
  <h3>Payments received</h3>
  <table class=itm style="margin-top:2mm">   <tr><th style="width:44%">Method</th><th class=r style="width:16%">Count</th><th class=r style="width:40%">Amount</th></tr>
   @forelse ($sales['by_payment_method'] as $m)
   <tr><td>{{ $methods[$m['method']] ?? ucfirst(str_replace('_', ' ', (string) $m['method'])) }}</td><td class=r>{{ (int) $m['count'] }}</td><td class=r>{{ $money($m['total']) }}</td></tr>
   @empty
   <tr><td colspan=3>No payments recorded.</td></tr>
   @endforelse
  </table>
 </td></tr></table>

@if (count($profit['by_period']) > 1)
<div class=sec><h3>By period</h3>
<table class=itm style="margin-top:2mm"> <tr><th style="width:20%">Period</th><th class=r style="width:20%">Revenue</th><th class=r style="width:20%">Cost of goods</th><th class=r style="width:20%">Expenses</th><th class=r style="width:20%">Net profit</th></tr>
 @foreach ($profit['by_period'] as $row)
 <tr><td>{{ $row['period'] }}</td><td class=r>{{ $money($row['revenue']) }}</td><td class=r>{{ $money($row['cost_of_goods']) }}</td><td class=r>{{ $money($row['expenses']) }}</td><td class=r>{{ $money($row['net_profit']) }}</td></tr>
 @endforeach
 <tr class=sub><td>Total</td><td class=r>{{ $money($p['total_revenue']) }}</td><td class=r>{{ $money($p['total_cost_of_goods']) }}</td><td class=r>{{ $money($p['total_expenses']) }}</td><td class=r>{{ $money($p['grand_daily_profit']) }}</td></tr>
</table></div>
@endif

<div class=foot>{{ $brand['name'] ?? '' }}{{ filled($brand['phone'] ?? null) ? ' · '.$brand['phone'] : '' }} · Generated {{ now()->format('d M Y H:i') }} · Powered by M-TAI · Page <span class=pn></span></div>
</body></html>
