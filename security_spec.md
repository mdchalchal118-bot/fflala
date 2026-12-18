# LALA DIGITAL — Security Specification & Threat Model

## 1. Data Invariants
1. **Admin Authority**: Only the bootstrapped verified owner (`mdchalchal118@gmail.com`) or UIDs explicitly registered in `/admins/{uid}` by an existing verified admin can perform administrative mutations or read private records.
2. **Draft & Private Tool Isolation**: Tools with `status != 'PUBLIC'` or `isPublished != true` are strictly invisible to non-admin `get` and `list` queries.
3. **Private File Protection**: Files with `visibility == 'PRIVATE'` cannot be read, listed, or downloaded by non-admin users.
4. **PII Isolation (Split Collection)**: Customer PII (`contactInfo`, `paymentReference`, `customerName`, `gameUidOrGuildId`, `internalNotes`) resides exclusively in `/orders/{orderId}` (Admin-only `get`/`list`/`update`/`delete`). Public status tracking uses `/order_trackers/{orderCode}` (no PII, `allow list: if isAdmin()`, `allow get` only by exact valid `orderCode`).
5. **Atomic Order & Instant SMS Claim Integrity**: Every public order creation must atomically create both `/orders/{orderId}` and `/order_trackers/{orderCode}` in a single batch (`existsAfter`), starting at `status == 'Pending'` unless proven in the same atomic batch against an `'available'` `/payment_sms_claims/{claimHash}` matching `amount` (which is simultaneously marked `'claimed'`). Customers cannot forge `'Completed'` or `'Confirmed'` statuses without a valid unused SMS claim.
6. **Payment SMS Isolation**: Raw SMS records (`/payment_sms_records`) are Admin-only. Public instant verification uses only exact SHA-256(`TrxID|Amount`) lookup on `/payment_sms_claims/{claimHash}` with `allow list: if isAdmin()`.
7. **Privilege Escalation Prevention**: `/users/{uid}` strictly forbids `role` or `isAdmin` keys via `hasOnly()`. `/admins/{uid}` is writable only by verified admins.
8. **Temporal & ID Integrity**: All document IDs are validated with `isValidId()` (or `isValidClaimHash()`), all strings enforce `.size()` bounds, and timestamps enforce `request.time`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Self-Admin Registration**: Non-admin authenticated user attempts `setDoc(doc(db, 'admins', uid), { role: 'super_admin' })` -> `PERMISSION_DENIED`.
2. **User Profile Role Injection**: Non-admin user attempts `setDoc(doc(db, 'users', uid), { uid, email, displayName, role: 'admin', isAdmin: true })` -> `PERMISSION_DENIED`.
3. **Unverified Admin Email Spoof**: User with matching email but `email_verified: false` attempts admin read/write -> `PERMISSION_DENIED`.
4. **Draft Tool Scraping**: Anonymous or non-admin user runs `getDocs(collection(db, 'tools'))` without `status == 'PUBLIC'` filter or fetches a `DRAFT` tool -> `PERMISSION_DENIED`.
5. **Private File Exfiltration**: Non-admin user attempts `getDoc(doc(db, 'files', 'private-file-id'))` where `visibility == 'PRIVATE'` -> `PERMISSION_DENIED`.
6. **Customer Order PII Scraping**: Non-admin user runs `getDocs(collection(db, 'orders'))` or `getDoc(doc(db, 'orders', 'any-id'))` -> `PERMISSION_DENIED`.
7. **Order Tracker Enumeration**: Non-admin user runs `getDocs(collection(db, 'order_trackers'))` (`list`) -> `PERMISSION_DENIED`.
8. **Pre-Confirmed Order Forgery**: Customer submits order with `status: 'Completed'` or `internalNotes: 'Verified'` -> `PERMISSION_DENIED`.
9. **Orphaned Order Without Tracker**: Client attempts to create `/orders/{orderId}` without the paired `/order_trackers/{orderCode}` in the same batch -> `PERMISSION_DENIED`.
10. **Disabled Product Tampering**: Non-admin attempts to update `/topup_products/{id}` price to `0` -> `PERMISSION_DENIED`.
11. **Oversized String / Resource Exhaustion**: Attacker submits a 200KB description or 500-char document ID -> `PERMISSION_DENIED`.
12. **Timestamp Backdating / Tampering**: Client submits `createdAt` with a spoofed past timestamp instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
