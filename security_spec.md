# Security Specification — WargaRapi RT/RW

## 1. Data Invariants
1. **Default Deny**: Semua path yang tidak dicocokkan secara eksplisit ditolak (`allow read, write: if false`).
2. **Verified Identity**: Semua operasi baca dan tulis membutuhkan `request.auth != null` dan `request.auth.token.email_verified == true`.
3. **RBAC Master Source of Truth**:
   - Admin bootstrap: `request.auth.token.email == 'sofyanhadiprayitno@gmail.com'` (terverifikasi).
   - Admin pengurus: dokumen `/officers/{uid}` ada dengan `isAdmin == true` dan `status == 'Aktif'`.
   - Pengurus aktif: dokumen `/officers/{uid}` ada dengan `status == 'Aktif'`.
   - Pengguna non-pengurus tidak dapat membaca atau menulis PII warga, tagihan, kas, pengaduan, surat, maupun arsip.
4. **Immutable Ownership & Temporal Integrity**:
   - `createdAt == request.time` pada `create`.
   - `updatedAt == request.time` pada `create` dan `update`.
   - `createdBy == request.auth.uid` pada `create` dan tidak boleh diubah pada `update`.
5. **Strict Schema & Bounds**:
   - Semua helper `isValid[Entity](data)` memeriksa `hasAll`, `hasOnly`, tipe data, batas `.size()` untuk setiap string/list, serta enum status.
   - Dokumen `archiveBlobs` dibatasi maksimal 360000 karakter (~250KB file asli).

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Resident Read**: `GET /residents/r1` tanpa auth -> DENIED.
2. **Unverified Email Spoof**: `GET /residents/r1` dengan `email: 'sofyanhadiprayitno@gmail.com'`, `email_verified: false` -> DENIED.
3. **Non-Officer PII Read**: `GET /residents/r1` oleh user Google terverifikasi yang tidak terdaftar di `/officers` -> DENIED.
4. **Self-Assigned Admin Registration**: User biasa melakukan `CREATE /officers/{uid}` dengan `{ isAdmin: true, status: 'Aktif' }` tanpa undangan -> DENIED.
5. **Shadow Field Injection on Resident**: Pengurus melakukan `CREATE /residents/r2` dengan field tambahan `isVerified: true` -> DENIED (`hasOnly`).
6. **Creator Spoofing**: Pengurus melakukan `CREATE /cashTransactions/c1` dengan `createdBy: 'other-uid'` -> DENIED.
7. **Timestamp Forgery**: Pengurus melakukan `CREATE /complaints/p1` dengan `createdAt: '2020-01-01T00:00:00Z'` -> DENIED (`== request.time`).
8. **ID Poisoning**: `CREATE /letters/<150-char-invalid-id>` -> DENIED (`isValidId`).
9. **Oversized Archive Blob**: `CREATE /archiveBlobs/a1` dengan `dataUrl` 450KB -> DENIED (`.size() <= 360000`).
10. **Non-Admin Settings Tamper**: Pengurus non-admin melakukan `UPDATE /settings/main` -> DENIED.
11. **Immutable Field Mutation**: Pengurus melakukan `UPDATE /duesBills/b1` mengubah `createdAt` atau `createdBy` -> DENIED.
12. **Negative Financial Amount**: Pengurus melakukan `CREATE /duesPayments/pay1` dengan `amount: -50000` -> DENIED (`> 0`).
