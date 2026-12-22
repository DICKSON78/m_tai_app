import { Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import QRCode from 'qrcode';
import { API_URL } from '../api/client';
import { sharePdf } from './pdf';

/** Public web address a shop's QR code opens: the shop page, ready to order. */
export const shopLink = (code: string) => `https://www.mtai.co.tz/shop/${encodeURIComponent(code)}`;

/** QR code as an SVG string (black on white, quiet zone included). */
export async function qrSvg(text: string, size = 240): Promise<string> {
  return QRCode.toString(text, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 2,
    width: size,
    color: { dark: '#000000', light: '#ffffff' },
  });
}

export async function copyShopCode(code: string): Promise<void> {
  await Clipboard.setStringAsync(code);
}

export async function shareShopCode(code: string, shopName?: string): Promise<void> {
  const name = shopName || 'my shop';
  try {
    await Share.share({
      title: `${shopName || 'M-TAI Shop'} — M-TAI`,
      message: `Visit ${name} on M-TAI.\nShop Code: ${code}\n${shopLink(code)}`,
      url: shopLink(code),
    });
  } catch {
    // dismissed
  }
}

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

export interface PosterShop {
  name: string;
  code: string;
  address?: string;
  phone?: string;
}

/**
 * A4 "scan to shop" poster in the POS document design: black and white,
 * Poppins, the M-TAI logo is the only colour.
 */
export async function shopPosterHtml(shop: PosterShop): Promise<string> {
  const link = shopLink(shop.code);
  const qr = await qrSvg(link, 520);
  const contact = [shop.address, shop.phone].filter(Boolean).map(esc).join(' · ');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(shop.name)} — Shop QR</title><style>
@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700&display=swap');
@page{size:A4;margin:14mm}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Poppins',sans-serif;color:#000;font-size:9pt;line-height:1.4}
table{border-collapse:collapse;width:100%}
.top td{vertical-align:top}.top td.tr{text-align:right}
.logo{height:16mm;display:block}
.co{font-size:12pt;font-weight:700;margin-top:3mm}
.lc{color:#444;font-size:8pt}
h1{font-size:22pt;font-weight:700;letter-spacing:1pt;line-height:1.1}
.no{font-weight:700;font-size:9pt;margin-top:1mm}
.badge{display:inline-block;border:.3mm solid #000;border-radius:3mm;padding:.3mm 3mm;font-size:7.5pt;font-weight:700;margin-top:1.5mm}
hr{border:0;border-top:.3mm solid #bbb;margin:6mm 0}
.c{text-align:center}
.big{font-size:26pt;font-weight:700;line-height:1.15;margin-top:4mm}
.sub{color:#333;font-size:10pt;margin-top:1.5mm}
.qr{display:inline-block;border:.5mm solid #000;padding:4mm;margin-top:6mm}
.qr svg{width:105mm;height:105mm;display:block}
.code{margin-top:7mm}
.code small{display:block;color:#555;font-size:7.5pt;text-transform:uppercase;letter-spacing:1.2pt}
.code b{display:inline-block;font-size:30pt;font-weight:700;letter-spacing:4pt;border-top:.4mm solid #000;border-bottom:1.4mm double #000;padding:1mm 6mm;margin-top:1mm}
.steps{width:100%;table-layout:fixed;margin-top:7mm;border:.38mm solid #000}
.steps td{border:.3mm solid #000;padding:3mm;vertical-align:top;font-size:8.6pt}
.steps small{display:block;color:#555;font-size:6.8pt;text-transform:uppercase;letter-spacing:.6pt}
.steps b{display:block;font-weight:700;margin-top:.5mm}
.foot{margin-top:6mm;border-top:.25mm solid #bbb;padding-top:2mm;color:#555;font-size:7pt}
</style></head><body>
<table class="top"><tr>
 <td><img class="logo" src="${esc(API_URL)}/img/mtai-logo.png" alt="M-TAI"><div class="co">${esc(shop.name)}</div>${contact ? `<div class="lc">${contact}</div>` : ''}</td>
 <td class="tr"><h1>SHOP QR</h1><div class="no">Scan · Order · Collect</div><span class="badge">OPEN ON M-TAI</span></td>
</tr></table>
<hr>
<div class="c">
 <div class="big">Scan to shop with us</div>
 <div class="sub">Point your phone camera at the code to see what we have and place your order.</div>
 <div class="qr">${qr}</div>
 <div class="code"><small>Or search this Shop Code on M-TAI</small><b>${esc(shop.code)}</b></div>
</div>
<table class="steps"><tr>
 <td><small>Step 1</small><b>Scan the QR code</b>Use your phone camera.</td>
 <td><small>Step 2</small><b>See our products</b>Prices and what is in stock.</td>
 <td><small>Step 3</small><b>Place your order</b>We prepare it for you.</td>
</tr></table>
<div class="foot c">${esc(link)} · Powered by M-TAI</div>
</body></html>`;
}

export async function shareShopPoster(shop: PosterShop): Promise<void> {
  // A4 portrait in points.
  await sharePdf(await shopPosterHtml(shop), `shop-qr-${shop.code}.pdf`, { width: 595, height: 842 });
}
