import {
  AdminDirectoryEntry,
  ClassPost,
  DayOfWeek,
  MAX_CLASS_REPS,
  PostEngagementSummary,
  PostReceipt,
  StudentReceiptRow,
  StudentRosterEntry,
  TimetableSlot,
  VerificationReviewStatus,
} from '../types/classHub';

const DAY_ORDER: Record<DayOfWeek, number> = {
  Mon: 0,
  Tue: 1,
  Wed: 2,
  Thu: 3,
  Fri: 4,
  Sat: 5,
};

export function getDayOrderIndex(day: DayOfWeek): number {
  return DAY_ORDER[day];
}

export function sortTimetableSlots(slots: TimetableSlot[]): TimetableSlot[] {
  return [...slots].sort((a, b) => {
    const dayDiff = DAY_ORDER[a.dayOfWeek] - DAY_ORDER[b.dayOfWeek];
    if (dayDiff !== 0) return dayDiff;
    return a.startTime.localeCompare(b.startTime);
  });
}

function resolveVerificationStatus(receipt?: PostReceipt): VerificationReviewStatus {
  if (!receipt) return 'none';
  if (
    receipt.verificationStatus === 'pending' ||
    receipt.verificationStatus === 'approved' ||
    receipt.verificationStatus === 'rejected'
  ) {
    return receipt.verificationStatus;
  }
  return receipt.verificationFileUrl || receipt.submittedByFriend ? 'pending' : 'none';
}

export function computePostEngagement(
  postId: string,
  roster: StudentRosterEntry[],
  receipts: PostReceipt[],
): PostEngagementSummary {
  const postReceipts = receipts.filter((r) => r.postId === postId);
  const receiptByUid = new Map<string, PostReceipt>();
  const receiptByRoll = new Map<string, PostReceipt>();

  for (const receipt of postReceipts) {
    if (receipt.studentUid) {
      receiptByUid.set(receipt.studentUid, receipt);
    }
    if (receipt.rollNumber) {
      receiptByRoll.set(receipt.rollNumber.trim().toLowerCase(), receipt);
    }
  }

  const matchedReceiptKeys = new Set<string>();
  const rows: StudentReceiptRow[] = [];

  for (const student of roster) {
    const uidReceipt = student.uid ? receiptByUid.get(student.uid) : undefined;
    const rollKey = student.rollNumber.trim().toLowerCase();
    const rosterIdReceipt = receiptByUid.get(student.id);
    const rollReceipt = !uidReceipt && !rosterIdReceipt && rollKey ? receiptByRoll.get(rollKey) : undefined;
    const receipt = uidReceipt ?? rosterIdReceipt ?? rollReceipt;

    if (receipt) {
      matchedReceiptKeys.add(receipt.id);
    }

    const state =
      receipt?.status === 'submitted'
        ? 'submitted'
        : receipt?.status === 'seen'
          ? 'seen_only'
          : 'not_seen';

    rows.push({
      rosterId: student.id,
      studentUid: student.uid || receipt?.studentUid || '',
      studentName: student.name,
      rollNumber: student.rollNumber,
      state,
      seenAt: receipt?.seenAt,
      submittedAt: receipt?.submittedAt,
      submissionNote: receipt?.submissionNote ?? '',
      verificationFileName: receipt?.verificationFileName ?? '',
      verificationFileUrl: receipt?.verificationFileUrl ?? '',
      verificationStatus: resolveVerificationStatus(receipt),
      verificationReviewNote: receipt?.verificationReviewNote ?? '',
      submittedByFriend: Boolean(receipt?.submittedByFriend),
      friendSubmissionNote: receipt?.friendSubmissionNote ?? '',
      syncedFromDrive: Boolean(receipt?.syncedFromDrive),
    });
  }

  // Include any student receipt whose account has not yet been matched to a roster entry
  for (const receipt of postReceipts) {
    if (matchedReceiptKeys.has(receipt.id)) continue;
    rows.push({
      rosterId: receipt.studentUid || receipt.id,
      studentUid: receipt.studentUid,
      studentName: receipt.studentName,
      rollNumber: receipt.rollNumber,
      state: receipt.status === 'submitted' ? 'submitted' : 'seen_only',
      seenAt: receipt.seenAt,
      submittedAt: receipt.submittedAt,
      submissionNote: receipt.submissionNote ?? '',
      verificationFileName: receipt.verificationFileName ?? '',
      verificationFileUrl: receipt.verificationFileUrl ?? '',
      verificationStatus: resolveVerificationStatus(receipt),
      verificationReviewNote: receipt.verificationReviewNote ?? '',
      submittedByFriend: Boolean(receipt.submittedByFriend),
      friendSubmissionNote: receipt.friendSubmissionNote ?? '',
      syncedFromDrive: Boolean(receipt.syncedFromDrive),
    });
  }

  // Sort so "seen_only" (left seen without submitting) appears cleanly at top when reviewing,
  // with deterministic roll-number order inside each state group.
  const stateRank: Record<StudentReceiptRow['state'], number> = {
    seen_only: 0,
    not_seen: 1,
    submitted: 2,
  };

  rows.sort((a, b) => {
    const rankDiff = stateRank[a.state] - stateRank[b.state];
    if (rankDiff !== 0) return rankDiff;
    return a.rollNumber.localeCompare(b.rollNumber);
  });

  const totalStudents = rows.length;
  const submittedCount = rows.filter((r) => r.state === 'submitted').length;
  const seenOnlyCount = rows.filter((r) => r.state === 'seen_only').length;
  const seenTotalCount = submittedCount + seenOnlyCount;
  const notSeenCount = rows.filter((r) => r.state === 'not_seen').length;

  const submissionRate = totalStudents > 0 ? Math.round((submittedCount / totalStudents) * 100) : 0;
  const seenRate = totalStudents > 0 ? Math.round((seenTotalCount / totalStudents) * 100) : 0;

  return {
    postId,
    totalStudents,
    submittedCount,
    seenOnlyCount,
    seenTotalCount,
    notSeenCount,
    submissionRate,
    seenRate,
    rows,
  };
}

export function formatReminderMessage(
  post: Pick<ClassPost, 'title' | 'dueOrEventAt' | 'requiresSubmission'> & { category?: ClassPost['category'] },
  rows: StudentReceiptRow[],
  includeNotSeen = true,
): string {
  const seenOnly = rows.filter((r) => r.state === 'seen_only');
  const notSeen = includeNotSeen ? rows.filter((r) => r.state === 'not_seen') : [];

  const actionPhrase =
    post.category === 'form'
      ? 'completed the form'
      : post.category === 'event'
        ? 'registered'
        : post.requiresSubmission
          ? 'submitted'
          : 'acknowledged';
  const lines: string[] = [
    `Reminder: ${post.title}`,
    post.dueOrEventAt ? `Schedule / Due: ${post.dueOrEventAt}` : '',
    '',
  ].filter((line, index, arr) => !(line === '' && arr[index - 1] === ''));

  if (seenOnly.length > 0) {
    lines.push(`Seen but not yet ${actionPhrase} (${seenOnly.length}):`);
    for (const row of seenOnly) {
      lines.push(`- ${row.studentName} (${row.rollNumber})`);
    }
  }

  if (notSeen.length > 0) {
    if (seenOnly.length > 0) lines.push('');
    lines.push(`Not opened yet (${notSeen.length}):`);
    for (const row of notSeen) {
      lines.push(`- ${row.studentName} (${row.rollNumber})`);
    }
  }

  if (seenOnly.length === 0 && notSeen.length === 0) {
    lines.push('Everyone in the class roster has completed this item.');
  }

  return lines.join('\n').trim();
}

export function getAdminTeamCapacity(directory: AdminDirectoryEntry[]): {
  classRepsUsed: number;
  classRepsLimit: number;
  classRepsRemaining: number;
  mentorsCount: number;
} {
  const classRepsUsed = directory.filter((d) => d.role === 'class_rep').length;
  const mentorsCount = directory.filter((d) => d.role === 'mentor').length;
  return {
    classRepsUsed,
    classRepsLimit: MAX_CLASS_REPS,
    classRepsRemaining: Math.max(0, MAX_CLASS_REPS - classRepsUsed),
    mentorsCount,
  };
}
