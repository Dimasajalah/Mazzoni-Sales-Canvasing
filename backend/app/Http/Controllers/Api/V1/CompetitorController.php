<?php
// backend/app/Http/Controllers/Api/V1/CompetitorController.php

namespace App\Http\Controllers\Api\V1;

use App\Helpers\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\Competitor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CompetitorController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        return ApiResponse::success(
            Competitor::query()
                ->when($request->filled('q'), fn($q) => $q->where('name', 'like', '%' . $request->get('q') . '%'))
                ->orderBy('name')
                ->get()
        );
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $competitor = Competitor::findOrFail($id);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'address' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:40'],
            'fax' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:120'],
            'url' => ['nullable', 'string', 'max:255'],
            'city' => ['nullable', 'string', 'max:100'],
            'state_prov' => ['nullable', 'string', 'max:100'],
            'postal_code' => ['nullable', 'string', 'max:20'],
            'country' => ['nullable', 'string', 'max:60'],
            'comments' => ['nullable', 'string', 'max:1000'],
            'inactive' => ['nullable', 'boolean'],
        ]);

        $competitor->forceFill($data)->save();

        return ApiResponse::success($competitor->fresh(), 'Competitor disimpan');
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'address' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:120'],
        ]);

        return ApiResponse::success(Competitor::create($data), 'Kompetitor ditambahkan', 201);
    }
}
