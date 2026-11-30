<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            foreach (['person_contact_id', 'role_name', 'role_code', 'reports_to'] as $col) {
                if (! Schema::hasColumn('users', $col)) {
                    $table->string($col)->nullable();
                }
            }
        });

        // Data contoh staging untuk halaman Profile (hanya user demo rizki.pratama)
        DB::table('users')->where('username', 'rizki.pratama')->update([
            'person_contact_id' => '32',
            'role_name' => 'Sales Order Mobile',
            'role_code' => 'Sales Order',
            'reports_to' => 'Kamal Muktar S.Sos',
        ]);
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            foreach (['person_contact_id', 'role_name', 'role_code', 'reports_to'] as $col) {
                if (Schema::hasColumn('users', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};