<?php
namespace App\Http\Controllers\Api\V1;

use App\Helpers\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\SalesCashDeskMap;
use App\Models\User;
use App\Services\Epicor\EpicorClient;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Admin: lookup Sales <-> Petty Cash Desk Epicor, pengganti config('cash_advance.sales_cash_desk_map'). */
class SalesCashDeskController extends Controller
{
    private function assertAdmin(Request $request): ?JsonResponse
    {
        if (! in_array($request->user()->role, ['admin', 'supervisor'], true)) {
            return ApiResponse::error('Tidak berhak mengakses fitur ini', null, 403);
        }

        return null;
    }

    /** Daftar mapping yang sudah ada + daftar sales (users role=sales) untuk dropdown. */
    public function index(Request $request): JsonResponse
    {
        if ($deny = $this->assertAdmin($request)) {
            return $deny;
        }

        return ApiResponse::success([
            'mappings' => SalesCashDeskMap::orderByDesc('id')->get(),
            'sales_users' => User::where('role', 'sales')->orderBy('name')->get(['id', 'name', 'username']),
        ]);
    }

    /** Cari Cash Desk Epicor berdasarkan nama (poin "lookup" dari tim functional). */
    public function searchEpicor(Request $request, EpicorClient $client): JsonResponse
    {
        if ($deny = $this->assertAdmin($request)) {
            return $deny;
        }

        $data = $request->validate(['q' => ['nullable', 'string']]);

        try {
            $rows = EpicorClient::forPettyCash()->searchCashDesks($data['q'] ?? null);
        } catch (\Throwable $e) {
            return ApiResponse::error($e->getMessage(), null, 502);
        }

        return ApiResponse::success($rows);
    }

    /** Simpan/perbarui mapping Sales ID -> CashDeskID hasil pilihan admin dari hasil lookup. */
    public function store(Request $request): JsonResponse
    {
        if ($deny = $this->assertAdmin($request)) {
            return $deny;
        }

        $data = $request->validate([
            'sales_username' => ['required', 'string', 'max:100'],
            'cash_desk_id' => ['required', 'string', 'max:12'],
            'epicor_username' => ['nullable', 'string', 'max:100'],
            'epicor_password' => ['nullable', 'string'],
        ]);

        $mapping = SalesCashDeskMap::updateOrCreate(
            ['sales_username' => $data['sales_username']],
            array_filter([
                'cash_desk_id' => $data['cash_desk_id'],
                'active' => true,
                'epicor_username' => $data['epicor_username'] ?? null,
                // Password cuma ditimpa kalau diisi -- field kosong di form edit artinya
                // "jangan ubah password yang sudah tersimpan", bukan "hapus password".
                'epicor_password' => $data['epicor_password'] ?? null,
            ], fn ($v, $k) => $k !== 'epicor_password' || $v !== null, ARRAY_FILTER_USE_BOTH),
        );

        return ApiResponse::success($mapping, 'Mapping Cash Desk tersimpan');
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        if ($deny = $this->assertAdmin($request)) {
            return $deny;
        }

        SalesCashDeskMap::where('id', $id)->delete();

        return ApiResponse::success(null, 'Mapping dihapus');
    }
}