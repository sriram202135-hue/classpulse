import {
  AdminDirectoryEntry,
  AdminRole,
  DayOfWeek,
  MAX_CLASS_REPS,
  PostCategory,
  PostPriority,
  SlotStatus,
  SyncSourceType,
} from '../types/classHub';

export const BLUEPRINT_LIMITS = {
  classIdPattern: /^[a-zA-Z0-9_-]+$/,
  timePattern: /^([01]\d|2[0-3]):[0-5]\d$/,
  emailPattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  urlPattern: /^https?:\/\/[^\s]+$/i,
  domainPattern: /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
  classNameMin: 2,
  classNameMax: 80,
  semesterMin: 2,
  semesterMax: 60,
  sectionCodeMin: 1,
  sectionCodeMax: 30,
  allowedEmailDomainMax: 80,
  adminNameMin: 1,
  adminNameMax: 80,
  emailMin: 5,
  emailMax: 120,
  studentNameMin: 1,
  studentNameMax: 80,
  rollNumberMin: 1,
  rollNumberMax: 30,
  postTitleMin: 2,
  postTitleMax: 140,
  postDescriptionMax: 2000,
  dueOrEventAtMax: 40,
  venueMax: 120,
  subjectMax: 80,
  imageUrlMax: 300000,
  formUrlMax: 500,
  uploadedByLabelMax: 80,
  syncSourceUrlMax: 500,
  submissionNoteMax: 300,
  verificationFileNameMax: 140,
  verificationFileUrlMax: 260000,
  verificationReviewNoteMax: 240,
  friendSubmissionNoteMin: 5,
  friendSubmissionNoteMax: 300,
  slotSubjectMin: 1,
  slotSubjectMax: 80,
  slotRoomMin: 1,
  slotRoomMax: 40,
  slotInstructorMin: 1,
  slotInstructorMax: 80,
  slotNoteMax: 200,
  facultyNameMin: 1,
  facultyNameMax: 80,
  facultySubjectMin: 1,
  facultySubjectMax: 80,
  facultyDesignationMin: 1,
  facultyDesignationMax: 80,
  facultyCabinMax: 60,
  facultyOfficeHoursMax: 80,
} as const;

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export interface PostInput {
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
}

export function validatePostInput(input: PostInput): ValidationResult {
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  const description = input.description.trim();
  const dueOrEventAt = input.dueOrEventAt.trim();
  const venue = input.venue.trim();
  const subject = input.subject.trim();
  const imageUrl = input.imageUrl.trim();
  const formUrl = input.formUrl.trim();
  const uploadedByLabel = (input.uploadedByLabel || '').trim();
  const syncSourceType = input.syncSourceType || 'none';
  const syncSourceUrl = (input.syncSourceUrl || '').trim();

  if (title.length < BLUEPRINT_LIMITS.postTitleMin) {
    errors.title = `Title must be at least ${BLUEPRINT_LIMITS.postTitleMin} characters.`;
  } else if (title.length > BLUEPRINT_LIMITS.postTitleMax) {
    errors.title = `Title must be ${BLUEPRINT_LIMITS.postTitleMax} characters or fewer.`;
  }

  if (description.length > BLUEPRINT_LIMITS.postDescriptionMax) {
    errors.description = `Description must be ${BLUEPRINT_LIMITS.postDescriptionMax} characters or fewer.`;
  }

  if (
    (input.category === 'task' || input.category === 'event' || input.category === 'form') &&
    !dueOrEventAt
  ) {
    errors.dueOrEventAt =
      input.category === 'task'
        ? 'Please enter a due date and time.'
        : input.category === 'form'
          ? 'Please enter a form deadline.'
          : 'Please enter an event date and time.';
  } else if (dueOrEventAt.length > BLUEPRINT_LIMITS.dueOrEventAtMax) {
    errors.dueOrEventAt = `Date & time label must be ${BLUEPRINT_LIMITS.dueOrEventAtMax} characters or fewer.`;
  }

  if (input.category === 'event' && !venue) {
    errors.venue = 'Please specify an event venue or link.';
  } else if (venue.length > BLUEPRINT_LIMITS.venueMax) {
    errors.venue = `Venue must be ${BLUEPRINT_LIMITS.venueMax} characters or fewer.`;
  }

  if (subject.length > BLUEPRINT_LIMITS.subjectMax) {
    errors.subject = `Subject must be ${BLUEPRINT_LIMITS.subjectMax} characters or fewer.`;
  }

  if (input.category === 'form' && !formUrl) {
    errors.formUrl = 'Please enter the Google Form URL.';
  } else if (formUrl.length > BLUEPRINT_LIMITS.formUrlMax) {
    errors.formUrl = `Form URL must be ${BLUEPRINT_LIMITS.formUrlMax} characters or fewer.`;
  } else if (formUrl && !BLUEPRINT_LIMITS.urlPattern.test(formUrl)) {
    errors.formUrl = 'Form URL must start with https:// or http://.';
  }

  if (uploadedByLabel.length > BLUEPRINT_LIMITS.uploadedByLabelMax) {
    errors.uploadedByLabel = `Label must be ${BLUEPRINT_LIMITS.uploadedByLabelMax} characters or fewer.`;
  }

  if (syncSourceType !== 'none') {
    if (!syncSourceUrl) {
      errors.syncSourceUrl =
        syncSourceType === 'drive_folder'
          ? 'Paste the Google Drive folder URL to auto-sync uploads.'
          : 'Paste the Google Sheet response URL to auto-sync submissions.';
    } else if (syncSourceUrl.length > BLUEPRINT_LIMITS.syncSourceUrlMax) {
      errors.syncSourceUrl = `Sync URL must be ${BLUEPRINT_LIMITS.syncSourceUrlMax} characters or fewer.`;
    } else if (!BLUEPRINT_LIMITS.urlPattern.test(syncSourceUrl)) {
      errors.syncSourceUrl = 'Sync URL must start with https:// or http://.';
    }
  } else if (syncSourceUrl && !BLUEPRINT_LIMITS.urlPattern.test(syncSourceUrl)) {
    errors.syncSourceUrl = 'Sync URL must start with https:// or http://.';
  }

  if (imageUrl.length > BLUEPRINT_LIMITS.imageUrlMax) {
    errors.imageUrl = 'Attached image is too large after compression. Please use a smaller image.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export interface TimetableSlotInput {
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  subject: string;
  room: string;
  instructor: string;
  status: SlotStatus;
  note: string;
}

export function validateTimetableInput(input: TimetableSlotInput): ValidationResult {
  const errors: Record<string, string> = {};
  const startTime = input.startTime.trim();
  const endTime = input.endTime.trim();
  const subject = input.subject.trim();
  const room = input.room.trim();
  const instructor = input.instructor.trim();
  const note = input.note.trim();

  if (!BLUEPRINT_LIMITS.timePattern.test(startTime)) {
    errors.startTime = 'Use 24-hour HH:MM format (e.g., 09:00).';
  }
  if (!BLUEPRINT_LIMITS.timePattern.test(endTime)) {
    errors.endTime = 'Use 24-hour HH:MM format (e.g., 10:00).';
  }
  if (
    BLUEPRINT_LIMITS.timePattern.test(startTime) &&
    BLUEPRINT_LIMITS.timePattern.test(endTime) &&
    startTime >= endTime
  ) {
    errors.endTime = 'End time must be after start time.';
  }

  if (subject.length < BLUEPRINT_LIMITS.slotSubjectMin || subject.length > BLUEPRINT_LIMITS.slotSubjectMax) {
    errors.subject = `Subject must be 1–${BLUEPRINT_LIMITS.slotSubjectMax} characters.`;
  }
  if (room.length < BLUEPRINT_LIMITS.slotRoomMin || room.length > BLUEPRINT_LIMITS.slotRoomMax) {
    errors.room = `Room must be 1–${BLUEPRINT_LIMITS.slotRoomMax} characters.`;
  }
  if (instructor.length < BLUEPRINT_LIMITS.slotInstructorMin || instructor.length > BLUEPRINT_LIMITS.slotInstructorMax) {
    errors.instructor = `Instructor must be 1–${BLUEPRINT_LIMITS.slotInstructorMax} characters.`;
  }
  if (note.length > BLUEPRINT_LIMITS.slotNoteMax) {
    errors.note = `Note must be ${BLUEPRINT_LIMITS.slotNoteMax} characters or fewer.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export interface FacultyInput {
  name: string;
  subject: string;
  designation: string;
  cabin: string;
  officeHours: string;
}

export function validateFacultyInput(input: FacultyInput): ValidationResult {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  const subject = input.subject.trim();
  const designation = input.designation.trim();
  const cabin = input.cabin.trim();
  const officeHours = input.officeHours.trim();

  if (name.length < BLUEPRINT_LIMITS.facultyNameMin || name.length > BLUEPRINT_LIMITS.facultyNameMax) {
    errors.name = `Faculty name must be 1–${BLUEPRINT_LIMITS.facultyNameMax} characters.`;
  }
  if (subject.length < BLUEPRINT_LIMITS.facultySubjectMin || subject.length > BLUEPRINT_LIMITS.facultySubjectMax) {
    errors.subject = `Subject must be 1–${BLUEPRINT_LIMITS.facultySubjectMax} characters.`;
  }
  if (
    designation.length < BLUEPRINT_LIMITS.facultyDesignationMin ||
    designation.length > BLUEPRINT_LIMITS.facultyDesignationMax
  ) {
    errors.designation = `Designation must be 1–${BLUEPRINT_LIMITS.facultyDesignationMax} characters.`;
  }
  if (cabin.length > BLUEPRINT_LIMITS.facultyCabinMax) {
    errors.cabin = `Cabin must be ${BLUEPRINT_LIMITS.facultyCabinMax} characters or fewer.`;
  }
  if (officeHours.length > BLUEPRINT_LIMITS.facultyOfficeHoursMax) {
    errors.officeHours = `Office hours must be ${BLUEPRINT_LIMITS.facultyOfficeHoursMax} characters or fewer.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateAdminInviteInput(
  input: { name: string; email: string; role: AdminRole },
  existingDirectory: AdminDirectoryEntry[],
): ValidationResult {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();

  if (name.length < BLUEPRINT_LIMITS.adminNameMin || name.length > BLUEPRINT_LIMITS.adminNameMax) {
    errors.name = `Name must be 1–${BLUEPRINT_LIMITS.adminNameMax} characters.`;
  }

  if (
    email.length < BLUEPRINT_LIMITS.emailMin ||
    email.length > BLUEPRINT_LIMITS.emailMax ||
    !BLUEPRINT_LIMITS.emailPattern.test(email)
  ) {
    errors.email = 'Please enter a valid Google email address.';
  } else if (existingDirectory.some((entry) => entry.email.trim().toLowerCase() === email)) {
    errors.email = 'This email is already on the Admin Team.';
  }

  if (input.role === 'class_rep') {
    const repCount = existingDirectory.filter((entry) => entry.role === 'class_rep').length;
    if (repCount >= MAX_CLASS_REPS) {
      errors.role = `All ${MAX_CLASS_REPS} Class Representative slots are already assigned.`;
    }
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateStudentInput(input: { name: string; rollNumber: string }): ValidationResult {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  const rollNumber = input.rollNumber.trim();

  if (name.length < BLUEPRINT_LIMITS.studentNameMin || name.length > BLUEPRINT_LIMITS.studentNameMax) {
    errors.name = `Student name must be 1–${BLUEPRINT_LIMITS.studentNameMax} characters.`;
  }
  if (rollNumber.length < BLUEPRINT_LIMITS.rollNumberMin || rollNumber.length > BLUEPRINT_LIMITS.rollNumberMax) {
    errors.rollNumber = `Roll number must be 1–${BLUEPRINT_LIMITS.rollNumberMax} characters.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function sanitizeSubmissionNote(note: string): string {
  return note.trim().slice(0, BLUEPRINT_LIMITS.submissionNoteMax);
}

export interface SubmissionReceiptValidationInput {
  category?: PostCategory;
  formUrl?: string;
  formOpened?: boolean;
  isAlreadySubmitted?: boolean;
  requireVerification: boolean;
  uploadedByMentorOrRep?: boolean;
  syncedFromDrive?: boolean;
  verificationFileName: string;
  verificationFileUrl: string;
  submittedByFriend?: boolean;
  friendSubmissionNote?: string;
  submissionNote: string;
}

export function validateSubmissionReceipt(
  input: SubmissionReceiptValidationInput,
): ValidationResult {
  const errors: Record<string, string> = {};
  const fileName = input.verificationFileName.trim();
  const fileUrl = input.verificationFileUrl.trim();
  const note = input.submissionNote.trim();
  const friendNote = (input.friendSubmissionNote || '').trim();
  const hasFormUrl = Boolean(input.formUrl && input.formUrl.trim());

  if (hasFormUrl && !input.isAlreadySubmitted && input.formOpened === false) {
    errors.formOpened = 'Please open the Google Form first before marking completed.';
  }

  const mustVerify =
    !input.syncedFromDrive &&
    (input.requireVerification ||
      input.category === 'form' ||
      Boolean(input.uploadedByMentorOrRep));
  const hasFile = Boolean(fileName && fileUrl);
  const hasFriendNote =
    Boolean(input.submittedByFriend) &&
    friendNote.length >= BLUEPRINT_LIMITS.friendSubmissionNoteMin;

  if (mustVerify && !hasFile && !hasFriendNote) {
    if (input.submittedByFriend) {
      errors.friendSubmissionNote = `Please write who submitted the form for you (at least ${BLUEPRINT_LIMITS.friendSubmissionNoteMin} characters).`;
    } else {
      errors.verification =
        'Please upload a verification screenshot or PDF, or add a friend-submission message.';
    }
  } else if (fileName.length > BLUEPRINT_LIMITS.verificationFileNameMax) {
    errors.verification = `Verification file name must be ${BLUEPRINT_LIMITS.verificationFileNameMax} characters or fewer.`;
  } else if (fileUrl.length > BLUEPRINT_LIMITS.verificationFileUrlMax) {
    errors.verification = 'Verification file exceeds the maximum upload size.';
  }

  if (friendNote.length > BLUEPRINT_LIMITS.friendSubmissionNoteMax) {
    errors.friendSubmissionNote = `Friend message must be ${BLUEPRINT_LIMITS.friendSubmissionNoteMax} characters or fewer.`;
  }

  if (note.length > BLUEPRINT_LIMITS.submissionNoteMax) {
    errors.submissionNote = `Note must be ${BLUEPRINT_LIMITS.submissionNoteMax} characters or fewer.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function normalizeAllowedDomain(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase().slice(0, BLUEPRINT_LIMITS.allowedEmailDomainMax);
}
