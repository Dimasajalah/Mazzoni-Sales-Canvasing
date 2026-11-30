<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('competitors', function (Blueprint $table) {
            if (! Schema::hasColumn('competitors', 'code')) {
                $table->string('code', 30)->nullable();
            }
            if (! Schema::hasColumn('competitors', 'fax')) {
                $table->string('fax', 40)->nullable();
            }
            if (! Schema::hasColumn('competitors', 'url')) {
                $table->string('url', 255)->nullable();
            }
            if (! Schema::hasColumn('competitors', 'city')) {
                $table->string('city', 100)->nullable();
            }
            if (! Schema::hasColumn('competitors', 'state_prov')) {
                $table->string('state_prov', 100)->nullable();
            }
            if (! Schema::hasColumn('competitors', 'postal_code')) {
                $table->string('postal_code', 20)->nullable();
            }
            if (! Schema::hasColumn('competitors', 'country')) {
                $table->string('country', 60)->nullable();
            }
            if (! Schema::hasColumn('competitors', 'comments')) {
                $table->text('comments')->nullable();
            }
            if (! Schema::hasColumn('competitors', 'inactive')) {
                $table->boolean('inactive')->default(false);
            }
        });
    }

    public function down(): void
    {
        Schema::table('competitors', function (Blueprint $table) {
            foreach (['code', 'fax', 'url', 'city', 'state_prov', 'postal_code', 'country', 'comments', 'inactive'] as $col) {
                if (Schema::hasColumn('competitors', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};