import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePostEngagement,
  formatReminderMessage,
  getAdminTeamCapacity,
  sortTimetableSlots,
} from './classAnalytics';
import {
  AdminDirectoryEntry,
  PostReceipt,
  StudentRosterEntry,
  TimetableSlot,
} from '../types/classHub';

const sampleRoster: StudentRosterEntry[] = [
  { id: 'r1', classId: 'cs-2026-b', uid: 'u1', name: 'Aarav Mehta', rollNumber: 'CS26B01', joined: true },
  { id: 'r2', classId: 'cs-2026-b', uid: 'u2', name: 'Diya Nair', rollNumber: 'CS26B02', joined: true },
  { id: 'r3', classId: 'cs-2026-b', uid: '', name: 'Kabir Verma', rollNumber: 'CS26B03', joined: false },
  { id: 'r4', classId: 'cs-2026-b', uid: 'u4', name: 'Riya Kapoor', rollNumber: 'CS26B04', joined: true },
];

const sampleReceipts: PostReceipt[] = [
  {
    id: 'u1',
    postId: 'p1',
    classId: 'cs-2026-b',
    studentUid: 'u1',
    studentName: 'Aarav Mehta',
    rollNumber: 'CS26B01',
    status: 'submitted',
    submissionNote: 'Uploaded PDF',
    verificationFileName: 'lab_proof.png',
    verificationFileUrl: 'data:image/png;base64,AAA',
    seenAt: '2026-11-24T08:00:00Z',
    submittedAt: '2026-11-24T08:15:00Z',
  },
  {
    id: 'u2',
    postId: 'p1',
    classId: 'cs-2026-b',
    studentUid: 'u2',
    studentName: 'Diya Nair',
    rollNumber: 'CS26B02',
    status: 'seen',
    submissionNote: '',
    verificationFileName: '',
    verificationFileUrl: '',
    seenAt: '2026-11-24T08:05:00Z',
  },
];

test('computePostEngagement accurately separates submitted, seen-only, and unseen counts', () => {
  const summary = computePostEngagement('p1', sampleRoster, sampleReceipts);

  assert.equal(summary.totalStudents, 4);
  assert.equal(summary.submittedCount, 1);
  assert.equal(summary.seenOnlyCount, 1);
  assert.equal(summary.seenTotalCount, 2);
  assert.equal(summary.notSeenCount, 2);
  assert.equal(summary.submissionRate, 25);
  assert.equal(summary.seenRate, 50);

  // Seen-only student should appear first for Class Rep follow-up
  assert.equal(summary.rows[0].studentName, 'Diya Nair');
  assert.equal(summary.rows[0].state, 'seen_only');
});

test('computePostEngagement includes receipts from students not yet in roster without double counting', () => {
  const extraReceipts: PostReceipt[] = [
    ...sampleReceipts,
    {
      id: 'u99',
      postId: 'p1',
      classId: 'cs-2026-b',
      studentUid: 'u99',
      studentName: 'Neha Singh',
      rollNumber: 'CS26B09',
      status: 'submitted',
      submissionNote: '',
      verificationFileName: '',
      verificationFileUrl: '',
    },
  ];
  const summary = computePostEngagement('p1', sampleRoster, extraReceipts);
  assert.equal(summary.totalStudents, 5);
  assert.equal(summary.submittedCount, 2);
  assert.equal(summary.seenOnlyCount, 1);
  assert.equal(summary.notSeenCount, 2);
});

test('formatReminderMessage lists seen-only students separately from unseen students', () => {
  const summary = computePostEngagement('p1', sampleRoster, sampleReceipts);
  const msg = formatReminderMessage(
    { title: 'OS Lab Record #4', dueOrEventAt: 'Thu, Nov 26 · 17:00', requiresSubmission: true },
    summary.rows,
  );
  assert.match(msg, /Seen but not yet submited|Seen but not yet submitted/i);
  assert.match(msg, /Diya Nair \(CS26B02\)/);
  assert.match(msg, /Not opened yet \(2\):/);
  assert.match(msg, /Kabir Verma \(CS26B03\)/);
});

test('sortTimetableSlots orders by Mon-Sat then startTime', () => {
  const unsorted: TimetableSlot[] = [
    {
      id: '2',
      classId: 'cs-2026-b',
      dayOfWeek: 'Wed',
      startTime: '11:00',
      endTime: '12:00',
      subject: 'DBMS',
      room: 'C-204',
      instructor: 'Prof. Iyer',
      status: 'scheduled',
      note: '',
      updatedBy: 'admin1',
    },
    {
      id: '1',
      classId: 'cs-2026-b',
      dayOfWeek: 'Mon',
      startTime: '10:00',
      endTime: '11:00',
      subject: 'Operating Systems',
      room: 'A-101',
      instructor: 'Prof. Rao',
      status: 'scheduled',
      note: '',
      updatedBy: 'admin1',
    },
    {
      id: '3',
      classId: 'cs-2026-b',
      dayOfWeek: 'Mon',
      startTime: '09:00',
      endTime: '10:00',
      subject: 'Algorithms',
      room: 'A-101',
      instructor: 'Prof. Sen',
      status: 'scheduled',
      note: '',
      updatedBy: 'admin1',
    },
  ];
  const sorted = sortTimetableSlots(unsorted);
  assert.deepEqual(
    sorted.map((s) => s.id),
    ['3', '1', '2'],
  );
});

test('getAdminTeamCapacity tracks the 4 Class Rep slots plus Class Mentors', () => {
  const directory: AdminDirectoryEntry[] = [
    { id: '1', classId: 'cs-2026-b', email: 'rep1@college.edu', name: 'Rep 1', role: 'class_rep', addedBy: 'u1' },
    { id: '2', classId: 'cs-2026-b', email: 'rep2@college.edu', name: 'Rep 2', role: 'class_rep', addedBy: 'u1' },
    { id: '3', classId: 'cs-2026-b', email: 'mentor1@college.edu', name: 'Mentor 1', role: 'mentor', addedBy: 'u1' },
  ];
  const capacity = getAdminTeamCapacity(directory);
  assert.equal(capacity.classRepsUsed, 2);
  assert.equal(capacity.classRepsLimit, 4);
  assert.equal(capacity.classRepsRemaining, 2);
  assert.equal(capacity.mentorsCount, 1);
});
