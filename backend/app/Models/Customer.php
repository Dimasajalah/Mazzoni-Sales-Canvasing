<?php
// backend/app/Models/Customer.php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Facades\Storage;

class Customer extends Model
{
    protected $appends = ['store_photo_url'];
    protected $fillable = [
        'customer_code',
        'name',
        'customer_group',
        'customer_type',
        'grade',
        'address',
        'city',
        'phone',
        'email',
        'npwp',
        'nik_pic',
        'nitku',
        'rating',
        'kecamatan',
        'kelurahan',
        'province',
        'postal_code',
        'country',
        'register_date',
        'sales_notes',
        'credit_limit',
        'credit_hold',
        'latitude',
        'longitude',
        'salesperson_id',
        'active',
        'epicor_customer_num',
        'external_system',
        'external_id',
        'sync_status',
        'last_sync_at',
        'salesperson_name',
        'territory',
        'territory_desc',
        'min_shelf_life_days',
        'credit_hold',
        'payment_terms',
        'terms_desc',
        'currency',
        'claim_balance',
        'credit_total',
        'credit_limit',
        'estimated_potential_value',
        'store_photo_path',
        'store_photo_taken_at',
        'journey_task_set',
        'is_b2b',
        'reason_code',
    ];

    protected function casts(): array
    {
        return [
            'credit_limit' => 'decimal:2',
            'credit_hold' => 'boolean',
            'latitude' => 'decimal:7',
            'longitude' => 'decimal:7',
            'rating' => 'decimal:1',
            'register_date' => 'date',
            'active' => 'boolean',
            'last_sync_at' => 'datetime',
            'is_b2b' => 'boolean',
            'store_photo_taken_at' => 'datetime',
        ];
    }

    public function salesperson(): BelongsTo
    {
        return $this->belongsTo(User::class, 'salesperson_id');
    }

    /** Lead asal customer ini (leads.customer_id). Yang terbaru bila ada lebih dari satu. */
    public function lead(): HasOne
    {
        return $this->hasOne(Lead::class)->latestOfMany();
    }

    public function visits(): HasMany
    {
        return $this->hasMany(Visit::class);
    }

    public function samples(): HasMany
    {
        return $this->hasMany(ProductSample::class);
    }

    public function salesOrders(): HasMany
    {
        return $this->hasMany(SalesOrder::class);
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class);
    }

    public function expenses(): HasMany
    {
        return $this->hasMany(Expense::class);
    }

    public function returnRequests(): HasMany
    {
        return $this->hasMany(ReturnRequest::class);
    }

    public function promoOffers(): HasMany
    {
        return $this->hasMany(PromoOfferHistory::class);
    }

    public function getStorePhotoUrlAttribute(): ?string
    {
        if (! $this->store_photo_path) {
            return null;
        }

        /** @var \Illuminate\Filesystem\FilesystemAdapter $disk */
        $disk = Storage::disk('public');

        return $disk->url($this->store_photo_path);
    }
}
