# Security Specification — PIKIRGOAL / QUICKPASS Platform

## 1. Data Invariants
1. **Identity & Privilege Isolation**: No user may set `role: "teacher"` on their own `/users/{uid}` profile unless they are the verified admin (`bangalpin316@gmail.com` with `email_verified == true`) or already exist in `/teachers/{uid}` (managed solely by admin).
2. **PII Separation**: Email addresses are strictly isolated inside `/users/{uid}/private/info` and readable only by the owning `uid` or `isAdmin()`.
3. **Material Ownership & Master Gate**: Questions inside `/materials/{materialId}/questions/{questionId}` verify parent `/materials/{materialId}` ownership on writes and publication/access rules on reads.
4. **Attempt Ownership & Server Timestamps**: Game attempts (`/attempts/{attemptId}`), leaderboard entries (`/leaderboard_entries/{entryId}`), and multiplayer records (`/multiplayer_matches/{matchId}`) enforce `request.auth.uid` ownership/participation and `request.time` server timestamp validation.
5. **Immutable Audit & Terminal State**: Created timestamps (`createdAt`, `playedAt`) and `ownerId`/`userId`/`senderId` fields cannot be altered after creation.
6. **Chat Moderation & Privacy**: Private messages are readable only by `senderId`, `recipientId`, or `isTeacher()`. Muted users cannot post to `/chat_messages`.

## 2. Dirty Dozen Payloads (Must All Yield PERMISSION_DENIED)
1. **Self-Assigned Teacher Role**: Student creates `/users/stu1` with `{ role: "teacher" }`.
2. **Shadow Field Injection**: User creates `/users/stu1` with extra undocumented field `{ isAdmin: true }`.
3. **Cross-User PII Read**: `stu2` reads `/users/stu1/private/info`.
4. **Unverified Email Write**: Auth token with `email_verified: false` tries to create `/materials/mat1`.
5. **ID Poisoning**: Client writes `/materials/../../etc` or 200-char non-alphanumeric ID.
6. **Orphaned Question**: User writes `/materials/nonexistent/questions/q1`.
7. **Unauthorized Material Edit**: `teacher2` updates `/materials/mat1` owned by `teacher1`.
8. **Spoofed Attempt Owner**: `stu2` creates `/attempts/att1` with `{ userId: "stu1" }`.
9. **Client Timestamp Forgery**: `stu1` creates `/attempts/att1` with backdated `playedAt` not equal to `request.time`.
10. **Immutable Field Tampering**: `stu1` updates `/attempts/att1` changing `score` or `userId`.
11. **Private Message Eavesdropping**: `stu3` reads private message between `stu1` and `stu2`.
12. **Muted User Spam**: User listed in `/muted_users/{uid}` attempts to create `/chat_messages/msg1`.
