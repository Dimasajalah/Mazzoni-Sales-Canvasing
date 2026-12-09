#!/bin/bash
cd /var/www/mazzoni/backend || exit 1
W=$(grep -rl "class EpicorPettyCashIssueWriter" app | head -1)

echo "### 1. Tabel terkait audit / petty cash"
php artisan db:show --tables 2>/dev/null | grep -iE "audit|activity|history|log|petty|cash|payment|desk|notif"

echo "### 2. Mekanisme audit di kode"
grep -rniE "audit|activitylog|Auditable|::observe\(|Observer" app database/migrations composer.json | head -30

echo "### 3. Identitas yang ikut terkirim ke Epicor ($W)"
grep -nE "Comment|RepID|salesperson|Reason|RecipientType|username|Auth::|auth\(" "$W" | head -40

echo "### 4. Penanganan gagal foto / error sync"
grep -rnE "Foto bukti gagal|epicor_error|->attach\(" app | head -20

echo "### 5. Seed demo dan sync legacy"
grep -rnE "seedIfEmpty|cash-advance:sync" app routes | head -20

echo "### 6. Jadwal otomatis"
grep -nE "schedule|command\(" routes/console.php app/Console/Kernel.php 2>/dev/null | head -20

echo "### 7. Middleware dan role di route"
grep -nE "cash-advance|payments|middleware|role" routes/api.php | head -50