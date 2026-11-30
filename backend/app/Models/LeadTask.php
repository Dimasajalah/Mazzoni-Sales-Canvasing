<?php
// backend/app/Models/LeadTask.php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Tugas nyata milik lead, hasil generate dari TaskTemplate. */
class LeadTask extends Model
{
    public const OPEN = 'OPEN';

    public const DONE = 'DONE';

    protected $fillable = [
        'lead_id', 'task_template_id', 'seq', 'code', 'name', 'task_type', 'stage', 'pipeline_step',
        'is_closing', 'mandatory', 'actions', 'assigned_to', 'due_date', 'status',
        'pct_complete', 'conclusion', 'reason_code', 'task_status', 'remark', 'completed_at',
    ];

    protected $appends = ['required_role'];

    protected function casts(): array
    {
        return [
            'is_closing' => 'boolean',
            'mandatory' => 'boolean',
            'actions' => 'array',
            'due_date' => 'date:Y-m-d',
            'completed_at' => 'datetime',
            'pct_complete' => 'integer',
        ];
    }

    protected static function booted(): void
    {
        // Task ID (BRANDAW, VRFKSNOO, ...) disalin dari template saat tugas dibuat.
        static::creating(function (LeadTask $task) {
            if (! $task->task_template_id) {
                return;
            }
            if (! $task->code) {
                $task->code = TaskTemplate::whereKey($task->task_template_id)->value('code');
            }
            // Pemberian Sample bernomor: GIVESMPL1, GIVESMPL2, ... menurut urutan tugas sampling milik lead yang sama.
            if ($task->code && str_starts_with($task->code, 'GIVESMPL')) {
                $count = static::where('lead_id', $task->lead_id)->where('pipeline_step', 'sampling')->count();
                $task->code = 'GIVESMPL'.($count + 1);
            }
        });
    }

    public function lead(): BelongsTo
    {
        return $this->belongsTo(Lead::class);
    }

    public function template(): BelongsTo
    {
        return $this->belongsTo(TaskTemplate::class, 'task_template_id');
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }
    /** Peran yang dibutuhkan, dibaca dari template (lead_tasks hanya menyimpan task_template_id). */
    protected function requiredRole(): Attribute
    {
        // Nilai di task didahulukan (mis. Pengiriman Sample = RnD), kalau kosong ikut template.
        return Attribute::get(fn ($value) => $value ?: $this->template?->required_role);
    }

    public function isOpen(): bool
    {
        return $this->status === self::OPEN;
    }
}
