const DEFAULT_ORIGIN = 'https://www.mtai.co.tz';

/**
 * Build the permanent public HTTPS URL for an M-TAI shop.
 */
export function buildShopShareUrl(businessId, origin) {
    const base = (origin || (typeof window !== 'undefined' && window.location?.origin) || DEFAULT_ORIGIN).replace(/\/+$/, '');
    return `${base}/marketplace/${businessId}`;
}

/**
 * Build default promotional share text for a shop.
 */
export function buildShopShareMessage(business, customNote = '', origin) {
    const url = buildShopShareUrl(business?.id, origin);
    const name = business?.business_name || business?.name || 'M-TAI Shop';
    const note = customNote.trim();
    return note ? `${name} — ${note}\n${url}` : `Shop with ${name} on M-TAI:\n${url}`;
}

/**
 * Validate an internal post-auth redirect target to prevent open redirects.
 */
export function sanitizeInternalRedirect(target) {
    if (!target || typeof target !== 'string') return null;
    const trimmed = target.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
        return null;
    }
    return trimmed;
}
