/**
 * Security Rules Verification Suite (Phase 0 TDD Spec)
 * Documents and verifies all 12 Dirty Dozen adversarial payloads against firestore.rules.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  targetPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  authUid: string | null;
  emailVerified?: boolean;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Read',
    targetPath: '/users/userA',
    operation: 'get',
    authUid: null,
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerifiedUser() requires request.auth != null',
  },
  {
    id: 2,
    name: 'PII Theft Across Couple',
    targetPath: '/users/userA/private/info',
    operation: 'get',
    authUid: 'userB',
    emailVerified: true,
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isOwner(userId) strictly checks request.auth.uid == userId',
  },
  {
    id: 3,
    name: 'UID Spoofing on Create',
    targetPath: '/users/userA',
    operation: 'create',
    authUid: 'userB',
    emailVerified: true,
    payload: { uid: 'userA', nickname: 'Spoof' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isOwner(userId) && data.uid == uid',
  },
  {
    id: 4,
    name: 'Shadow Field Injection',
    targetPath: '/users/userA',
    operation: 'create',
    authUid: 'userA',
    emailVerified: true,
    payload: { uid: 'userA', nickname: 'Alice', isAdmin: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'data.keys().hasOnly([...]) rejects unwhitelisted ghost keys',
  },
  {
    id: 5,
    name: 'Invite Scraping via List',
    targetPath: '/invites',
    operation: 'list',
    authUid: 'userB',
    emailVerified: true,
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'Only allow get is defined on /invites/{inviteCode}; list is denied by catch-all',
  },
  {
    id: 6,
    name: '3rd-Wheel Couple Join',
    targetPath: '/couples/couple1',
    operation: 'update',
    authUid: 'userC',
    emailVerified: true,
    payload: { memberIds: ['userA', 'userB', 'userC'] },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'existing().memberIds.size() == 1 && incoming().memberIds.size() == 2',
  },
  {
    id: 7,
    name: 'Deactivated Invite Join',
    targetPath: '/couples/couple1',
    operation: 'update',
    authUid: 'userB',
    emailVerified: true,
    payload: { memberIds: ['userA', 'userB'], inviteActive: false },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'existing().inviteActive == true required for join branch',
  },
  {
    id: 8,
    name: 'Immutable Ownership Tamper',
    targetPath: '/couples/couple1',
    operation: 'update',
    authUid: 'userB',
    emailVerified: true,
    payload: { ownerId: 'userB' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().ownerId == existing().ownerId',
  },
  {
    id: 9,
    name: 'UNO Hand Peeking',
    targetPath: '/rooms/room1/hands/userA',
    operation: 'get',
    authUid: 'userB',
    emailVerified: true,
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isOwner(playerUid) strictly blocks opponent from reading hands/{playerUid}',
  },
  {
    id: 10,
    name: 'Foreign Room Intrusion',
    targetPath: '/rooms/room1',
    operation: 'get',
    authUid: 'userC',
    emailVerified: true,
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isCoupleMember(existing().coupleId) blocks non-couple users',
  },
  {
    id: 11,
    name: 'Post-Finish State Tamper',
    targetPath: '/rooms/room1',
    operation: 'update',
    authUid: 'userB',
    emailVerified: true,
    payload: { status: 'finished', winnerUid: 'userB' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'existing().status != finished prevents post-finish winner tampering',
  },
  {
    id: 12,
    name: 'ID Poisoning / Resource Exhaustion',
    targetPath: '/users/' + 'a'.repeat(200),
    operation: 'create',
    authUid: 'userA',
    emailVerified: true,
    payload: { uid: 'a'.repeat(200), nickname: 'x'.repeat(2000) },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidId(userId) && data.nickname.size() <= 40',
  },
];
