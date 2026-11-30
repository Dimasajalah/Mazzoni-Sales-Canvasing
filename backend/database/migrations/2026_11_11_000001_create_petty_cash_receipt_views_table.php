<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('petty_cash_receipt_views', function (Blueprint $table) {
            $table->id();
            $table->string('sales_username');
            $table->string('reference_num');
            $table->timestamp('viewed_at');
            $table->unique(['sales_username', 'reference_num']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('petty_cash_receipt_views');
    }
};