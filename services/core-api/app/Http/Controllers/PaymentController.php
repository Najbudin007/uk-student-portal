<?php

namespace App\Http\Controllers;

use App\Billing\Payments;
use App\Exceptions\ApiException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Buying interview credits with eSewa (docs/spec/12 §10). */
class PaymentController extends Controller
{
    public function __construct(private Payments $payments) {}

    /** What can be bought, at today's price (server-side prices only). */
    public function products(): JsonResponse
    {
        $rows = DB::table('products as p')->join('prices as pr', 'pr.product_id', '=', 'p.id')
            ->where('p.is_active', true)->where('p.credit_type', '<>', 'demo')->where('pr.currency', 'NPR')
            ->where('pr.active_from', '<=', now())->where(fn ($q) => $q->whereNull('pr.active_to')->orWhere('pr.active_to', '>', now()))
            ->get(['p.code', 'p.name', 'p.description', 'p.credits_granted', 'pr.currency', 'pr.amount_minor']);

        return response()->json(['data' => $rows, 'providers' => ['esewa'], 'credit_validity_months' => Payments::CREDIT_VALIDITY_MONTHS]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate(['product' => ['required', 'string', 'max:48'], 'quantity' => ['sometimes', 'integer', 'min:1', 'max:5']]);
        $key = (string) $request->header('Idempotency-Key');
        if (! preg_match('/^[A-Za-z0-9_-]{8,80}$/', $key)) {
            throw new ApiException(422, 'idempotency_key_required', 'Missing or invalid Idempotency-Key header.');
        }

        return response()->json(['data' => $this->payments->createOrder($request->user()->id, $data['product'], (int) ($data['quantity'] ?? 1), $key)], 201);
    }

    public function index(Request $request): JsonResponse
    {
        $orders = DB::table('orders')->where('user_id', $request->user()->id)->orderByDesc('id')->limit(50)->get();

        return response()->json(['data' => $orders->map(fn ($o) => $this->payments->present($o))->values()]);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        return response()->json(['data' => $this->payments->checkout($this->order($request, $id))]);
    }

    /** "Check again": ask eSewa now (also runs every 5 minutes in the background). */
    public function check(Request $request, string $id): JsonResponse
    {
        $order = $this->order($request, $id);
        $attempt = DB::table('payment_attempts')->where('order_id', $order->id)->orderByDesc('id')->first()
            ?? throw new ApiException(404, 'not_found', 'No payment was started for this order.');

        return response()->json(['data' => $this->payments->verify($attempt)]);
    }

    /** The success redirect, relayed by the web app: {data: <base64 from eSewa>}. */
    public function esewaReturn(Request $request): JsonResponse
    {
        $data = $request->validate(['data' => ['required', 'string', 'max:4000']]);

        return response()->json(['data' => $this->payments->confirmRedirect($request->user()->id, $data['data'])]);
    }

    private function order(Request $request, string $id): object
    {
        return DB::table('orders')->where(['public_id' => $id, 'user_id' => $request->user()->id])->first()
            ?? throw new ApiException(404, 'not_found', 'Not found.');
    }
}
