# Security Specification: Longclaw Firestore Rules

## 1. Data Invariants
- **Identity Isolation**: Regular users can only read/write their own `/users/{userId}` document and `/users/{userId}/chats/{chatId}` subcollection where `userId == request.auth.uid`.
- **Verified Administrator Gate**: Admin operations (listing users, inspecting older chats, awarding/revoking the 10 allowlisted medals, terminating/reinstating accounts, updating `/platform/config`) require `isAdmin()`, verified via `request.auth.token.email == 'hasanbasritatar10@gmail.com' && request.auth.token.email_verified == true` or an explicit document in `/admins/{uid}` created by the primary admin.
- **No Self-Privilege Escalation**: Regular users cannot set or modify `medals`, `terminated`, `terminatedReason`, `terminatedAt`, or `adminNote` on create or update, and cannot write to `/admins` or `/platform/config`.
- **Bounded Allowlisted Medals**: `medals` must be a list of `<= 10` strings strictly belonging to the 10 valid medal identifiers via `.hasOnly([...])`.
- **Path Hardening**: All document IDs and path variables must adhere to `^[a-zA-Z0-9_\\-]+$` and size `<= 128`.
- **Immortal Fields & Server Timestamps**: `id`, `userId`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
- **Non-PII Platform Config**: Only single-doc `get` on `/platform/config` is public; `list` is denied and writes require `isAdmin()`.

## 2. Dirty Dozen Security Attack Payloads
1. **Self-Award Medal Attack**: Regular user updates `/users/{ownUid}` with `medals: ['claw_elite']`. -> `PERMISSION_DENIED`.
2. **Self-Unterminate Attack**: Terminated user updates `/users/{ownUid}` with `terminated: false`. -> `PERMISSION_DENIED`.
3. **Unverified Admin Email Spoof**: User with matching admin email but `email_verified == false` tries to list `/users`. -> `PERMISSION_DENIED`.
4. **Ghost Field Injection**: User injects `isAdmin: true` or `role: 'admin'` on `/users/{ownUid}` create/update. -> `PERMISSION_DENIED`.
5. **Invalid Medal ID Poisoning**: Admin or user tries to write `medals: ['fake_medal']` or 11 medals. -> `PERMISSION_DENIED`.
6. **Unauthorized Cross-User Chat Read**: Non-admin user attempts `get` or `list` on `/users/{otherUid}/chats`. -> `PERMISSION_DENIED`.
7. **Unauthorized Platform Config Write**: Non-admin user attempts to toggle `maintenanceMode` on `/platform/config`. -> `PERMISSION_DENIED`.
8. **Self-Admin Promotion**: Non-admin attempts to create `/admins/{ownUid}`. -> `PERMISSION_DENIED`.
9. **ID Poisoning Attack**: Attacker supplies a 5KB junk string with special characters as `chatId` or `userId`. -> `PERMISSION_DENIED`.
10. **Immutable Field Tampering**: User or admin attempts to overwrite `createdAt` or `id` on an existing user/chat document. -> `PERMISSION_DENIED`.
11. **Platform Config Out-of-Bounds Payload**: Admin tries to set `imageCooldownSeconds: 999999` or `maxMessageChars: 10`. -> `PERMISSION_DENIED`.
12. **Blanket Config Enumeration**: Any user attempts `list` on `/platform`. -> `PERMISSION_DENIED`.

## 3. Red Team Audit Checklist
- Shadow Update Test: Blocked by `isValid*()` + `affectedKeys().hasOnly(...)` on every update branch.
- Email Spoofing Test: Blocked by mandatory `request.auth.token.email_verified == true`.
- PII Blanket Test: `/users/{userId}` `get`/`list` restricted strictly to `isOwner(userId)` / `isAdmin()`.
- Value Poisoning Test: Every field validated for type, bounds, and enum/allowlist inside `isValid*()` helpers.
