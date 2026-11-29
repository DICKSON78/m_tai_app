import { describe, it, expect } from 'vitest';
import { isPersonalPath, personalApiPath, personalBase, roleDashboardPath } from '../../../resources/js/services/personalMode';

describe('personalMode helpers', () => {
    it('recognises only the personal URL prefix', () => {
        expect(isPersonalPath('/personal')).toBe(true);
        expect(isPersonalPath('/personal/orders')).toBe(true);
        expect(isPersonalPath('/customer/orders')).toBe(false);
        expect(isPersonalPath('/')).toBe(false);
    });

    it('derives the UI base path from the current URL', () => {
        window.history.pushState({}, '', '/personal/orders');
        expect(personalBase()).toBe('/personal');
        window.history.pushState({}, '', '/customer/orders');
        expect(personalBase()).toBe('/customer');
    });

    it('leaves every path unchanged outside personal mode', () => {
        expect(personalApiPath('/orders/checkout', false)).toBe('/orders/checkout');
        expect(personalApiPath('/customer/orders/12/cancel', false)).toBe('/customer/orders/12/cancel');
        expect(personalApiPath('/orders', false)).toBe('/orders');
    });

    it('maps role-gated customer paths to personal endpoints', () => {
        expect(personalApiPath('/orders/checkout', true)).toBe('/personal/checkout');
        expect(personalApiPath('/orders', true)).toBe('/personal/orders');
        expect(personalApiPath('/orders/12', true)).toBe('/personal/orders/12');
        expect(personalApiPath('/customer/orders/12/cancel', true)).toBe('/personal/orders/12/cancel');
        expect(personalApiPath('/customer/orders/12/reorder', true)).toBe('/personal/orders/12/reorder');
        expect(personalApiPath('/customer/deliveries', true)).toBe('/personal/deliveries');
        expect(personalApiPath('/customer/deliveries/8', true)).toBe('/personal/deliveries/8');
        expect(personalApiPath('/customer/wishlist', true)).toBe('/personal/wishlist');
        expect(personalApiPath('/wishlist', true)).toBe('/personal/wishlist');
    });

    it('maps store-scoped checkout but leaves receipts and wishlist writes alone', () => {
        expect(personalApiPath('/shops/4/orders', true)).toBe('/personal/shops/4/orders');
        expect(personalApiPath('/orders/12/receipt', true)).toBe('/orders/12/receipt');
        expect(personalApiPath('/wishlist/9', true)).toBe('/wishlist/9');
        expect(personalApiPath('/cart', true)).toBe('/cart');
    });

    it('returns the normal role dashboard for exit', () => {
        expect(roleDashboardPath('business_owner')).toBe('/owner/dashboard');
        expect(roleDashboardPath('employee')).toBe('/employee/dashboard');
        expect(roleDashboardPath('transporter')).toBe('/transporter/dashboard');
        expect(roleDashboardPath('customer')).toBe('/customer/dashboard');
        expect(roleDashboardPath('unknown')).toBe('/');
    });
});
