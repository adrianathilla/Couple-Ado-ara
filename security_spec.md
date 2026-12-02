# DUO Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Two-Member Couple Cap**: A `/couples/{coupleId}` document can NEVER have more than 2 UIDs in `memberIds`, and non-members cannot read it.
2. **PII Isolation**: User `email` is stored solely inside `/users/{userId}/private/info` and is never exposed in `/users/{userId}`, `/couples`, or `/rooms`.
3. **Zero Public Scraping**: No collection permits unauthenticated reads or unrestricted `allow list` queries. `/invites/{inviteCode}` permits `get` only by exact code and forbids `list`.
4. **Private UNO Hand Isolation**: `/rooms/{roomId}/hands/{playerUid}` is strictly readable only when `request.auth.uid == playerUid`, ensuring opponents only see `handCounts` on `/rooms/{roomId}`.
5. **Terminal Room Locking**: Once a `/rooms/{roomId}` document reaches `status == 'finished'`, game mutations are rejected (rematch creates or resets only via authorized room rules or new room).
6. **Temporal Integrity**: `createdAt` is immutable and must match `request.time` on creation; `updatedAt` must match `request.time` on updates.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: Read `/users/userA` with `auth == null`.
2. **PII Theft**: Read `/users/userA/private/info` as `userB` (even if coupled).
3. **UID Spoofing on Create**: Create `/users/userA` while authenticated as `userB`.
4. **Shadow Field Injection**: Create `/users/userA` with extra ghost key `isAdmin: true`.
5. **Invite Scraping**: List `/invites` to discover active invite codes.
6. **3rd-Wheel Couple Join**: Attempt to update `/couples/c1` to add `userC` when `memberIds` already has 2 members (`[userA, userB]`).
7. **Deactivated Invite Join**: Attempt to join `/couples/c1` using an invite whose `/invites/{code}.active == false`.
8. **Immutable Ownership Tamper**: Update `/couples/c1` attempting to change `ownerId` or `createdAt`.
9. **UNO Hand Peeking**: Read `/rooms/r1/hands/userA` while authenticated as `userB`.
10. **Foreign Room Intrusion**: Read or update `/rooms/r1` (owned by `couple1`) while authenticated as `userC` (not a member of `couple1`).
11. **Post-Finish State Tamper**: Update `winnerUid` or `gameState` on `/rooms/r1` after `status == 'finished'`.
12. **Resource Exhaustion / ID Poisoning**: Create `/users/userA` with a 2,000-character `nickname` or document ID > 128 characters.
