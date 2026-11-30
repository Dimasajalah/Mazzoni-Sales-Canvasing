<?php
//backend/app/Http/Controllers/Api/V1/NotificationController.php
namespace App\Http\Controllers\Api\V1;

use App\Helpers\ApiResponse;
use App\Http\Controllers\Controller;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function __construct(private readonly NotificationService $service)
    {
    }

    public function index(Request $request): JsonResponse
    {
        return ApiResponse::success($this->service->list($request->user()));
    }

    public function read(Request $request, int $id): JsonResponse
    {
        $this->service->markRead($request->user(), $id);

        return ApiResponse::success(null);
    }

    public function readAll(Request $request): JsonResponse
    {
        $this->service->markAllRead($request->user());

        return ApiResponse::success(null);
    }
}