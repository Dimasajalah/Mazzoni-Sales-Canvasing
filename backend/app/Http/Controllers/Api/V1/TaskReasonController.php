<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\Epicor\EpicorReasonService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Throwable;

class TaskReasonController extends Controller
{
    public function index(Request $request, EpicorReasonService $reasons): JsonResponse
    {
        $conclusion = strtoupper((string) $request->query('conclusion'));
        abort_unless(in_array($conclusion, ['NEXT', 'WIN', 'LOSE'], true), 422, 'conclusion harus NEXT, WIN atau LOSE.');

        try {
            return response()->json(['data' => $reasons->forConclusion($conclusion)]);
        } catch (Throwable $e) {
            Log::error('Reason Code Epicor gagal dibaca', ['conclusion' => $conclusion, 'error' => $e->getMessage()]);
            abort(502, 'Gagal membaca Reason Code dari Epicor.');
        }
    }
}