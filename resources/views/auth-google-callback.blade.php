<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title>Google sign-in · M-TAI</title>
    <style>
        body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; font-family: Poppins, system-ui, sans-serif; color: #475569; background: #f8fafc; }
    </style>
</head>
<body>
<p id="msg">Signing you in…</p>
<script>
(function () {
    // Google returns the ID token in the URL fragment (implicit flow). Hand it only to M-TAI pages.
    var allowed = @json($origins);
    var params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    var data = {
        type: 'mtai-google-signin',
        id_token: params.get('id_token'),
        state: params.get('state'),
        error: params.get('error')
    };
    history.replaceState(null, '', window.location.pathname);
    if (window.opener) {
        allowed.forEach(function (origin) {
            try { window.opener.postMessage(data, origin); } catch (e) {}
        });
        window.close();
    }
    document.getElementById('msg').textContent = 'You can close this window and return to M-TAI.';
})();
</script>
</body>
</html>
