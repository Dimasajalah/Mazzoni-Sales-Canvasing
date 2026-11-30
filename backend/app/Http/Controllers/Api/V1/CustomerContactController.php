<?php

namespace App\Http\Controllers\Api\V1;

use App\Helpers\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CustomerContactController extends Controller
{
    /** Customer milik sales lain tidak boleh dibuka oleh role sales. */
    private function guard(Request $request, int $id): array
    {
        $customer = DB::table('customers')->where('id', $id)->first();
        if (! $customer) {
            return [null, ApiResponse::error('Customer tidak ditemukan', null, 404)];
        }
        if ($request->user()->role === 'sales' && (int) $customer->salesperson_id !== (int) $request->user()->id) {
            return [null, ApiResponse::error('Customer ini bukan milik Anda', null, 403)];
        }

        return [$customer, null];
    }

    public function index(Request $request, int $id): JsonResponse
    {
        [, $error] = $this->guard($request, $id);
        if ($error) {
            return $error;
        }

        $rows = DB::table('customer_contacts as c')
            ->leftJoin('users as u', 'u.id', '=', 'c.created_by')
            ->where('c.customer_id', $id)
            ->orderBy('c.name')
            ->get(['c.id', 'c.name', 'c.title', 'c.phone', 'c.cell_phone', 'c.home_phone', 'c.alt_phone', 'c.email', 'c.preferred_contact', 'c.comment', 'c.is_primary', 'c.created_at', 'u.name as created_by_name']);

        return ApiResponse::success($rows);
    }

    public function update(Request $request, int $id, int $contactId): JsonResponse
    {
        [, $error] = $this->guard($request, $id);
        if ($error) {
            return $error;
        }

        $exists = DB::table('customer_contacts')->where('id', $contactId)->where('customer_id', $id)->exists();
        if (! $exists) {
            return ApiResponse::error('Kontak tidak ditemukan', null, 404);
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'title' => ['nullable', 'string', 'max:120'],
            'phone' => ['required', 'string', 'max:40'],
            'cell_phone' => ['nullable', 'string', 'max:40'],
            'home_phone' => ['nullable', 'string', 'max:40'],
            'alt_phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:120'],
            'preferred_contact' => ['required', 'in:CELL,PHONE,EMAIL'],
            'comment' => ['nullable', 'string', 'max:500'],
            'is_primary' => ['required', 'boolean'],
        ]);

        DB::transaction(function () use ($data, $id, $contactId) {
            if ($data['is_primary']) {
                DB::table('customer_contacts')->where('customer_id', $id)->where('id', '!=', $contactId)->update(['is_primary' => false]);
            }
            DB::table('customer_contacts')->where('id', $contactId)->update($data + ['updated_at' => now()]);
        });

        return ApiResponse::success(DB::table('customer_contacts')->where('id', $contactId)->first(), 'Kontak disimpan');
    }

    public function store(Request $request, int $id): JsonResponse
    {
        [, $error] = $this->guard($request, $id);
        if ($error) {
            return $error;
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'title' => ['nullable', 'string', 'max:120'],
            'phone' => ['required', 'string', 'max:40'],
            'cell_phone' => ['nullable', 'string', 'max:40'],
            'home_phone' => ['nullable', 'string', 'max:40'],
            'alt_phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:120'],
            'preferred_contact' => ['required', 'in:CELL,PHONE,EMAIL'],
            'comment' => ['nullable', 'string', 'max:500'],
            'is_primary' => ['required', 'boolean'],
        ]);

        $newId = DB::transaction(function () use ($data, $id, $request) {
            if ($data['is_primary']) {
                DB::table('customer_contacts')->where('customer_id', $id)->update(['is_primary' => false]);
            }

            return DB::table('customer_contacts')->insertGetId($data + [
                'customer_id' => $id,
                'created_by' => $request->user()->id,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        });

        return ApiResponse::success(DB::table('customer_contacts')->where('id', $newId)->first(), 'Kontak ditambahkan', 201);
    }
}
