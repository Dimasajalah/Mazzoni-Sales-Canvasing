<?php
//backend/app/Http/Controllers/Api/V1/CashAdvanceController.php
namespace App\Http\Controllers\Api\V1;

use App\Helpers\ApiResponse;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreCashAdvanceIssueRequest;
use App\Services\CashAdvance\CashDeskNotConfiguredException;
use App\Services\CashAdvance\PettyCashDashboardService;
use App\Services\CashAdvance\PettyCashIssueService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Dashboard + Catat Pengeluaran Cash Advance (FDD Sales Mobile - Cash Advance 4.4-4.8). */
class CashAdvanceController extends Controller
{
    public function __construct(
        private readonly PettyCashDashboardService $service,
        private readonly PettyCashIssueService $issueService,
        private readonly \App\Services\CashAdvance\PettyCashReceiptNotifService $receiptNotifService,
    ) {}

    public function summary(Request $request): JsonResponse
    {
        try {
            return ApiResponse::success($this->service->summary($request->user(), $this->month($request)));
        } catch (CashDeskNotConfiguredException $e) {
            return ApiResponse::error($e->getMessage(), ['code' => 'E-01'], 422);
        }
    }

    public function categories(Request $request): JsonResponse
    {
        return ApiResponse::success($this->service->categories($request->user(), $this->month($request)));
    }

    public function documents(Request $request): JsonResponse
    {
        $data = $request->validate([
            'direction' => 'required|in:issue,receipt',
            'operation_type' => 'nullable|string',
        ]);

        return ApiResponse::success($this->service->documents(
            $request->user(),
            $this->month($request),
            $data['direction'],
            $data['operation_type'] ?? null,
        ));
    }

    public function document(Request $request, string $cashDocument): JsonResponse
    {
        try {
            $doc = $this->service->document($request->user(), $cashDocument);
        } catch (\Throwable $e) {
            return ApiResponse::error('Detail dokumen tidak dapat dimuat. ' . $e->getMessage(), ['code' => 'E-12'], 502);
        }

        if ($doc === null) {
            return ApiResponse::error('Dokumen tidak ditemukan.', ['code' => 'E-13'], 404);
        }

        return ApiResponse::success($doc);
    }

    public function store(StoreCashAdvanceIssueRequest $request): JsonResponse
    {
        try {
            $result = $this->issueService->save($request->user(), $request->safe()->except('photos'), $request->file('photos'));
        } catch (CashDeskNotConfiguredException $e) {
            return ApiResponse::error($e->getMessage(), ['code' => 'E-01'], 422);
        } catch (\InvalidArgumentException $e) {
            return ApiResponse::error($e->getMessage(), ['code' => 'E-05'], 422);
        } catch (\Throwable $e) {
            return ApiResponse::error('Pengeluaran gagal disimpan. ' . $e->getMessage(), ['code' => 'E-08'], 422);
        }

        $doc = $result['cash_document'];
        $message = $result['attachment_failures']
            ? "Pengeluaran {$doc} tersimpan, tetapi foto bukti gagal diunggah."
            : "Pengeluaran {$doc} tersimpan";

        return ApiResponse::success($result, $message);
    }

    public function nextDocumentNumber(Request $request): JsonResponse
    {
        return ApiResponse::success(['cash_document' => $this->issueService->previewDocumentNumber($request->user())]);
    }

    public function uploadAttachments(Request $request, int $issue): JsonResponse
    {
        $request->validate(['photos' => 'required|array|min:1', 'photos.*' => 'file|mimes:jpg,jpeg,png|max:10240']);

        try {
            $failed = $this->issueService->retryAttachments($request->user(), $issue, $request->file('photos'));
        } catch (\RuntimeException $e) {
            return ApiResponse::error($e->getMessage(), ['code' => 'E-11'], 422); // >3 foto
        }

        return ApiResponse::success(['attachment_failures' => $failed]);
    }

    public function receiptNotifications(Request $request): JsonResponse
    {
        return ApiResponse::success($this->receiptNotifService->forUser($request->user()));
    }

    public function markReceiptNotificationsViewed(Request $request): JsonResponse
    {
        $this->receiptNotifService->markAllViewed($request->user());

        return ApiResponse::success(null);
    }

    private function month(Request $request): string
    {
        return $request->query('month') ?: now()->format('Y-m');
    }
}
