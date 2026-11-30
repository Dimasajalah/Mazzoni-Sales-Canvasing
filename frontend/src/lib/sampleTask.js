// frontend/src/lib/sampleTask.js
// Task Sample yang memakai halaman dengan kartu form (Product Group, Part, Rev, Description, Package Size, Qty Given,
// Comment Quote/Order): Pemberian Sample 2 dst dan Pengiriman Sample N (Figma 53 sampai 63).
// Pemberian Sample 1 memakai halaman task biasa dengan "+ Add Line" (Figma 48).
export const LINE_TASK_NAME = /^(Pemberian Sample [2-9]|[2-9]\/3|Pengiriman Sample \d+|Feedback Sample \d+)$/

export const isLineTask = (task) => String(task?.code || '').startsWith('GIVESMPL') && LINE_TASK_NAME.test(String(task?.name || ''))