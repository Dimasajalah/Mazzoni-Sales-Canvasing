<?php
//backend/app/Http/Controllers/Api/V1
namespace App\Http\Controllers\Api\V1;

use App\Helpers\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CustomerShipToController extends Controller
{
    public function index(Request $request, int $id): JsonResponse
    {
        $customer = DB::table('customers')->where('id', $id)->first();
        if (! $customer) {
            return ApiResponse::error('Customer tidak ditemukan', null, 404);
        }
        if ($request->user()->role === 'sales' && (int) $customer->salesperson_id !== (int) $request->user()->id) {
            return ApiResponse::error('Customer ini bukan milik Anda', null, 403);
        }

        $rows = DB::table('customer_ship_tos')
            ->where('customer_id', $id)
            ->orderBy('id')
            ->get(['id', 'name', 'address', 'kecamatan', 'kelurahan', 'city', 'province', 'postal_code', 'country', 'is_primary']);

        return ApiResponse::success($rows);
    }

    public function store(Request $request, int $id): JsonResponse
    {
        $customer = DB::table('customers')->where('id', $id)->first();
        if (! $customer) {
            return ApiResponse::error('Customer tidak ditemukan', null, 404);
        }
        if ($request->user()->role === 'sales' && (int) $customer->salesperson_id !== (int) $request->user()->id) {
            return ApiResponse::error('Customer ini bukan milik Anda', null, 403);
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'address' => ['required', 'string', 'max:255'],
            'kecamatan' => ['required', 'string', 'max:100'],
            'kelurahan' => ['required', 'string', 'max:100'],
            'city' => ['required', 'string', 'max:100'],
            'postal_code' => ['required', 'string', 'max:20'],
            'province' => ['required', 'string', 'max:100'],
            'country' => ['required', 'string', 'max:60'],
            'is_primary' => ['required', 'boolean'],
        ]);

        $newId = DB::transaction(function () use ($data, $id) {
            if ($data['is_primary']) {
                DB::table('customer_ship_tos')->where('customer_id', $id)->update(['is_primary' => false]);
            }

            return DB::table('customer_ship_tos')->insertGetId($data + [
                'customer_id' => $id,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        });

        return ApiResponse::success(DB::table('customer_ship_tos')->where('id', $newId)->first(), 'Ship To ditambahkan', 201);
    }

    public function setPrimary(Request $request, int $id, int $shipToId): JsonResponse
    {
        $customer = DB::table('customers')->where('id', $id)->first();
        if (! $customer) {
            return ApiResponse::error('Customer tidak ditemukan', null, 404);
        }
        if ($request->user()->role === 'sales' && (int) $customer->salesperson_id !== (int) $request->user()->id) {
            return ApiResponse::error('Customer ini bukan milik Anda', null, 403);
        }
        if (! DB::table('customer_ship_tos')->where('id', $shipToId)->where('customer_id', $id)->exists()) {
            return ApiResponse::error('Ship To tidak ditemukan', null, 404);
        }

        DB::transaction(function () use ($id, $shipToId) {
            DB::table('customer_ship_tos')->where('customer_id', $id)->update(['is_primary' => false]);
            DB::table('customer_ship_tos')->where('id', $shipToId)->update(['is_primary' => true, 'updated_at' => now()]);
        });

        return ApiResponse::success(DB::table('customer_ship_tos')->where('id', $shipToId)->first(), 'Primary Ship To diubah');
    }
}