<?php
//backend/database/migrations/2026_11_02_000001_add_customer_code_to_leads_table.php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('leads', function (Blueprint $table) {
            // "Customer Code" di form New Lead (dokumen hal. 12) -- MZ + 5 digit urut, mis. MZ00231.
            // Beda dari Customer.customer_code (yang baru terisi setelah lead disinkronkan jadi
            // Customer Epicor beneran) -- ini nomor referensi internal Mazzoni, dibuat pas lead
            // didaftarkan, sebelum Epicor tau soal prospek ini sama sekali.
            $table->string('customer_code')->nullable()->unique()->after('business_name');
        });
    }

    public function down(): void
    {
        Schema::table('leads', function (Blueprint $table) {
            $table->dropColumn('customer_code');
        });
    }
};