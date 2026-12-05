import { usePersonalModeStore } from '../store/personalModeStore';

/**
 * Rewrites only the customer-role API paths that have explicit personal
 * equivalents. Public, cart, coupon, wishlist-write and receipt paths stay on
 * their existing endpoints.
 */
const PERSONAL_PATHS: Record<string, string> = {
    '/orders/checkout': '/personal/checkout',
    '/orders': '/personal/orders',
    '/customer/orders': '/personal/orders',
    '/customer/wishlist': '/personal/wishlist',
    '/wishlist': '/personal/wishlist',
    '/customer/deliveries': '/personal/deliveries',
};

export function isPersonalMode(): boolean {
    return usePersonalModeStore.getState().isPersonal;
}

export function personalApiPath(path: string): string {
    if (!isPersonalMode()) return path;

    if (PERSONAL_PATHS[path]) return PERSONAL_PATHS[path];

    // Receipts stay on the generic receipt endpoint.
    if (path.startsWith('/orders/') && path.endsWith('/receipt')) return path;

    if (path.startsWith('/customer/orders/')) {
        return path.replace(/^\/customer\/orders\//, '/personal/orders/');
    }

    if (path.startsWith('/orders/')) {
        return path.replace(/^\/orders\//, '/personal/orders/');
    }

    if (path.startsWith('/customer/deliveries/')) {
        return path.replace(/^\/customer\/deliveries\//, '/personal/deliveries/');
    }

    if (path.startsWith('/shops/') && path.endsWith('/orders')) {
        return path.replace(/^\/shops\//, '/personal/shops/');
    }

    return path;
}
