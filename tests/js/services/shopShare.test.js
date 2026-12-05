import { describe, it, expect } from 'vitest';
import {
    buildShopShareUrl,
    buildShopShareMessage,
    sanitizeInternalRedirect,
} from '../../../resources/js/services/shopShare';

describe('shopShare helpers', () => {
    it('builds permanent shop URLs from origin', () => {
        expect(buildShopShareUrl(42, 'https://www.mtai.co.tz/')).toBe(
            'https://www.mtai.co.tz/marketplace/42'
        );
    });

    it('builds share messages with or without a promotional note', () => {
        const biz = { id: 7, business_name: 'Kariakoo Supplies' };
        expect(buildShopShareMessage(biz, '', 'https://www.mtai.co.tz')).toBe(
            'Shop with Kariakoo Supplies on M-TAI:\nhttps://www.mtai.co.tz/marketplace/7'
        );
        expect(buildShopShareMessage(biz, 'Fresh stock today', 'https://www.mtai.co.tz')).toBe(
            'Kariakoo Supplies — Fresh stock today\nhttps://www.mtai.co.tz/marketplace/7'
        );
    });

    it('only allows safe internal redirect paths', () => {
        expect(sanitizeInternalRedirect('/marketplace/7?product=10')).toBe(
            '/marketplace/7?product=10'
        );
        expect(sanitizeInternalRedirect('https://evil.example/phish')).toBeNull();
        expect(sanitizeInternalRedirect('//evil.example/phish')).toBeNull();
        expect(sanitizeInternalRedirect('')).toBeNull();
        expect(sanitizeInternalRedirect(null)).toBeNull();
    });
});
