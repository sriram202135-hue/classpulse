# Security Specification — ClassPulse

## 1. Data Invariants
1. **Verified Identity Gate**: Every authenticated read/write requires `request.auth != null` and `request.auth.token.email_verified == true`.
2. **Multi-Admin Integrity (4 Class Reps + Class Mentors)**: Only the bootstrapped primary owner (`s.sriram202135@gmail.com`) or users holding a verified `/admins/{uid}` document can create/update/delete class posts, timetable slots, class settings, admin directory entries, or other students' roster entries.
3. **No Self-Assigned Admin Privilege**: A student cannot create `/admins/{uid}` unless they possess a matching `/adminDirectory/{inviteId}` record whose `email` strictly matches their verified `request.auth.token.email` and whose `role` matches the invite's `role`.
4. **Student Receipt Ownership & Terminal State Locking**: Students can only create or update receipts at `/posts/{postId}/receipts/{request.auth.uid}` where `studentUid == request.auth.uid` and the parent `/posts/{postId}` exists. Once `status == 'submitted'`, a student cannot regress `status` back to `'seen'`.
5. **PII Isolation**: Email addresses exist only in `/adminDirectory` and `/admins`, never in `/roster`, `/posts`, `/posts/{postId}/receipts`, or `/timetable`. Non-admins cannot `list` `/admins` or scrape other users' emails in `/adminDirectory`.
6. **Temporal Integrity & Strict Schema Keys**: All `createdAt` / `updatedAt` / `seenAt` / `submittedAt` timestamps must match `request.time`, and every write validates exact allowed/required keys via `hasAll`/`hasOnly` and `affectedKeys().hasOnly()`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Post Creation**: Unauthenticated client attempts `create` on `/posts/post_1`.
2. **Unverified Email Admin Spoof**: Client with `email: 's.sriram202135@gmail.com'` and `email_verified: false` attempts `create` on `/posts/post_2`.
3. **Self-Assigned Admin Escalation**: Student attempts `create` on `/admins/{uid}` with `role: 'class_rep'` and forged `inviteId: 'fake_id'`.
4. **Role Tampering on Invite Claim**: Invited `mentor` attempts `create` on `/admins/{uid}` with `role: 'class_rep'` differing from `/adminDirectory/{inviteId}.role`.
5. **Shadow Field Injection**: Admin or Student attempts `create` on `/posts/post_3` including an unlisted key `isVerified: true`.
6. **Student Publishing Post**: Non-admin student attempts `create` on `/posts/post_4`.
7. **Receipt Identity Spoofing**: Student A attempts `create` on `/posts/post_1/receipts/{studentB_uid}` with `studentUid: studentB_uid`.
8. **Orphaned Receipt Write**: Student attempts `create` on `/posts/nonexistent_post/receipts/{uid}`.
9. **Terminal State Regression**: Student attempts `update` on an already `'submitted'` receipt to revert `status` back to `'seen'`.
10. **Client Timestamp Forgery**: Student attempts `create` on `/posts/post_1/receipts/{uid}` with backdated `seenAt` instead of `request.time`.
11. **ID Poisoning / Resource Exhaustion**: Client attempts `create` on `/posts/{200-char-invalid-id}` or submits a 5000-char `title`.
12. **Blanket Roster / Admin Email Scraping**: Student attempts `list` on `/admins` or `list` on `/roster` without `uid == request.auth.uid`.
