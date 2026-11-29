/**
 * Helpers for the explicit personal-shopping UI mode.
 *
 * Personal mode never changes a user's stored role. It only rewrites the few
 * API paths that are role-gated under `/api/customer/*`, plus checkout paths
 * that must link the buyer's user ID.
 */

export function isPersonalPath(pathname = typeof window !== 'undefined' ? window.location.pathname : '') {
    return pathname === '/personal' || pathname.startsWith('/personal/');
}

export function personalBase() {
    return isPersonalPath() ? '/personal' : '/customer';
}

export function personalApiPath(path, isPersonal = isPersonalPath()) {
    if (!isPersonal) return path;

    const exact = {
        '/orders/checkout': '/personal/checkout',
        '/orders': '/personal/orders',
        '/customer/wishlist': '/personal/wishlist',
        '/wishlist': '/personal/wishlist',
    };

    if (exact[path]) return exact[path];

    // Receipts remain on the generic receipt endpoint.
    if (path.startsWith('/orders/') && path.endsWith('/receipt')) return path;

    if (path.startsWith('/customer/orders/')) {
        return path.replace(/^\/customer\/orders\//, '/personal/orders/');
    }

    if (path.startsWith('/orders/')) {
        return path.replace(/^\/orders\//, '/personal/orders/');
    }

    if (path.startsWith('/customer/deliveries')) {
        return path.replace(/^\/customer\/deliveries/, '/personal/deliveries');
    }

    if (path.startsWith('/shops/') && path.endsWith('/orders')) {
        return path.replace(/^\/shops\//, '/personal/shops/');
    }

    return path;
}

export function roleDashboardPath(role) {
    const dashboards = {
        admin: '/admin/dashboard',
        business_owner: '/owner/dashboard',
        employee: '/employee/dashboard',
        customer: '/customer/dashboard',
        transporter: '/transporter/dashboard',
    };

    return dashboards[role] || '/';
}
