<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Response;
use Barryvdh\DomPDF\Facade\Pdf;

class ReceiptController extends Controller
{
    public function generate(Request $request, Order $order)
    {
        $this->authorizeReceipt($request->user(), $order);

        $receipt = $this->buildReceiptData($order);

        return response()->json([
            'receipt' => $receipt,
            'html' => $this->buildReceiptHtml($receipt),
        ]);
    }

    protected function authorizeReceipt($user, Order $order)
    {
        $isOwner = $user->businesses()->where('id', $order->business_id)->exists();
        $isEmployee = $user->employees()->where('business_id', $order->business_id)->exists();
        $isCustomer = $order->customer && $order->customer->user_id === $user->id;
        $isAdmin = $user->role === 'admin';

        if (!$isOwner && !$isEmployee && !$isCustomer && !$isAdmin) {
            abort(403);
        }
    }

    /** The same 80mm black-and-white slip as the PDF, as HTML for in-app printing. */
    protected function buildReceiptHtml($receipt)
    {
        return view('receipts.order', [
            'receipt' => $receipt,
            'page_height_mm' => self::slipHeightMm($receipt),
        ])->render();
    }

    public function generatePdf(Request $request, Order $order)
    {
        $this->authorizeReceipt($request->user(), $order);

        $receipt = $this->buildReceiptData($order);
        $height = self::slipHeightMm($receipt);

        // 80mm thermal slip whose height follows its number of lines.
        $pdf = Pdf::loadView('receipts.order', ['receipt' => $receipt, 'page_height_mm' => $height])
            ->setPaper([0, 0, 80 * self::MM_TO_PT, $height * self::MM_TO_PT]);

        return $pdf->download("receipt-{$order->transaction_code}.pdf");
    }

    public const MM_TO_PT = 2.8346457;

    /** ~4.3mm a text line, ~15mm an item (+4.3mm per extra wrapped line of a long name). */
    public static function slipHeightMm(array $receipt): float
    {
        $line = 4.3;
        $items = collect($receipt['items'])->sum(
            fn ($item) => 15 + $line * max(0, (int) ceil(mb_strlen((string) $item['name']) / 34) - 1)
        );
        $lines = (filled($receipt['business']['address'] ?? null) ? 1 : 0)
            + (filled($receipt['business']['phone'] ?? null) ? 1 : 0)
            + (filled($receipt['customer'] ?? null) ? 1 : 0)
            + ((float) str_replace(',', '', $receipt['discount']) > 0 ? 1 : 0)
            + ((float) str_replace(',', '', $receipt['tax']) > 0 ? 1 : 0);

        return round(172 + $items + $lines * $line + 6, 1);
    }

    public function printReceipt(Request $request, Order $order)
    {
        $this->authorizeReceipt($request->user(), $order);

        $receipt = $this->buildReceiptData($order);
        $html = $this->buildReceiptHtml($receipt);

        return response($html)->header('Content-Type', 'text/html');
    }

    private function buildReceiptData(Order $order)
    {
        $order->load(['items.product', 'business', 'customer', 'payments']);

        $firstPayment = $order->payments->first();
        $paymentMethod = $firstPayment?->method ?? 'cash';
        $amountPaid = $order->payments->where('status', 'confirmed')->sum('amount')
            ?: $order->payments->sum('amount')
            ?: $order->total;

        return [
            'business' => [
                'name' => $order->business->name,
                'code' => $order->business->business_code,
                'address' => $order->business->street
                    ? $order->business->street . ', ' . ($order->business->ward ?? '') . ', ' . ($order->business->district ?? '')
                    : ($order->business->district ?? ''),
                'phone' => $order->business->user->phone ?? '',
            ],
            'order' => [
                'transaction_code' => $order->transaction_code,
                'date' => $order->created_at->format('d/m/Y H:i'),
                'status' => $order->status,
                'payment_method' => $paymentMethod,
            ],
            'customer' => $order->customer?->full_name,
            'payment_label' => [
                'cash' => 'Cash', 'mobile_money' => 'Mobile money', 'card' => 'Card',
                'bank_transfer' => 'Bank transfer', 'credit' => 'On credit',
            ][$paymentMethod] ?? ucfirst(str_replace('_', ' ', (string) $paymentMethod)),
            'items' => $order->items->map(function ($item) {
                return [
                    'name' => $item->product->name ?? 'Product',
                    'quantity' => $item->quantity,
                    'unit' => $item->unit_label ?? null,
                    'price' => number_format($item->unit_price, 2),
                    'total' => number_format($item->total_price, 2),
                ];
            }),
            'subtotal' => number_format($order->subtotal, 2),
            'discount' => number_format($order->discount ?? 0, 2),
            'tax' => number_format($order->tax ?? 0, 2),
            'total' => number_format($order->total, 2),
            'amount_paid' => number_format($amountPaid, 2),
            'change' => number_format(max(0, $amountPaid - $order->total), 2),
            'footer' => $order->business->settings['receipt_footer'] ?? 'Thank you for your purchase!',
        ];
    }
}
