import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { API_URL } from '../api/client';

export interface PdfReceipt {
  business?: { name?: string; code?: string; address?: string; phone?: string };
  order?: {
    transaction_code?: string;
    date?: string;
    status?: string;
    payment_method?: string;
  };
  customer?: string | null;
  payment_label?: string;
  items?: { name: string; quantity: number; unit?: string | null; price: string; total: string }[];
  subtotal?: string;
  discount?: string;
  tax?: string;
  total?: string;
  amount_paid?: string;
  change?: string;
  footer?: string;
}

function esc(v?: string | number | null): string {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const positive = (v?: string) => Number(String(v ?? '').replace(/,/g, '')) > 0;

/**
 * Order receipt as an 80mm thermal slip -- the same design as the server PDF
 * (resources/views/receipts/order.blade.php): black and white, monospace,
 * the M-TAI logo on top and the shop's name (Poppins) under it.
 */
export function receiptHtml(rc: PdfReceipt): string {
  const business = rc.business ?? {};
  const meta = rc.order ?? {};
  const items = rc.items ?? [];
  const status = String(meta.status ?? '').replace(/_/g, ' ');

  const itemRows = items
    .map(
      (it) => `<div>${esc(it.name)}</div>
<table><tr><td></td><td class="r">${esc(it.quantity)}${it.unit ? ' ' + esc(it.unit) : ''} x ${esc(it.price)}</td></tr></table>
<table><tr><td></td><td class="r b">${esc(it.total)}</td></tr></table>
<div class="dt"></div>`
    )
    .join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Receipt ${esc(meta.transaction_code)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@700&display=swap">
<style>
@page{size:80mm auto;margin:0}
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
<div class="logowrap"><img class="logo" src="${esc(API_URL)}/img/mtai-logo.png" alt="M-TAI"></div>
<div class="c name">${esc(business.name || 'M-TAI')}</div>
${business.address ? `<div class="c sm">${esc(business.address)}</div>` : ''}
${business.phone ? `<div class="c sm">${esc(business.phone)}</div>` : ''}
<div class="c when">${esc(meta.date)}</div>
<div class="c ttl">SALES RECEIPT</div>
<div class="dash"></div>
<div>Receipt No: ${esc(meta.transaction_code)}</div>
${rc.customer ? `<div>Customer: ${esc(rc.customer)}</div>` : ''}
${status ? `<div>Status: ${esc(status.charAt(0).toUpperCase() + status.slice(1))}</div>` : ''}
<div class="dash"></div>
${itemRows}
<table>
<tr class="row"><td>Subtotal</td><td class="r">${esc(rc.subtotal)}</td></tr>
${positive(rc.discount) ? `<tr class="row"><td>Discount</td><td class="r">-${esc(rc.discount)}</td></tr>` : ''}
${positive(rc.tax) ? `<tr class="row"><td>Tax</td><td class="r">${esc(rc.tax)}</td></tr>` : ''}
</table>
<div class="dots"></div>
<table class="tot"><tr><td>TOTAL TZS</td><td class="r">${esc(rc.total)}</td></tr></table>
<div class="dots"></div>
<table>
<tr class="row"><td colspan="2">Payment: ${esc(rc.payment_label || meta.payment_method)}</td></tr>
<tr class="row"><td>Paid</td><td class="r">${esc(rc.amount_paid)}</td></tr>
<tr class="row"><td>Change</td><td class="r">${esc(rc.change)}</td></tr>
</table>
<div class="dash"></div>
<div class="c b">${esc(rc.footer || 'Thank you for your purchase!')}</div>
<div class="c sm">Powered by M-TAI</div>
</body></html>`;
}

export async function sharePdf(
  html: string,
  filename: string,
  // Default: 80mm wide slip (226pt) whose height grows with the content.
  page: { width: number; height?: number } = { width: 226 }
): Promise<void> {
  if (Platform.OS === 'web') {
    // No PDF files on web: the browser's print dialog can print or save as PDF.
    await Print.printAsync({ html });
    return;
  }
  const { uri } = await Print.printToFileAsync({ html, ...page });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: filename, UTI: 'com.adobe.pdf' });
  } else {
    await Print.printAsync({ html });
  }
}

export async function saveReceiptPdf(rc: PdfReceipt): Promise<void> {
  await sharePdf(receiptHtml(rc), 'receipt.pdf');
}