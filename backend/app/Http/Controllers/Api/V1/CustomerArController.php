<?php

namespace App\Http\Controllers\Api\V1;

use App\Helpers\ApiResponse;
use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CustomerArController extends Controller
{
    public function summary(Request $request, int $id): JsonResponse
    {
        $customer = DB::table('customers')->where('id', $id)->first();
        if (! $customer) {
            return ApiResponse::error('Customer tidak ditemukan', null, 404);
        }
        if ($request->user()->role === 'sales' && (int) $customer->salesperson_id !== (int) $request->user()->id) {
            return ApiResponse::error('Customer ini bukan milik Anda', null, 403);
        }

        $open = DB::table('invoices')->where('customer_id', $id)->where('balance', '>', 0);
        $outstanding = (float) (clone $open)->sum('balance');
        $oldest = (clone $open)->whereNotNull('due_date')->where('due_date', '<', now()->toDateString())->min('due_date');
        $days = $oldest ? (int) Carbon::parse($oldest)->startOfDay()->diffInDays(now()->startOfDay(), true) : 0;

        return ApiResponse::success(['outstanding' => $outstanding, 'overdue_days' => $days]);
    }
}