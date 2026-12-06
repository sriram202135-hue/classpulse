export const DEFAULT_CLASS_ID = 'cs-2026-b';
export const MAX_CLASS_REPS = 4;

export type AdminRole = 'class_rep' | 'mentor';
export type PostAuthorRole = 'Class Rep' | 'Class Mentor';
export type PostCategory = 'task' | 'event' | 'notice' | 'form';
export type PostPriority = 'urgent' | 'important' | 'normal';
export type ReceiptStatus = 'seen' | 'submitted';
export type VerificationReviewStatus = 'none' | 'pending' | 'approved' | 'rejected';
export type SyncSourceType = 'none' | 'drive_folder' | 'google_sheet';
export type DayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';
export type SlotStatus = 'scheduled' | 'rescheduled' | 'cancelled';

export interface ClassProfile {
  classId: string;
  className: string;
  semester: string;
  sectionCode: string;
  timetableImageUrl: string;
  allowedEmailDomain?: string;
  updatedBy: string;
  updatedAt?: string;
}

export interface AdminDirectoryEntry {
  id: string;
  classId: string;
  email: string;
  name: string;
  role: AdminRole;
  addedBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminMember {
  uid: string;
  email: string;
  name: string;
  role: AdminRole;
  inviteId: string;
}

export interface StudentRosterEntry {
  id: string;
  classId: string;
  uid: string;
  name: string;
  rollNumber: string;
  joined: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ClassPost {
  id: string;
  classId: string;
  category: PostCategory;
  title: string;
  description: string;
  priority: PostPriority;
  dueOrEventAt: string;
  venue: string;
  subject: string;
  imageUrl: string;
  formUrl: string;
  requiresSubmission: boolean;
  requireVerification: boolean;
  uploadedByMentorOrRep?: boolean;
  uploadedByLabel?: string;
  syncSourceType?: SyncSourceType;
  syncSourceUrl?: string;
  collegeAccessOnly?: boolean;
  pinned: boolean;
  authorUid: string;
  authorName: string;
  authorRole: PostAuthorRole;
  createdAt?: string;
  updatedAt?: string;
}

export interface PostReceipt {
  id: string;
  postId: string;
  classId: string;
  studentUid: string;
  studentName: string;
  rollNumber: string;
  status: ReceiptStatus;
  submissionNote: string;
  verificationFileName: string;
  verificationFileUrl: string;
  verificationStatus?: VerificationReviewStatus;
  verificationReviewNote?: string;
  submittedByFriend?: boolean;
  friendSubmissionNote?: string;
  syncedFromDrive?: boolean;
  seenAt?: string;
  submittedAt?: string;
  updatedAt?: string;
}

export interface TimetableSlot {
  id: string;
  classId: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  subject: string;
  room: string;
  instructor: string;
  status: SlotStatus;
  note: string;
  updatedBy: string;
}

export interface FacultyMember {
  id: string;
  classId: string;
  name: string;
  subject: string;
  designation: string;
  cabin: string;
  officeHours: string;
  updatedBy: string;
}

export type EngagementState = 'submitted' | 'seen_only' | 'not_seen';

export interface StudentReceiptRow {
  rosterId: string;
  studentUid: string;
  studentName: string;
  rollNumber: string;
  state: EngagementState;
  seenAt?: string;
  submittedAt?: string;
  submissionNote: string;
  verificationFileName: string;
  verificationFileUrl: string;
  verificationStatus: VerificationReviewStatus;
  verificationReviewNote: string;
  submittedByFriend: boolean;
  friendSubmissionNote: string;
  syncedFromDrive: boolean;
}

export interface PostEngagementSummary {
  postId: string;
  totalStudents: number;
  submittedCount: number;
  seenOnlyCount: number;
  seenTotalCount: number;
  notSeenCount: number;
  submissionRate: number;
  seenRate: number;
  rows: StudentReceiptRow[];
}
