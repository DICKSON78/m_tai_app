<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:#f3f6f5;font-family:Poppins,Arial,sans-serif;color:#0f172a;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;">
    <tr>
        <td style="background:linear-gradient(135deg,#00D4AA,#00896F);background-color:#00A884;padding:22px 28px;">
            <span style="font-size:20px;font-weight:700;color:#ffffff;letter-spacing:.5px;">M-TAI</span>
        </td>
    </tr>
    <tr>
        <td style="padding:28px;">
            <p style="margin:0 0 8px;font-size:15px;">Hello {{ $name }},</p>
            <p style="margin:0 0 22px;font-size:14px;color:#475569;line-height:1.6;">{{ $intro }}</p>
            <div style="text-align:center;margin:0 0 22px;">
                <span style="display:inline-block;padding:14px 26px;border-radius:14px;background:#ecfdf8;border:1px dashed #00A884;font-size:30px;font-weight:700;letter-spacing:10px;color:#00664F;">{{ $code }}</span>
            </div>
            <p style="margin:0 0 6px;font-size:13px;color:#64748b;">The code expires in {{ $minutes }} minutes. Never share it with anyone, including M-TAI staff.</p>
            <p style="margin:0;font-size:13px;color:#64748b;">If you did not ask for this code, you can ignore this email.</p>
        </td>
    </tr>
    <tr>
        <td style="padding:16px 28px;border-top:1px solid #eef2f1;font-size:12px;color:#94a3b8;">© {{ date('Y') }} M-TAI</td>
    </tr>
</table>
</body>
</html>
