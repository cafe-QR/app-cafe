# Security Specification — CafeDesk

## 1. Data Invariants
1. A cafe owner cannot self-activate or extend their own yearly subscription (`subscriptionStatus`, `subscriptionPlan`, `subscriptionExpiresAt`). Only verified Admin (`codingandstuff235@gmail.com` with `email_verified == true` or `/admins/{uid}`) may activate subscriptions.
2. Every `paymentRequests` document created by a cafe owner must target `upiRecipient == '8319070231@fam'`, carry an exact plan amount (`2000`, `2500`, or `3000`), and start with `status == 'pending'`.
3. Online website orders (`source == 'website'`) may only be created against an existing cafe whose `acceptingOrders == true`, `subscriptionStatus == 'active'`, and `subscriptionExpiresAt > request.time`.
4. Customer PII inside `/cafes/{cafeId}/orders` (`customerName`, `customerPhone`, `notes`) is readable strictly by the cafe's owner or Admin—never publicly listable or readable.
5. Private billing settings inside `/cafes/{cafeId}/private` (`ownerEmail`, `gstNumber`, `cafeUpiId`) are readable and writable strictly by the cafe owner or Admin.
6. Terminal order states (`completed`, `cancelled`) and terminal payment states (`approved`, `rejected`) are immutable for non-admin users.
7. All timestamps (`createdAt`, `updatedAt`) are strictly bound to `request.time`.

## 2. The Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Cafe creation attempting `subscriptionStatus: "active"` by non-admin.
2. Cafe update by owner attempting to modify `subscriptionExpiresAt` +365 days.
3. PaymentRequest creation with `status: "approved"` directly.
4. PaymentRequest creation with tampered `amount: 1` or `upiRecipient: "attacker@upi"`.
5. PaymentRequest update by cafe owner trying to flip `status: "approved"`.
6. PaymentRequest create with shadow ghost field `isVerified: true`.
7. Order read/list by unauthenticated user or another cafe owner.
8. Order creation against an expired or unpaid cafe.
9. Order creation with oversized `items` array (>30 items) or negative `total`.
10. Order update attempting to change `ownerId`, `cafeId`, or `createdAt`, or modify an already `completed` order.
11. Unverified email spoofing admin email `codingandstuff235@gmail.com` with `email_verified: false`.
12. Creating `/cafes/{cafeId}` with oversized/invalid ID containing spaces or >128 chars.
