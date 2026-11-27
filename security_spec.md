# Security Specification: Pizarrón Kanban de Producción

## 1. Data Invariants
1. Every document in `/productionOrders/{orderId}` must have a valid `orderId` matching `^[a-zA-Z0-9_-]+$` (max 128 chars) and `data.id == orderId`.
2. Every document must belong to a verified authenticated user: `request.auth != null`, `request.auth.token.email_verified == true`, and `data.ownerId == request.auth.uid`.
3. `ownerId` and `createdAt` are immutable after creation; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
4. All strings enforce strict `.size()` bounds matching `firebase-blueprint.json`; `code` matches `^OP-[0-9]{1,8}$`, `dueDate` matches `^[0-9]{4}-[0-9]{2}-[0-9]{2}$`, `shift` is in `['Matutino', 'Vespertino', 'Nocturno']`, `priority` is in `['ALTA', 'MEDIA', 'BAJA']`, and `stage` is in `['todo', 'in_progress', 'quality', 'done']`.
5. `quantity` must be an integer between `1` and `1000000`; `position` must be an integer between `0` and `100000`.
6. List queries (`allow list`) enforce `resource.data.ownerId == request.auth.uid` rule-side without `get()` or `exists()` calls.
7. Updates are partitioned into strict action-based branches (`affectedKeys().hasOnly(...)`) preventing shadow fields or immutable field mutations.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Create**: Create `/productionOrders/op-101` with `request.auth == null`.
2. **Unverified Email Create**: Create with `email_verified: false`.
3. **Identity Spoofing**: Create with `ownerId: "other-user-uid"` while signed in as `"user-1"`.
4. **Shadow Field Injection**: Create with valid fields plus `isAdmin: true`.
5. **Oversized ID Poisoning**: Create/get at `/productionOrders/` + 200-char ID or invalid characters (`op$101`).
6. **Invalid Order Code Pattern**: Create with `code: "INVALID-CODE"`.
7. **Client Timestamp Forgery**: Create with `createdAt: "2026-01-01T00:00:00Z"` instead of `request.time`.
8. **Zero / Negative Quantity**: Create with `quantity: 0` or `quantity: -50`.
9. **Invalid Stage Enum**: Update `stage` to `"archived"`.
10. **Cross-Tenant Read/List**: User B attempts `get` on User A's order or `list` without `where('ownerId', '==', userB)`.
11. **Immutable Field Mutation**: Update attempting to change `ownerId` or `createdAt`.
12. **Shadow Update Key**: Update attempting to change `priority` plus an unexpected key `notesInternal: "hack"`.
