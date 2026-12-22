{{--
 | Shared A4 document style: black and white only -- the M-TAI logo is the
 | one thing in colour. Table-based layout (DomPDF has no flexbox). The
 | footer is fixed so it repeats on every page.
--}}
@include('pdf.partials.fonts')
body,div,p,h1,h2,h3,h4,small,span,table,tr,td,th,img,hr{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Poppins',DejaVu Sans,sans-serif;color:#000;font-size:8.6pt;line-height:1.35}
table{border-collapse:collapse}
.top{width:100%}.top>tbody>tr>td,.top>tr>td{padding:0;border:0;vertical-align:top}.top td.tr{text-align:right}
.brand img{height:16mm;display:block}
.brand h2.co{font-size:11pt;font-weight:700;margin-top:3mm}
.brand p{color:#444;font-size:7.4pt;line-height:1.5}
.ttl h1{font-size:22pt;font-weight:700;letter-spacing:1pt;line-height:1.1}
.ttl .no{font-weight:700;font-size:9pt;margin-top:1mm}
.badge{display:inline-block;border:.3mm solid #000;border-radius:3mm;padding:.3mm 3mm;font-size:7pt;font-weight:700;margin-top:1.5mm}
.meta{margin-left:auto;margin-top:2.5mm}.meta td{padding:.4mm 0 .4mm 6mm;text-align:right;font-size:7.6pt;color:#444;white-space:nowrap}.meta td.v{color:#000;font-weight:600;padding-left:3mm}
hr{border:0;border-top:.3mm solid #bbb;margin:6mm 0 5mm}
.two{width:100%;table-layout:fixed}.two>tbody>tr>td,.two>tr>td{vertical-align:top;padding:0}
small.lb{display:block;color:#555;font-size:6.6pt;text-transform:uppercase;letter-spacing:.8pt;margin-bottom:1mm}
.big{font-weight:700;font-size:10pt}
.itm{width:100%;border:.38mm solid #000;table-layout:fixed;margin-top:6mm}
.itm th{background:#ebebeb;font-weight:600;font-size:7pt;text-transform:uppercase;letter-spacing:.4pt;padding:2mm 2.6mm;border:.3mm solid #000;text-align:left}
.itm th.r,.itm td.r{text-align:right}
.itm td{padding:2.4mm 2.6mm;border:.3mm solid #000;font-size:8.2pt}
.itm td.r{white-space:nowrap}
.itm tr.sub td{background:#f5f5f5;font-weight:700}
.cols{width:100%;margin-top:7mm;table-layout:fixed}.cols>tbody>tr>td,.cols>tr>td{vertical-align:top;padding:0}
.cols td.cl{width:50%}.cols td.cg{width:6%}.cols td.cr{width:44%}
h3{font-size:9.6pt;font-weight:700;margin:0 0 1.5mm}
.sub{color:#333;font-size:7.8pt;margin-bottom:2.2mm}
.led{width:100%}.led td{padding:2.4mm 0 1.1mm;border:0;vertical-align:bottom;font-size:8.8pt}
.led td.am{text-align:right;white-space:nowrap;width:46mm}.led td.lb{padding-right:2mm;white-space:nowrap}
.led tr.row td{border-bottom:.25mm dotted #000}
.led tr.tot td{font-weight:700;font-size:11pt;padding-top:3.4mm}
.led tr.tot td.am span{display:inline-block;border-top:.38mm solid #000;border-bottom:1.4mm double #000;padding:1.2mm 0 .7mm;width:46mm}
.led tr.bal td{font-weight:700}
.note{margin-top:6mm;border:.3mm solid #000;padding:2.5mm 3mm;font-size:7.8pt}
.foot{position:fixed;left:0;right:0;bottom:-11mm;border-top:.25mm solid #bbb;padding-top:2mm;text-align:center;color:#555;font-size:6.6pt}
.pn:after{content:counter(page)}
