<?php
// backend/database/migrations/2026_11_02_000002_add_epicor_login_to_sales_cash_desk_map.php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Migrasi ini berjalan sebelum 2026_11_10_000001_create_sales_cash_desk_map_table.php,
        // jadi di database kosong (tes, instalasi baru) tabelnya belum ada -> lewati saja.
        // Kolom yang sama dibuat langsung oleh migrasi create tersebut.
        if (! Schema::hasTable('sales_cash_desk_map') || Schema::hasColumn('sales_cash_desk_map', 'epicor_username')) {
            return;
        }

        Schema::table('sales_cash_desk_map', function (Blueprint $table) {
            // Login Epicor milik sales ini sendiri -- dipakai saat bikin Cash Issue baru, biar
            // tercatat di Epicor sebagai dilakukan sales itu, bukan akun servis generik ("manager").
            // epicor_password dienkripsi otomatis lewat cast model (bukan plain text di database).
            $table->string('epicor_username', 100)->nullable()->after('cash_desk_id');
            $table->text('epicor_password')->nullable()->after('epicor_username');
        });
    }

    public function down(): void
    {
        Schema::table('sales_cash_desk_map', function (Blueprint $table) {
            $table->dropColumn(['epicor_username', 'epicor_password']);
        });
    }
};