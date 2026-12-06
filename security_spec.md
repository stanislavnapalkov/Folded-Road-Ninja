# Folded Road Ninja — Firestore Security Specification

## 1. Data Invariants
1. **Zero PII in Leaderboard**: `/scoreboard/{entryId}` stores only game run telemetry and a non-sensitive display `playerName` (max 24 chars) plus `authorId` (`request.auth.uid` or `'guest'`). No emails, phone numbers, or addresses are persisted.
2. **Authorship & Verification**:
   - Signed-in writes require a verified Google account (`request.auth != null && request.auth.token.email_verified == true`) with `authorId == request.auth.uid`.
   - Signed-out Callsign `SAVE` creates are strictly scoped to `request.auth == null`, `authorId == 'guest'`, `entryId` matching `^v2_guest_[0-9]+_[a-zA-Z0-9]+$`, and full schema validation.
   - Updates remain restricted to verified owners (`existing().authorId == request.auth.uid`).
   - Deletes are restricted to verified owners or the verified app admin (`st.napalkoff@gmail.com` with `email_verified == true`).
3. **Immutable Outcomes**: Once a run is created (`victory`, `score`, `ghostPoints`, `shadowPoints`, `bladePoints`, `rank`, `stageId`, `stageName`, `maxCombo`, `elapsedSeconds`, `unbrokenShrine`, `createdAt`), those fields are permanently locked. Updates are strictly scoped to renaming `playerName` and advancing `updatedAt == request.time`.
4. **Canonical Stage & Rank Bounds**: `stageId` must be integer `1..4` with matching canonical `stageName`; `rank` must be in `['Unseen Fold', 'Ghost', 'Shadow', 'Blade']`; all integer point fields are bounded `0..10000000`.
5. **Query Enforcer**: `allow list` validates `existing().score >= 0` directly against `resource.data`, paired with client query `where('score', '>=', 0)` so query constraints satisfy rules without client delegation.
6. **ID Poisoning & Payload Bloat Guard**: Single-doc path variable `entryId` must match `^[a-zA-Z0-9_-]{1,128}$`, and every string checks `.size()`.
7. **Victory-Only Global Top**: Global `/scoreboard/{entryId}` creates require `victory == true`. Fallen (`victory: false`) runs remain device-local only and are excluded/purged from Global Top.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated `create` claiming a user's UID (`authorId: "user_123"`) -> `PERMISSION_DENIED`.
2. Unauthenticated `create` with non-guest ID (`entryId: "run_1"`) -> `PERMISSION_DENIED`.
3. Unverified-email user `create` (`email_verified: false`) -> `PERMISSION_DENIED`.
4. Spoofed `authorId` (`authorId: "other_user"`) by verified user on `create` -> `PERMISSION_DENIED`.
5. Shadow/ghost field injection (`{ ..., isVerifiedAdmin: true }`) -> `PERMISSION_DENIED` (`keys().hasOnly`).
6. Oversized `playerName` (> 24 chars) or empty `playerName` -> `PERMISSION_DENIED`.
7. Poisoned document ID (`entryId` with spaces/1.5KB junk) -> `PERMISSION_DENIED` (`isValidId`).
8. Negative or inflated score (`score: -10` or `score: 999999999`) -> `PERMISSION_DENIED`.
9. Invalid stage mismatch (`stageId: 1, stageName: "Shrine of Seams"`) -> `PERMISSION_DENIED`.
10. Client-forged `createdAt` timestamp instead of `request.time` -> `PERMISSION_DENIED`.
11. Unauthenticated `update` or `delete` on a `'guest'` document, or creating a Fallen (`victory: false`) run in global `/scoreboard` -> `PERMISSION_DENIED`.
12. Cross-user callsign hijack (`update`) or spoofed non-verified admin email on `delete` -> `PERMISSION_DENIED`.
