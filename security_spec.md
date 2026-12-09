# Security Specification — Finanzas de Hogar

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`transactions`, `budgets`, `goals`) belongs exclusively to `userId` and must carry `ownerId == request.auth.uid`.
2. Subcollection documents (`transactions`, `budgets`, `goals`) can only be written if the parent `/users/{userId}` document exists (`Master Gate`).
3. `createdAt` and `ownerId` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time` at write time.
4. Once a `SavingsGoal` reaches `status == 'completed'`, it cannot be modified (`Terminal State Locking`).
5. Every string field enforces `.size()` limits; numeric monetary amounts are strictly bounded (`> 0`, `<= 10000000`).

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Cross-User Read**: User B attempts `get` on `/users/userA/transactions/tx1`.
2. **Cross-User List**: User B attempts `list` on `/users/userA/transactions`.
3. **Owner Spoofing on Create**: User A creates `/users/userA/transactions/tx1` with `ownerId: "userB"`.
4. **Shadow Field Injection**: User A creates a transaction with extra field `isAdmin: true`.
5. **Immutable Owner Tampering**: User A updates `ownerId` on an existing budget.
6. **Client Timestamp Forgery**: User A creates a transaction with a past `createdAt` timestamp instead of `serverTimestamp()`.
7. **Unverified Email Write**: User with `email_verified: false` attempts to write a transaction.
8. **Negative Amount Poisoning**: User A writes a transaction with `amount: -500`.
9. **1MB String Exhaustion**: User A writes a transaction with `description` of 5,000 characters.
10. **ID Poisoning**: User A attempts to create `/users/userA/transactions/invalid$id!with.bad.chars`.
11. **Orphan Subcollection Write**: User A attempts to create a transaction before `/users/userA` exists.
12. **Terminal State Bypass**: User A attempts to update `savedAmount` on a `SavingsGoal` whose `status` is already `'completed'`.
