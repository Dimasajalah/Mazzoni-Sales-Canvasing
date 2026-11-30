<?php
//backend/app/Models/ReturnTrackerEvent.php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ReturnTrackerEvent extends Model
{
    protected $fillable = [
        'return_request_id', 'sort', 'step', 'title', 'description', 'state', 'detail', 'event_at',
    ];

    protected $casts = ['detail' => 'array', 'event_at' => 'datetime'];

    public function returnRequest(): BelongsTo
    {
        return $this->belongsTo(ReturnRequest::class);
    }
}