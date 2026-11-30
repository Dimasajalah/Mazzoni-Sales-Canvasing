<?php
//backend/database/migrations/2026_11_24_000005_create_return_tracker_events.php

use App\Models\ReturnRequest;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Tabel langkah Tracker RMA (template "35 Return Tracker") + data staging untuk retur Open PT MULYA ADI (RTN-TPL-001),
 * termasuk mengisi RMA Number-nya (RMA 1).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('return_tracker_events')) {
            Schema::create('return_tracker_events', function (Blueprint $t) {
                $t->id();
                $t->foreignId('return_request_id')->constrained()->cascadeOnDelete();
                $t->unsignedSmallInteger('sort')->default(0);
                $t->string('step', 30);              // draft | accepted | receipt | disposition
                $t->string('title');
                $t->string('description')->nullable();
                $t->string('state', 10)->default('done'); // done | active
                $t->json('detail')->nullable();      // khusus disposition: dispose_to, quantity, inspected_by, warehouse_bin
                $t->timestamp('event_at')->nullable();
                $t->timestamps();
            });
        }

        $ret = ReturnRequest::where('return_number', 'RTN-TPL-001')->first();
        if (! $ret) {
            return;
        }

        // RMA Number PT MULYA ADI (unik; dilewati kalau sudah dipakai retur lain)
        if (! ReturnRequest::where('rma_number', '1')->where('id', '!=', $ret->id)->exists()) {
            $ret->forceFill(['rma_number' => '1'])->save();
        }

        if (DB::table('return_tracker_events')->where('return_request_id', $ret->id)->exists()) {
            return;
        }

        $now = now();
        $rows = [
            ['step' => 'draft', 'title' => 'Draft', 'state' => 'done', 'event_at' => '2026-09-17 09:10:00',
                'description' => 'Dibuat oleh sales mobile · 17 Sep 2026, 09.10', 'detail' => null],
            ['step' => 'accepted', 'title' => 'Accepted', 'state' => 'done', 'event_at' => '2026-09-17 09:42:00',
                'description' => 'RMA Open, line & foto bukti lengkap · 17 Sep 2026, 09.42', 'detail' => null],
            ['step' => 'receipt', 'title' => 'Receipt', 'state' => 'done', 'event_at' => '2026-11-11 09:00:00',
                'description' => '100 PCS diterima di Gudang Utama, Bin GU · 11 Nov 2026', 'detail' => null],
            ['step' => 'disposition', 'title' => 'Dispositions', 'state' => 'active', 'event_at' => null,
                'description' => 'Menunggu hasil QC Incoming',
                'detail' => json_encode([
                    'dispose_to' => 'Return Shipment',
                    'quantity' => '5 GR',
                    'inspected_by' => 'Ryan Perdana',
                    'warehouse_bin' => 'Gudang Gujati / Bin 001',
                ])],
        ];
        foreach ($rows as $i => $r) {
            DB::table('return_tracker_events')->insert($r + [
                'return_request_id' => $ret->id, 'sort' => $i + 1, 'created_at' => $now, 'updated_at' => $now,
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('return_tracker_events');
        $ret = ReturnRequest::where('return_number', 'RTN-TPL-001')->first();
        if ($ret) {
            $ret->forceFill(['rma_number' => null])->save();
        }
    }
};