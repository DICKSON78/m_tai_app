@php
    /*
     | Pay slip -- A5 landscape, black and white; the M-TAI logo is the only
     | colour. Issued in the business's name from one payroll item.
     */
    $employee = $item->employee;
    $payroll = $item->payroll;
    $currency = 'TZS';
    $money = fn ($v) => number_format((float) $v, 2);

    $overtime = round((float) $item->overtime_hours * (float) $item->overtime_rate, 2);
    $earnings = collect([
        ['Basic salary', (float) $item->base_salary],
        ['Allowances', (float) $item->allowances],
        ['Overtime ('.rtrim(rtrim(number_format((float) $item->overtime_hours, 2), '0'), '.').' h)', $overtime],
        ['Bonuses', (float) $item->bonuses],
    ])->filter(fn ($l, $i) => $i === 0 || $l[1] > 0)->values();
    $gross = $earnings->sum(1);

    $deductionLines = collect([
        ['Tax (PAYE)', (float) $item->tax_deduction],
        ['Other deductions', (float) $item->other_deductions],
    ])->filter(fn ($l) => $l[1] > 0)->values();
    $deductions = $deductionLines->sum(1);

    $isPaid = $item->status === 'paid' || $payroll?->status === 'paid';
    $period = $payroll ? $payroll->period_start->format('d M Y').' – '.$payroll->period_end->format('d M Y') : '—';
    $reference = 'PS-'.str_pad((string) $item->id, 6, '0', STR_PAD_LEFT);
@endphp
<!doctype html><html><head><meta charset=utf-8><title>Pay Slip {{ $reference }}</title><style>
@page{size:A5 landscape;margin:8mm 10mm 14mm 10mm}
@include('pdf.partials.fonts')
body,div,p,h1,h2,h3,h4,small,span,table,tr,td,th,img,hr{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Poppins',DejaVu Sans,sans-serif;color:#000;font-size:7.6pt;line-height:1.3}
table{border-collapse:collapse;width:100%}
.top td{padding:0;vertical-align:middle}
.brand img{height:11mm;display:block}
.brand h1{font-size:15pt;font-weight:700;line-height:1.1;margin-top:1.5mm}
.brand .no{color:#444;font-size:7.2pt}
.meta td{padding:0 0 0 5mm;text-align:left;white-space:nowrap;vertical-align:top}
.meta small{display:block;color:#555;font-size:6.2pt;margin-bottom:.5mm}
.meta b{display:block;font-size:7.6pt;font-weight:700}
.meta span{display:block;color:#333;font-size:6.4pt;margin-top:.3mm}
hr{border:0;border-top:.25mm solid #bbb;margin:3mm 0 3mm}
.cols>tbody>tr>td,.cols>tr>td{vertical-align:top;padding:0}
h2{font-size:9.4pt;font-weight:700;margin:0 0 1.5mm}
.t{border:.3mm solid #000}
.t th{background:#ebebeb;font-weight:600;font-size:7pt;line-height:1.2;text-align:left;padding:1.1mm 2.4mm;border:.25mm solid #000}
.t td{padding:1mm 2.4mm;border:.25mm solid #000;font-size:7.8pt;line-height:1.2}
.t tr.sub td{background:#f5f5f5;font-weight:700}
.r,.t th.r{text-align:right}
.gap{margin-top:3mm}
.led td{padding:3mm 1.5mm 1.2mm 0;vertical-align:bottom;font-size:8.6pt}
.led td.am{text-align:right;white-space:nowrap;padding-right:0}
.led tr.row td{border-bottom:.2mm dotted #000}
.led tr.tot td{font-weight:700;font-size:10.5pt;padding-top:3.4mm}
.led tr.tot td.am span{display:inline-block;border-top:.3mm solid #000;border-bottom:1.1mm double #000;padding:1mm 0 .6mm}
.sig td{border-top:.25mm solid #000;padding-top:1mm;color:#555;font-size:6.6pt;width:47%}
.sig td.g{border:0;width:6%}
.note{position:fixed;left:0;right:0;bottom:-9mm;font-size:5.8pt;color:#555;line-height:1.5;border-top:.2mm solid #bbb;padding-top:1.4mm}
</style></head><body>
<table class=top><tr>
 <td class=brand><img src="data:image/png;base64,{{ \App\Helpers\Branding::logoDataUri() }}" alt="M-TAI"><h1>Pay Slip</h1><div class=no>{{ $reference }}</div></td>
 <td><table class=meta style="width:auto;margin-left:auto"><tr>
  <td><small>Name</small><b>{{ $employee?->full_name ?? '—' }}</b><span>{{ $employee?->position ?: 'Staff' }}</span></td>
  <td><small>Issued by</small><b>{{ $brand['name'] ?? '—' }}</b><span>Employee no: {{ $employee?->employee_number ?? '—' }}</span></td>
  <td><small>Pay period</small><b>{{ $period }}</b><span>{{ $payroll?->name }}</span></td>
  <td><small>Date paid</small><b>{{ $isPaid && $payroll?->payment_date ? $payroll->payment_date->format('d M Y') : 'Pending' }}</b><span>{{ $employee?->bank_name ? 'Bank · '.$employee->bank_name : ucfirst((string) ($payroll?->status ?? 'draft')) }}</span></td>
 </tr></table></td>
</tr></table>
<hr>
<table class=cols><tr>
 <td style="width:58%">
  <h2>Wages &amp; Earnings</h2>
  <table class=t><tr><th>Description</th><th class=r>This pay ({{ $currency }})</th></tr>
   @foreach ($earnings as [$label, $amount])<tr><td>{{ $label }}</td><td class=r>{{ $money($amount) }}</td></tr>@endforeach
   <tr class=sub><td>Gross earnings</td><td class=r>{{ $money($gross) }}</td></tr>
  </table>
  <div class=gap><h2>Deductions</h2>
  <table class=t><tr><th>Description</th><th class=r>This pay ({{ $currency }})</th></tr>
   @forelse ($deductionLines as [$label, $amount])<tr><td>{{ $label }}</td><td class=r>{{ $money($amount) }}</td></tr>@empty<tr><td>None</td><td class=r>0.00</td></tr>@endforelse
   <tr class=sub><td>Total deductions</td><td class=r>{{ $money($deductions) }}</td></tr>
  </table></div>
 </td>
 <td style="width:6%"></td>
 <td style="width:36%">
  <h2>Summary</h2>
  <table class=led>
   <tr class=row><td>Gross earnings</td><td class=am>{{ $money($gross) }}</td></tr>
   <tr class=row><td>Total deductions</td><td class=am>({{ $money($deductions) }})</td></tr>
   <tr class=tot><td>Net pay</td><td class=am><span>{{ $currency }} {{ $money($item->net_pay) }}</span></td></tr>
  </table>
  <table class=sig style="margin-top:14mm"><tr><td>Prepared by</td><td class=g></td><td>Received by (employee)</td></tr></table>
 </td>
</tr></table>
<div class=note>{{ $brand['name'] ?? '' }}{{ filled($brand['phone'] ?? null) ? ' · '.$brand['phone'] : '' }}{{ filled($brand['email'] ?? null) ? ' · '.$brand['email'] : '' }}. Generated {{ now()->format('d M Y H:i') }} · Powered by M-TAI.</div>
</body></html>
