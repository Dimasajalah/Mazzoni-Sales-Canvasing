<?php
//backend/routes/console.php
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('cash-advance:sync')->everyFiveMinutes()->withoutOverlapping();

Schedule::command('epicor:sync-customers')
    ->everyThirtyMinutes()
    ->withoutOverlapping()
    ->onFailure(function () {
        \Illuminate\Support\Facades\Log::error('Scheduled epicor:sync-customers gagal.');
    });

    
Schedule::command('ar:sync --apply --force')
    ->everyThirtyMinutes()
    ->withoutOverlapping()
    ->onFailure(function () {
        \Illuminate\Support\Facades\Log::error('Scheduled ar:sync gagal.');
    });

