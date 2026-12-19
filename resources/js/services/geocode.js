/**
 * Free-text place → coordinates via OpenStreetMap Nominatim (P9 W2).
 * Used once per delivery creation for the live map; never blocks the form.
 */
export async function geocode(text) {
    const q = String(text || '').trim();
    if (q.length < 3) return null;
    try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=tz&q=${encodeURIComponent(q)}`;
        const res = await fetch(url, { headers: { Accept: 'application/json' } });
        if (!res.ok) return null;
        const [hit] = await res.json();
        return hit ? { lat: Number(hit.lat).toFixed(7), lng: Number(hit.lon).toFixed(7) } : null;
    } catch {
        return null;
    }
}
