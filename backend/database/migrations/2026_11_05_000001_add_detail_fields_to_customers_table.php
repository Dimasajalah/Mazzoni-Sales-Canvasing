<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            $table->string('nik_pic', 32)->nullable()->after('npwp');
            $table->string('nitku', 32)->nullable()->after('nik_pic');
            $table->decimal('rating', 2, 1)->nullable()->after('nitku');
            $table->string('kecamatan', 100)->nullable()->after('address');
            $table->string('kelurahan', 100)->nullable()->after('kecamatan');
            $table->string('province', 100)->nullable()->after('city');
            $table->string('postal_code', 10)->nullable()->after('province');
            $table->string('country', 100)->nullable()->after('postal_code');
            $table->date('register_date')->nullable()->after('country');
        });
    }

    public function down(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            $table->dropColumn(['nik_pic', 'nitku', 'rating', 'kecamatan', 'kelurahan', 'province', 'postal_code', 'country', 'register_date']);
        });
    }
};