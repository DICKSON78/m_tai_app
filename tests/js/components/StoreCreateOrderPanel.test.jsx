import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import StoreCreateOrderPanel from '@/components/StoreCreateOrderPanel.jsx';
import api from '@/services/api';

vi.mock('@/services/api', () => ({
    default: {
        get: vi.fn(),
        post: vi.fn(),
    },
}));

vi.mock('@/contexts/AuthContext', () => ({
    useAuth: () => ({
        user: { id: 5, name: 'Amina Juma', phone: '0712345678', role: 'customer' },
    }),
}));

// Saved-order lists load on mount; route them separately so product mocks stay intact.
function mockProducts(response, saved = { data: { data: [] } }) {
    api.get.mockImplementation((url) => Promise.resolve(String(url).includes('saved-orders') ? saved : response));
}

describe('StoreCreateOrderPanel', () => {
    const shop = { id: 14, business_name: 'ABC Retail' };

    beforeEach(() => {
        vi.clearAllMocks();
        window.history.pushState({}, '', '/customer/shops/14');
    });

    it('searches only the current store and displays Not listed when empty', async () => {
        mockProducts({ data: { data: [] } });

        render(<StoreCreateOrderPanel shop={shop} />);

        const input = screen.getByPlaceholderText('Type product listed in this store...');
        fireEvent.change(input, { target: { value: 'Unknown Item' } });

        await waitFor(() => {
            expect(api.get).toHaveBeenCalledWith('/shops/14/products', {
                params: { search: 'Unknown Item', include_out_of_stock: 1, per_page: 10 },
            });
            expect(screen.getByText('Not listed in this store')).toBeInTheDocument();
        });
    });

    it('selects product, shows grey unit price, auto-adds row, previews and submits store-scoped order', async () => {
        mockProducts({
            data: {
                data: [
                    {
                        id: 99,
                        name: 'Toothpaste — 100 g',
                        unit: 'tube',
                        selling_price: 2500,
                        price: 2500,
                        in_stock: true,
                    },
                ],
            },
        });
        api.post.mockResolvedValueOnce({
            data: {
                orders: [{ id: 501, transaction_code: 'ORD-501' }],
            },
        });

        const onOrderCreated = vi.fn();
        render(<StoreCreateOrderPanel shop={shop} onOrderCreated={onOrderCreated} />);

        const input = screen.getByPlaceholderText('Type product listed in this store...');
        fireEvent.change(input, { target: { value: 'Toothpaste' } });

        const suggestion = await screen.findByText('Toothpaste — 100 g');
        fireEvent.click(suggestion);

        expect(screen.getByText(/TZS 2,500 \/ tube/)).toBeInTheDocument();

        const qtyInput = screen.getByPlaceholderText('Qty...');
        fireEvent.change(qtyInput, { target: { value: '3' } });

        // Auto-appends next blank row after valid quantity
        expect(screen.getAllByPlaceholderText('Type product listed in this store...')).toHaveLength(2);

        fireEvent.click(screen.getByRole('button', { name: /Preview Order/i }));
        expect(screen.getByText('GRAND TOTAL')).toBeInTheDocument();
        expect(screen.getAllByText('TZS 7,500').length).toBeGreaterThanOrEqual(2);

        fireEvent.click(screen.getByRole('button', { name: /Submit Order to Store/i }));

        await waitFor(() => {
            expect(api.post).toHaveBeenCalledWith('/shops/14/orders', {
                customer_name: 'Amina Juma',
                customer_phone: '0712345678',
                delivery_address: undefined,
                payment_method: 'mobile_money',
                items: [{ product_id: 99, quantity: 3 }],
            });
            expect(onOrderCreated).toHaveBeenCalledWith({ id: 501, transaction_code: 'ORD-501' });
        });
    });

    it('loads a saved order list for this store into editable rows', async () => {
        api.get.mockImplementation((url) => {
            if (url === '/shops/14/saved-orders') return Promise.resolve({ data: { data: [{ id: 3, name: 'Weekly restock', items_count: 1 }] } });
            if (url === '/saved-orders/3') {
                return Promise.resolve({ data: { data: { id: 3, name: 'Weekly restock', items: [{ id: 1, product_id: 99, quantity: 4, name: 'Sugar 1kg', unit_price: 3000 }], hidden_items: [{ id: 2, product_id: 50, quantity: 1, name: 'Old soap' }] } } });
            }
            return Promise.resolve({ data: { data: [] } });
        });

        render(<StoreCreateOrderPanel shop={shop} />);
        fireEvent.click(await screen.findByText('Edit Existing (1)'));
        fireEvent.click(await screen.findByText(/Weekly restock/));

        await waitFor(() => {
            expect(screen.getByDisplayValue('Sugar 1kg')).toBeInTheDocument();
            expect(screen.getByDisplayValue('4')).toBeInTheDocument();
            expect(screen.getByText(/Old soap/)).toBeInTheDocument();
            expect(screen.getByText('Save Changes')).toBeInTheDocument();
        });
    });
});
