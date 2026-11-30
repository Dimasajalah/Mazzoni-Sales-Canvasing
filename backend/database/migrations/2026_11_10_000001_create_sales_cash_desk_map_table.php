<?php
//backend/database/migrations/2026_11_10_000001_create_sales_cash_desk_map_table.php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Pengganti UD02_BMT_SalesCashDesk versi FDD -- disimpan di Laravel karena belum ada akses
        // Database Management di Epicor untuk bikin UD table baru. Fungsinya identik: Sales ID -> Petty Cash Desk.
        Schema::create('sales_cash_desk_map', function (Blueprint $table) {
            $table->id();
            $table->string('sales_username', 100)->unique(); // cocok users.username
            $table->string('cash_desk_id', 12); // CashDeskID Epicor, mis. UJIMP
            $table->string('epicor_username', 100)->nullable();
            $table->text('epicor_password')->nullable();
            $table->boolean('active')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sales_cash_desk_map');
    }
};