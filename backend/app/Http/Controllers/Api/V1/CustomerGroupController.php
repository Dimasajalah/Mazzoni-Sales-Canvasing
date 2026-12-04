<?php
// backend/app/Http/Controllers/Api/V1/CustomerGroupController.php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\Epicor\EpicorCustomerGroupService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Log;

class CustomerGroupController extends Controller
{
    public function index(EpicorCustomerGroupService $groups): JsonResponse
    {
        try {
            $data = $groups->all();
        } catch (\Throwable $e) {
            Log::warning('Daftar Customer Group dari Epicor gagal dimuat', ['error' => $e->getMessage()]);
            $data = [];
        }

        return response()->json(['success' => true, 'message' => 'OK', 'data' => $data]);
    }
}