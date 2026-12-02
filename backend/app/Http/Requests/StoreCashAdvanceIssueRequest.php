<?php
//backend/app/Http/Requests/StoreCashAdvanceIssueRequest.php
namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreCashAdvanceIssueRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'operation_type' => ['required', 'string'],       // kosong -> E-03
            'display_name' => ['required', 'string'],
            'cash_amount' => ['required', 'integer', 'min:1'], // <=0 -> E-04 (E-05 dicek terpisah vs saldo)
            'customer_ref' => ['nullable', 'string'],
            'comment' => ['required', 'string'],               // kosong ->E-06
            'photos' => ['required', 'array', 'min:1', 'max:1'], // kosong -> E-07, >1 -> E-11
            'photos.*' => ['file', 'mimes:jpg,jpeg,png', 'max:10240'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            $comment = (string) $this->input('comment', '');
            $customerRef = $this->input('customer_ref');
            if (! empty($customerRef)) {
                $comment .= "\nCustomer: ".$customerRef;
            }
            if (mb_strlen($comment) > 1000) {
                $validator->errors()->add('comment', 'Keterangan maksimal 1.000 karakter.'); // E-12
            }
        });
    }

    public function messages(): array
    {
        return [
            'operation_type.required' => 'Pilih kategori pengeluaran.',
            'cash_amount.min' => 'Nominal harus lebih dari Rp 0.',
            'comment.required' => 'Keterangan wajib diisi.',
            'photos.required' => 'Lampirkan minimal 1 foto bukti.',
            'photos.max' => 'Maksimal 1 foto bukti.',
        ];
    }
}