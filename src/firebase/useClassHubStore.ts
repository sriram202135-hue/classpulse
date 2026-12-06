import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from './client';
import {
  STARTER_ADMIN_DIRECTORY,
  STARTER_CLASS_PROFILE,
  STARTER_FACULTY,
  STARTER_POSTS,
  STARTER_RECEIPTS,
  STARTER_ROSTER,
  STARTER_TIMETABLE,
} from '../data/starterData';
import {
  AdminDirectoryEntry,
  AdminMember,
  AdminRole,
  ClassPost,
  ClassProfile,
  DEFAULT_CLASS_ID,
  FacultyMember,
  PostAuthorRole,
  PostCategory,
  PostReceipt,
  SlotStatus,
  StudentRosterEntry,
  SyncSourceType,
  TimetableSlot,
  VerificationReviewStatus,
} from '../types/classHub';
import {
  BLUEPRINT_LIMITS,
  FacultyInput,
  PostInput,
  TimetableSlotInput,
  normalizeAllowedDomain,
  sanitizeSubmissionNote,
  validateAdminInviteInput,
  validateFacultyInput,
  validatePostInput,
  validateStudentInput,
  validateSubmissionReceipt,
  validateTimetableInput,
} from '../utils/validation';
import {
  clearWorkspaceToken,
  connectCollegeWorkspaceAccount,
  fetchDriveFolderFiles,
  fetchGoogleSheetRows,
  getActiveWorkspaceToken,
  getWorkspaceConnectionInfo,
} from './workspaceAuth';
import {
  analyzeSheetRowsAgainstRoster,
  extractDriveFolderId,
  extractSpreadsheetId,
  inferSyncSourceType,
  matchDriveFilesToRoster,
} from '../utils/workspaceSync';

const BOOTSTRAP_ADMIN_EMAIL = 's.sriram202135@gmail.com';
const PREVIEW_STUDENT_UID = 'demo-student-preview';
const READ_NOTIF_STORAGE_KEY = 'classpulse_read_notifications_v1';

function toIsoString(val: unknown): string | undefined {
  if (!val) return undefined;
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return undefined;
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function normalizeCategory(val: unknown): PostCategory {
  if (val === 'event' || val === 'notice' || val === 'form') return val;
  return 'task';
}

function loadReadNotificationIds(): string[] {
  try {
    const raw = window.localStorage.getItem(READ_NOTIF_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function dispatchBrowserAlert(title: string, body: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body: body.slice(0, 140),
      tag: 'classpulse-update',
    });
  } catch {
    // Ignore restricted Notification constructor errors in sandboxed iframes
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const output = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; i += 1) {
    output[i] = rawData.charCodeAt(i);
  }
  return output;
}

function normalizeSyncSourceType(val: unknown): SyncSourceType {
  if (val === 'drive_folder' || val === 'google_sheet') return val;
  return 'none';
}

function normalizeVerificationStatus(
  val: unknown,
  fileUrl: string,
  submittedByFriend = false,
): VerificationReviewStatus {
  if (val === 'pending' || val === 'approved' || val === 'rejected' || val === 'none') {
    return val;
  }
  return fileUrl || submittedByFriend ? 'pending' : 'none';
}

export function useClassHubStore() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [adminMember, setAdminMember] = useState<AdminMember | null>(null);
  const [studentProfile, setStudentProfile] = useState<StudentRosterEntry | null>(null);
  const [needsStudentOnboarding, setNeedsStudentOnboarding] = useState(false);

  // Local preview state (used when not signed in)
  const [previewProfile, setPreviewProfile] = useState<ClassProfile>(STARTER_CLASS_PROFILE);
  const [previewDirectory, setPreviewDirectory] = useState<AdminDirectoryEntry[]>(STARTER_ADMIN_DIRECTORY);
  const [previewRoster, setPreviewRoster] = useState<StudentRosterEntry[]>(STARTER_ROSTER);
  const [previewPosts, setPreviewPosts] = useState<ClassPost[]>(STARTER_POSTS);
  const [previewReceipts, setPreviewReceipts] = useState<PostReceipt[]>(STARTER_RECEIPTS);
  const [previewTimetable, setPreviewTimetable] = useState<TimetableSlot[]>(STARTER_TIMETABLE);
  const [previewFaculty, setPreviewFaculty] = useState<FacultyMember[]>(STARTER_FACULTY);

  // Live Firestore state (used when signed in)
  const [liveProfile, setLiveProfile] = useState<ClassProfile>(STARTER_CLASS_PROFILE);
  const [liveDirectory, setLiveDirectory] = useState<AdminDirectoryEntry[]>([]);
  const [liveRoster, setLiveRoster] = useState<StudentRosterEntry[]>([]);
  const [livePosts, setLivePosts] = useState<ClassPost[]>([]);
  const [liveReceipts, setLiveReceipts] = useState<PostReceipt[]>([]);
  const [liveTimetable, setLiveTimetable] = useState<TimetableSlot[]>([]);
  const [liveFaculty, setLiveFaculty] = useState<FacultyMember[]>([]);

  // Workspace view mode (Admin vs Preview as Student)
  const [previewAsStudent, setPreviewAsStudent] = useState(false);

  // Notification Center + Browser Push state
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(() =>
    typeof window !== 'undefined' ? loadReadNotificationIds() : [],
  );
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default',
  );
  const [pushSubscribed, setPushSubscribed] = useState(false);

  // Separate College Google Workspace OAuth state (in-memory only)
  const [workspaceConnected, setWorkspaceConnected] = useState(false);
  const [workspaceEmail, setWorkspaceEmail] = useState<string | null>(null);

  const initialPostsSnapshotSeenRef = useRef(false);
  const knownPostIdsRef = useRef<Set<string>>(new Set());

  const isLive = Boolean(user);
  const isActualAdmin = isLive ? Boolean(adminMember) : true;
  const effectiveIsAdmin = isActualAdmin && !previewAsStudent;

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);
      initialPostsSnapshotSeenRef.current = false;
      knownPostIdsRef.current = new Set();

      if (!nextUser) {
        clearWorkspaceToken();
        setWorkspaceConnected(false);
        setWorkspaceEmail(null);
        setPushSubscribed(false);
        setAdminMember(null);
        setStudentProfile(null);
        setNeedsStudentOnboarding(false);
        setAuthReady(true);
        return;
      }

      setLoadingData(true);
      try {
        const emailLower = (nextUser.email || '').trim().toLowerCase();
        const adminRef = doc(db, 'admins', nextUser.uid);
        const adminSnap = await getDoc(adminRef);

        if (adminSnap.exists()) {
          const data = adminSnap.data();
          setAdminMember({
            uid: nextUser.uid,
            email: String(data.email || emailLower),
            name: String(data.name || nextUser.displayName || 'Class Coordinator'),
            role: data.role === 'mentor' ? 'mentor' : 'class_rep',
            inviteId: String(data.inviteId || 'bootstrap'),
          });
          setNeedsStudentOnboarding(false);
        } else {
          let matchedInvite: { id: string; role: AdminRole; name: string } | null = null;
          if (nextUser.emailVerified && emailLower) {
            const inviteQuery = query(
              collection(db, 'adminDirectory'),
              where('email', '==', emailLower),
            );
            const inviteSnaps = await getDocs(inviteQuery);
            if (!inviteSnaps.empty) {
              const first = inviteSnaps.docs[0];
              const d = first.data();
              matchedInvite = {
                id: first.id,
                role: d.role === 'mentor' ? 'mentor' : 'class_rep',
                name: String(d.name || nextUser.displayName || 'Coordinator'),
              };
            }
          }

          const isBootstrap = nextUser.emailVerified && emailLower === BOOTSTRAP_ADMIN_EMAIL;
          if (isBootstrap || matchedInvite) {
            const role: AdminRole = matchedInvite?.role ?? 'class_rep';
            const displayName = matchedInvite?.name || nextUser.displayName || 'Class Rep';
            const inviteId = matchedInvite?.id || 'bootstrap_owner';

            await setDoc(adminRef, {
              uid: nextUser.uid,
              email: emailLower,
              name: displayName,
              role,
              inviteId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });

            if (isBootstrap && !matchedInvite) {
              const dirRef = doc(db, 'adminDirectory', 'bootstrap_rep_1');
              const existingDir = await getDoc(dirRef);
              if (!existingDir.exists()) {
                await setDoc(dirRef, {
                  classId: DEFAULT_CLASS_ID,
                  email: emailLower,
                  name: displayName,
                  role: 'class_rep',
                  addedBy: nextUser.uid,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            }

            setAdminMember({
              uid: nextUser.uid,
              email: emailLower,
              name: displayName,
              role,
              inviteId,
            });
            setNeedsStudentOnboarding(false);
          } else {
            // Check optional allowed college email domain before admitting student accounts
            try {
              const settingsSnap = await getDoc(doc(db, 'settings', DEFAULT_CLASS_ID));
              const rawAllowedDomain = settingsSnap.exists()
                ? String(settingsSnap.data().allowedEmailDomain || '')
                : '';
              const allowedDomain = normalizeAllowedDomain(rawAllowedDomain);
              if (allowedDomain && !emailLower.endsWith(`@${allowedDomain}`)) {
                await signOut(auth);
                setAdminMember(null);
                setStudentProfile(null);
                setNeedsStudentOnboarding(false);
                setAuthError(
                  `Please sign in with your @${allowedDomain} college Google account to access this class.`,
                );
                setAuthReady(true);
                setLoadingData(false);
                return;
              }
            } catch {
              // Ignore domain check failure if settings document hasn't been created yet
            }

            setAdminMember(null);
            const rosterRef = doc(db, 'roster', nextUser.uid);
            const rosterSnap = await getDoc(rosterRef);
            if (rosterSnap.exists()) {
              const d = rosterSnap.data();
              setStudentProfile({
                id: rosterSnap.id,
                classId: String(d.classId || DEFAULT_CLASS_ID),
                uid: String(d.uid || nextUser.uid),
                name: String(d.name || nextUser.displayName || 'Student'),
                rollNumber: String(d.rollNumber || ''),
                joined: Boolean(d.joined),
              });
              setNeedsStudentOnboarding(false);
            } else {
              setStudentProfile(null);
              setNeedsStudentOnboarding(true);
            }
          }
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to verify class membership.');
      } finally {
        setAuthReady(true);
        setLoadingData(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // Attach Firestore listeners strictly when authenticated & role resolved
  useEffect(() => {
    if (!authReady || !user) return;

    const unsubscribers: Array<() => void> = [];

    // 1. Class Profile
    const profilePath = `settings/${DEFAULT_CLASS_ID}`;
    unsubscribers.push(
      onSnapshot(
        doc(db, 'settings', DEFAULT_CLASS_ID),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data();
              setLiveProfile({
              classId: String(d.classId || DEFAULT_CLASS_ID),
              className: String(d.className || STARTER_CLASS_PROFILE.className),
              semester: String(d.semester || STARTER_CLASS_PROFILE.semester),
              sectionCode: String(d.sectionCode || STARTER_CLASS_PROFILE.sectionCode),
              timetableImageUrl: String(d.timetableImageUrl || ''),
              allowedEmailDomain: normalizeAllowedDomain(String(d.allowedEmailDomain || '')),
              updatedBy: String(d.updatedBy || ''),
              updatedAt: toIsoString(d.updatedAt),
            });
          }
        },
        (error) => handleFirestoreError(error, OperationType.GET, profilePath),
      ),
    );

    // 2. Posts (with live incoming notification detection)
    const postsQuery = query(collection(db, 'posts'), where('classId', '==', DEFAULT_CLASS_ID));
    unsubscribers.push(
      onSnapshot(
        postsQuery,
        (snapshot) => {
          const items: ClassPost[] = snapshot.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              classId: String(d.classId || DEFAULT_CLASS_ID),
              category: normalizeCategory(d.category),
              title: String(d.title || ''),
              description: String(d.description || ''),
              priority: d.priority === 'urgent' || d.priority === 'important' ? d.priority : 'normal',
              dueOrEventAt: String(d.dueOrEventAt || ''),
              venue: String(d.venue || ''),
              subject: String(d.subject || ''),
              imageUrl: String(d.imageUrl || ''),
              formUrl: String(d.formUrl || ''),
              requiresSubmission: Boolean(d.requiresSubmission),
              requireVerification: Boolean(d.requireVerification),
              uploadedByMentorOrRep: Boolean(d.uploadedByMentorOrRep),
              uploadedByLabel: String(d.uploadedByLabel || ''),
              syncSourceType: normalizeSyncSourceType(d.syncSourceType),
              syncSourceUrl: String(d.syncSourceUrl || ''),
              collegeAccessOnly: Boolean(d.collegeAccessOnly),
              pinned: Boolean(d.pinned),
              authorUid: String(d.authorUid || ''),
              authorName: String(d.authorName || 'Class Rep'),
              authorRole: d.authorRole === 'Class Mentor' ? 'Class Mentor' : 'Class Rep',
              createdAt: toIsoString(d.createdAt),
              updatedAt: toIsoString(d.updatedAt),
            };
          });
          items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

          if (!initialPostsSnapshotSeenRef.current) {
            initialPostsSnapshotSeenRef.current = true;
            knownPostIdsRef.current = new Set(items.map((p) => p.id));
          } else {
            for (const post of items) {
              if (!knownPostIdsRef.current.has(post.id)) {
                knownPostIdsRef.current.add(post.id);
                if (post.authorUid !== user.uid) {
                  dispatchBrowserAlert(
                    `ClassPulse · ${post.title}`,
                    `${post.authorName} (${post.authorRole}) posted a new ${post.category}.`,
                  );
                }
              }
            }
          }

          setLivePosts(items);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'posts'),
      ),
    );

    // 3. Timetable
    const timetableQuery = query(collection(db, 'timetable'), where('classId', '==', DEFAULT_CLASS_ID));
    unsubscribers.push(
      onSnapshot(
        timetableQuery,
        (snapshot) => {
          const items: TimetableSlot[] = snapshot.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              classId: String(d.classId || DEFAULT_CLASS_ID),
              dayOfWeek: d.dayOfWeek || 'Mon',
              startTime: String(d.startTime || '09:00'),
              endTime: String(d.endTime || '10:00'),
              subject: String(d.subject || ''),
              room: String(d.room || ''),
              instructor: String(d.instructor || ''),
              status:
                d.status === 'rescheduled' || d.status === 'cancelled'
                  ? d.status
                  : 'scheduled',
              note: String(d.note || ''),
              updatedBy: String(d.updatedBy || ''),
            };
          });
          setLiveTimetable(items);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'timetable'),
      ),
    );

    // 4. Faculty Directory
    const facultyQuery = query(collection(db, 'faculty'), where('classId', '==', DEFAULT_CLASS_ID));
    unsubscribers.push(
      onSnapshot(
        facultyQuery,
        (snapshot) => {
          const items: FacultyMember[] = snapshot.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              classId: String(d.classId || DEFAULT_CLASS_ID),
              name: String(d.name || ''),
              subject: String(d.subject || ''),
              designation: String(d.designation || ''),
              cabin: String(d.cabin || ''),
              officeHours: String(d.officeHours || ''),
              updatedBy: String(d.updatedBy || ''),
            };
          });
          items.sort((a, b) => a.name.localeCompare(b.name));
          setLiveFaculty(items);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'faculty'),
      ),
    );

    if (adminMember) {
      const dirQuery = query(collection(db, 'adminDirectory'), where('classId', '==', DEFAULT_CLASS_ID));
      unsubscribers.push(
        onSnapshot(
          dirQuery,
          (snapshot) => {
            const items: AdminDirectoryEntry[] = snapshot.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: docSnap.id,
                classId: String(d.classId || DEFAULT_CLASS_ID),
                email: String(d.email || ''),
                name: String(d.name || ''),
                role: d.role === 'mentor' ? 'mentor' : 'class_rep',
                addedBy: String(d.addedBy || ''),
                createdAt: toIsoString(d.createdAt),
                updatedAt: toIsoString(d.updatedAt),
              };
            });
            setLiveDirectory(items);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'adminDirectory'),
        ),
      );

      const rosterQuery = query(collection(db, 'roster'), where('classId', '==', DEFAULT_CLASS_ID));
      unsubscribers.push(
        onSnapshot(
          rosterQuery,
          (snapshot) => {
            const items: StudentRosterEntry[] = snapshot.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: docSnap.id,
                classId: String(d.classId || DEFAULT_CLASS_ID),
                uid: String(d.uid || ''),
                name: String(d.name || ''),
                rollNumber: String(d.rollNumber || ''),
                joined: Boolean(d.joined),
                createdAt: toIsoString(d.createdAt),
                updatedAt: toIsoString(d.updatedAt),
              };
            });
            items.sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));
            setLiveRoster(items);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'roster'),
        ),
      );

      const receiptsGroupQuery = query(
        collectionGroup(db, 'receipts'),
        where('classId', '==', DEFAULT_CLASS_ID),
      );
      unsubscribers.push(
        onSnapshot(
          receiptsGroupQuery,
          (snapshot) => {
            const items: PostReceipt[] = snapshot.docs.map((docSnap) => {
              const d = docSnap.data();
              const fileUrl = String(d.verificationFileUrl || '');
              const submittedByFriend = Boolean(d.submittedByFriend);
              return {
                id: `${d.postId}_${docSnap.id}`,
                postId: String(d.postId || ''),
                classId: String(d.classId || DEFAULT_CLASS_ID),
                studentUid: String(d.studentUid || docSnap.id),
                studentName: String(d.studentName || ''),
                rollNumber: String(d.rollNumber || ''),
                status: d.status === 'submitted' ? 'submitted' : 'seen',
                submissionNote: String(d.submissionNote || ''),
                verificationFileName: String(d.verificationFileName || ''),
                verificationFileUrl: fileUrl,
                verificationStatus: normalizeVerificationStatus(
                  d.verificationStatus,
                  fileUrl,
                  submittedByFriend,
                ),
                verificationReviewNote: String(d.verificationReviewNote || ''),
                submittedByFriend,
                friendSubmissionNote: String(d.friendSubmissionNote || ''),
                syncedFromDrive: Boolean(d.syncedFromDrive),
                seenAt: toIsoString(d.seenAt),
                submittedAt: toIsoString(d.submittedAt),
                updatedAt: toIsoString(d.updatedAt),
              };
            });
            setLiveReceipts(items);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'receipts'),
        ),
      );
    } else {
      const myReceiptsQuery = query(
        collectionGroup(db, 'receipts'),
        where('studentUid', '==', user.uid),
      );
      unsubscribers.push(
        onSnapshot(
          myReceiptsQuery,
          (snapshot) => {
            const items: PostReceipt[] = snapshot.docs.map((docSnap) => {
              const d = docSnap.data();
              const fileUrl = String(d.verificationFileUrl || '');
              const submittedByFriend = Boolean(d.submittedByFriend);
              return {
                id: `${d.postId}_${docSnap.id}`,
                postId: String(d.postId || ''),
                classId: String(d.classId || DEFAULT_CLASS_ID),
                studentUid: String(d.studentUid || docSnap.id),
                studentName: String(d.studentName || ''),
                rollNumber: String(d.rollNumber || ''),
                status: d.status === 'submitted' ? 'submitted' : 'seen',
                submissionNote: String(d.submissionNote || ''),
                verificationFileName: String(d.verificationFileName || ''),
                verificationFileUrl: fileUrl,
                verificationStatus: normalizeVerificationStatus(
                  d.verificationStatus,
                  fileUrl,
                  submittedByFriend,
                ),
                verificationReviewNote: String(d.verificationReviewNote || ''),
                submittedByFriend,
                friendSubmissionNote: String(d.friendSubmissionNote || ''),
                syncedFromDrive: Boolean(d.syncedFromDrive),
                seenAt: toIsoString(d.seenAt),
                submittedAt: toIsoString(d.submittedAt),
                updatedAt: toIsoString(d.updatedAt),
              };
            });
            setLiveReceipts(items);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'receipts'),
        ),
      );
    }

    return () => {
      for (const unsub of unsubscribers) unsub();
    };
  }, [authReady, user, adminMember]);

  // Active data bindings (Live Firestore when signed in, Starter Preview otherwise)
  const classProfile = isLive ? liveProfile : previewProfile;
  const adminDirectory = isLive ? liveDirectory : previewDirectory;
  const roster = isLive ? liveRoster : previewRoster;
  const posts = isLive ? livePosts : previewPosts;
  const receipts = isLive ? liveReceipts : previewReceipts;
  const timetable = isLive ? liveTimetable : previewTimetable;
  const faculty = isLive ? liveFaculty : previewFaculty;

  // Sync readNotificationIds to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(READ_NOTIF_STORAGE_KEY, JSON.stringify(readNotificationIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [readNotificationIds]);

  const unreadNotificationIds = useMemo(() => {
    const readSet = new Set(readNotificationIds);
    return posts.filter((p) => !readSet.has(p.id)).map((p) => p.id);
  }, [posts, readNotificationIds]);

  const markNotificationRead = useCallback((postId: string) => {
    setReadNotificationIds((prev) => (prev.includes(postId) ? prev : [...prev, postId]));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setReadNotificationIds((prev) => {
      const merged = new Set(prev);
      for (const p of posts) merged.add(p.id);
      return Array.from(merged);
    });
  }, [posts]);

  const subscribeBackgroundPush = useCallback(
    async (activeUser: User | null, isAdmin: boolean): Promise<boolean> => {
      if (
        !activeUser ||
        typeof window === 'undefined' ||
        !('serviceWorker' in navigator) ||
        !('PushManager' in window)
      ) {
        return false;
      }
      try {
        const reg = await navigator.serviceWorker.ready;
        const keyResp = await fetch('/api/push/public-key');
        if (!keyResp.ok) return false;
        const { publicKey } = (await keyResp.json()) as { publicKey?: string };
        if (!publicKey) return false;

        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(publicKey),
          });
        }
        const idToken = await activeUser.getIdToken();
        const subResp = await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            subscription: sub.toJSON(),
            role: isAdmin ? 'admin' : 'student',
          }),
        });
        if (subResp.ok) {
          setPushSubscribed(true);
          return true;
        }
        return false;
      } catch {
        return false;
      }
    },
    [],
  );

  // Sync existing Web Push subscription when signed in and permission already granted
  useEffect(() => {
    if (!user || notificationPermission !== 'granted') return;
    void subscribeBackgroundPush(user, Boolean(adminMember));
  }, [user, adminMember, notificationPermission, subscribeBackgroundPush]);

  const requestBrowserNotifications = useCallback(async (): Promise<NotificationPermission | 'unsupported'> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    try {
      const res = await Notification.requestPermission();
      setNotificationPermission(res);
      if (res === 'granted') {
        if (user) {
          await subscribeBackgroundPush(user, Boolean(adminMember));
        }
        dispatchBrowserAlert(
          'ClassPulse Alerts Enabled',
          'You will receive notifications for new tasks, forms, events, and urgent notices.',
        );
      }
      return res;
    } catch {
      return notificationPermission;
    }
  }, [notificationPermission, user, adminMember, subscribeBackgroundPush]);

  const triggerWebPushBroadcast = useCallback(
    async (
      title: string,
      body: string,
      tag = 'classpulse-update',
    ): Promise<{ sent: number; totalSubscribers: number }> => {
      if (!user) {
        return { sent: 0, totalSubscribers: 0 };
      }
      try {
        const idToken = await user.getIdToken();
        const resp = await fetch('/api/push/send', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ title, body, url: '/', tag }),
        });
        if (!resp.ok) return { sent: 0, totalSubscribers: 0 };
        const data = (await resp.json()) as { sent?: number; totalSubscribers?: number };
        return {
          sent: Number(data.sent || 0),
          totalSubscribers: Number(data.totalSubscribers || 0),
        };
      } catch {
        return { sent: 0, totalSubscribers: 0 };
      }
    },
    [user],
  );

  const currentStudentIdentity = useMemo(() => {
    if (!isLive) {
      const demoStudent = previewRoster.find((s) => s.uid === PREVIEW_STUDENT_UID) ?? previewRoster[0];
      return {
        uid: PREVIEW_STUDENT_UID,
        name: demoStudent?.name || 'Aarav Mehta',
        rollNumber: demoStudent?.rollNumber || 'CS26B01',
      };
    }
    if (studentProfile) {
      return {
        uid: user!.uid,
        name: studentProfile.name,
        rollNumber: studentProfile.rollNumber,
      };
    }
    if (adminMember) {
      return {
        uid: user?.uid || '',
        name: adminMember.name || user?.displayName || 'Class Rep Preview',
        rollNumber: 'PREVIEW',
      };
    }
    return {
      uid: user?.uid || '',
      name: user?.displayName || 'Student',
      rollNumber: 'UNSET',
    };
  }, [isLive, previewRoster, studentProfile, adminMember, user]);

  // Auth actions
  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.');
    }
  }, []);

  const signOutUser = useCallback(async () => {
    clearWorkspaceToken();
    setWorkspaceConnected(false);
    setWorkspaceEmail(null);
    setPushSubscribed(false);
    await signOut(auth);
    setPreviewAsStudent(false);
  }, []);

  // Student self-onboarding
  const completeStudentOnboarding = useCallback(
    async (name: string, rollNumber: string) => {
      const check = validateStudentInput({ name, rollNumber });
      if (!check.valid) {
        throw new Error(Object.values(check.errors)[0]);
      }
      if (!user) return;
      const path = `roster/${user.uid}`;
      try {
        await setDoc(doc(db, 'roster', user.uid), {
          classId: DEFAULT_CLASS_ID,
          uid: user.uid,
          name: name.trim(),
          rollNumber: rollNumber.trim(),
          joined: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setStudentProfile({
          id: user.uid,
          classId: DEFAULT_CLASS_ID,
          uid: user.uid,
          name: name.trim(),
          rollNumber: rollNumber.trim(),
          joined: true,
        });
        setNeedsStudentOnboarding(false);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [user],
  );

  // Seed starter data into Firestore for first-time Admin setup
  const seedStarterDataToFirestore = useCallback(async () => {
    if (!user || !adminMember) return;
    const batch = writeBatch(db);
    try {
      batch.set(doc(db, 'settings', DEFAULT_CLASS_ID), {
        classId: DEFAULT_CLASS_ID,
        className: STARTER_CLASS_PROFILE.className,
        semester: STARTER_CLASS_PROFILE.semester,
        sectionCode: STARTER_CLASS_PROFILE.sectionCode,
        timetableImageUrl: '',
        allowedEmailDomain: STARTER_CLASS_PROFILE.allowedEmailDomain || '',
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });

      for (const post of STARTER_POSTS) {
        batch.set(doc(db, 'posts', post.id), {
          classId: DEFAULT_CLASS_ID,
          category: post.category,
          title: post.title,
          description: post.description,
          priority: post.priority,
          dueOrEventAt: post.dueOrEventAt,
          venue: post.venue,
          subject: post.subject,
          imageUrl: '',
          formUrl: post.formUrl,
          requiresSubmission: post.requiresSubmission,
          requireVerification: post.requireVerification,
          uploadedByMentorOrRep: Boolean(post.uploadedByMentorOrRep),
          uploadedByLabel: post.uploadedByLabel || '',
          syncSourceType: post.syncSourceType || 'none',
          syncSourceUrl: post.syncSourceUrl || '',
          collegeAccessOnly: Boolean(post.collegeAccessOnly),
          pinned: post.pinned,
          authorUid: user.uid,
          authorName: adminMember.name,
          authorRole: adminMember.role === 'mentor' ? 'Class Mentor' : 'Class Rep',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const slot of STARTER_TIMETABLE) {
        batch.set(doc(db, 'timetable', slot.id), {
          classId: DEFAULT_CLASS_ID,
          dayOfWeek: slot.dayOfWeek,
          startTime: slot.startTime,
          endTime: slot.endTime,
          subject: slot.subject,
          room: slot.room,
          instructor: slot.instructor,
          status: slot.status,
          note: slot.note,
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const fac of STARTER_FACULTY) {
        batch.set(doc(db, 'faculty', fac.id), {
          classId: DEFAULT_CLASS_ID,
          name: fac.name,
          subject: fac.subject,
          designation: fac.designation,
          cabin: fac.cabin,
          officeHours: fac.officeHours,
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const student of STARTER_ROSTER.slice(0, 6)) {
        batch.set(doc(db, 'roster', student.id), {
          classId: DEFAULT_CLASS_ID,
          uid: '',
          name: student.name,
          rollNumber: student.rollNumber,
          joined: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'batch_seed');
    }
  }, [user, adminMember]);

  // Create / Update / Delete Posts
  const savePost = useCallback(
    async (input: PostInput, editingPostId?: string) => {
      const check = validatePostInput(input);
      if (!check.valid) {
        throw new Error(Object.values(check.errors)[0]);
      }

      const authorName = isLive
        ? adminMember?.name || user?.displayName || 'Class Rep'
        : previewDirectory[0]?.name || 'Class Rep';
      const authorRole: PostAuthorRole = isLive
        ? adminMember?.role === 'mentor'
          ? 'Class Mentor'
          : 'Class Rep'
        : 'Class Rep';

      const syncUrlClean = (input.syncSourceUrl || '').trim();
      const uploadedByMentorOrRep = Boolean(input.uploadedByMentorOrRep);
      const inferredSync =
        input.syncSourceType && input.syncSourceType !== 'none'
          ? input.syncSourceType
          : inferSyncSourceType(syncUrlClean);

      const cleanPayload = {
        category: input.category,
        title: input.title.trim(),
        description: input.description.trim(),
        priority: input.priority,
        dueOrEventAt: input.dueOrEventAt.trim(),
        venue: input.venue.trim(),
        subject: input.subject.trim(),
        imageUrl: input.imageUrl.trim(),
        formUrl: input.formUrl.trim(),
        requiresSubmission: input.requiresSubmission,
        requireVerification: uploadedByMentorOrRep
          ? false
          : input.requiresSubmission
            ? input.requireVerification
            : false,
        uploadedByMentorOrRep,
        uploadedByLabel: uploadedByMentorOrRep
          ? (input.uploadedByLabel || '').trim() || 'Uploaded by Mentor / Rep'
          : (input.uploadedByLabel || '').trim(),
        syncSourceType: syncUrlClean ? inferredSync : ('none' as SyncSourceType),
        syncSourceUrl: syncUrlClean,
        collegeAccessOnly: Boolean(input.collegeAccessOnly),
        pinned: input.pinned,
      };

      if (!isLive) {
        if (editingPostId) {
          setPreviewPosts((prev) =>
            prev.map((p) =>
              p.id === editingPostId
                ? {
                    ...p,
                    ...cleanPayload,
                    updatedAt: new Date().toISOString(),
                  }
                : p,
            ),
          );
        } else {
          const newPost: ClassPost = {
            id: makeDocId('post'),
            classId: DEFAULT_CLASS_ID,
            ...cleanPayload,
            authorUid: 'rep-1',
            authorName,
            authorRole,
            createdAt: new Date().toISOString(),
          };
          setPreviewPosts((prev) => [newPost, ...prev]);
          dispatchBrowserAlert(
            `ClassPulse · ${newPost.title}`,
            `${authorName} published a new ${newPost.category}.`,
          );
        }
        return;
      }

      if (!user || !adminMember) return;
      const postId = editingPostId || makeDocId('post');
      const postRef = doc(db, 'posts', postId);
      try {
        if (editingPostId) {
          await updateDoc(postRef, {
            ...cleanPayload,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(postRef, {
            classId: DEFAULT_CLASS_ID,
            ...cleanPayload,
            authorUid: user.uid,
            authorName,
            authorRole,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          void triggerWebPushBroadcast(
            `ClassPulse · ${cleanPayload.title}`,
            `${authorName} (${authorRole}) posted a new ${cleanPayload.category}${cleanPayload.dueOrEventAt ? ` · ${cleanPayload.dueOrEventAt}` : ''}.`,
            `post-${postId}`,
          );
        }
      } catch (err) {
        handleFirestoreError(err, editingPostId ? OperationType.UPDATE : OperationType.CREATE, `posts/${postId}`);
      }
    },
    [isLive, adminMember, user, previewDirectory, triggerWebPushBroadcast],
  );

  const deletePost = useCallback(
    async (postId: string) => {
      if (!isLive) {
        setPreviewPosts((prev) => prev.filter((p) => p.id !== postId));
        setPreviewReceipts((prev) => prev.filter((r) => r.postId !== postId));
        return;
      }
      try {
        await deleteDoc(doc(db, 'posts', postId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `posts/${postId}`);
      }
    },
    [isLive],
  );

  // Student Seen & Submission Receipt actions
  const markPostSeen = useCallback(
    async (postId: string) => {
      markNotificationRead(postId);
      if (!isLive) {
        setPreviewReceipts((prev) => {
          const exists = prev.find(
            (r) => r.postId === postId && r.studentUid === PREVIEW_STUDENT_UID,
          );
          if (exists) return prev;
          const now = new Date().toISOString();
          return [
            ...prev,
            {
              id: `${postId}__${PREVIEW_STUDENT_UID}`,
              postId,
              classId: DEFAULT_CLASS_ID,
              studentUid: PREVIEW_STUDENT_UID,
              studentName: currentStudentIdentity.name,
              rollNumber: currentStudentIdentity.rollNumber,
              status: 'seen',
              submissionNote: '',
              verificationFileName: '',
              verificationFileUrl: '',
              submittedByFriend: false,
              friendSubmissionNote: '',
              seenAt: now,
              updatedAt: now,
            },
          ];
        });
        return;
      }

      if (!user || (adminMember && !previewAsStudent)) return;
      const receiptRef = doc(db, 'posts', postId, 'receipts', user.uid);
      const path = `posts/${postId}/receipts/${user.uid}`;
      try {
        const snap = await getDoc(receiptRef);
        if (!snap.exists()) {
          await setDoc(receiptRef, {
            postId,
            classId: DEFAULT_CLASS_ID,
            studentUid: user.uid,
            studentName: currentStudentIdentity.name,
            rollNumber: currentStudentIdentity.rollNumber,
            status: 'seen',
            submissionNote: '',
            verificationFileName: '',
            verificationFileUrl: '',
            submittedByFriend: false,
            friendSubmissionNote: '',
            syncedFromDrive: false,
            seenAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [isLive, user, adminMember, previewAsStudent, currentStudentIdentity, markNotificationRead],
  );

  const submitPostReceipt = useCallback(
    async (
      postId: string,
      note: string,
      verification?: {
        fileName: string;
        fileUrl: string;
        formOpened?: boolean;
        submittedByFriend?: boolean;
        friendSubmissionNote?: string;
      },
    ) => {
      const targetPost = (isLive ? livePosts : previewPosts).find((p) => p.id === postId);
      const existingReceipt = (isLive ? liveReceipts : previewReceipts).find(
        (r) => r.postId === postId && r.studentUid === currentStudentIdentity.uid,
      );
      const cleanNote = sanitizeSubmissionNote(note);
      const cleanFileName = (verification?.fileName || '').trim().slice(0, 140);
      const cleanFileUrl = (verification?.fileUrl || '').trim();
      const isFriendSubmission = Boolean(verification?.submittedByFriend);
      const cleanFriendNote = isFriendSubmission
        ? (verification?.friendSubmissionNote || '').trim().slice(0, BLUEPRINT_LIMITS.friendSubmissionNoteMax)
        : '';

      const receiptCheck = validateSubmissionReceipt({
        category: targetPost?.category,
        formUrl: targetPost?.formUrl,
        formOpened: verification?.formOpened,
        isAlreadySubmitted: existingReceipt?.status === 'submitted',
        requireVerification: Boolean(targetPost?.requireVerification),
        uploadedByMentorOrRep: Boolean(targetPost?.uploadedByMentorOrRep),
        syncedFromDrive: Boolean(existingReceipt?.syncedFromDrive),
        verificationFileName: cleanFileName,
        verificationFileUrl: cleanFileUrl,
        submittedByFriend: isFriendSubmission,
        friendSubmissionNote: cleanFriendNote,
        submissionNote: cleanNote,
      });
      if (!receiptCheck.valid) {
        throw new Error(Object.values(receiptCheck.errors)[0]);
      }

      const nextVerificationStatus: VerificationReviewStatus =
        cleanFileUrl || isFriendSubmission ? 'pending' : 'none';

      markNotificationRead(postId);
      if (!isLive) {
        const now = new Date().toISOString();
        setPreviewReceipts((prev) => {
          const idx = prev.findIndex(
            (r) => r.postId === postId && r.studentUid === PREVIEW_STUDENT_UID,
          );
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = {
              ...copy[idx],
              status: 'submitted',
              submissionNote: cleanNote,
              verificationFileName: cleanFileName,
              verificationFileUrl: cleanFileUrl,
              verificationStatus: nextVerificationStatus,
              verificationReviewNote: '',
              submittedByFriend: isFriendSubmission,
              friendSubmissionNote: cleanFriendNote,
              syncedFromDrive: false,
              submittedAt: copy[idx].submittedAt || now,
              updatedAt: now,
            };
            return copy;
          }
          return [
            ...prev,
            {
              id: `${postId}__${PREVIEW_STUDENT_UID}`,
              postId,
              classId: DEFAULT_CLASS_ID,
              studentUid: PREVIEW_STUDENT_UID,
              studentName: currentStudentIdentity.name,
              rollNumber: currentStudentIdentity.rollNumber,
              status: 'submitted',
              submissionNote: cleanNote,
              verificationFileName: cleanFileName,
              verificationFileUrl: cleanFileUrl,
              verificationStatus: nextVerificationStatus,
              verificationReviewNote: '',
              submittedByFriend: isFriendSubmission,
              friendSubmissionNote: cleanFriendNote,
              syncedFromDrive: false,
              seenAt: now,
              submittedAt: now,
              updatedAt: now,
            },
          ];
        });
        return;
      }

      if (!user || (adminMember && !previewAsStudent)) return;
      const receiptRef = doc(db, 'posts', postId, 'receipts', user.uid);
      const path = `posts/${postId}/receipts/${user.uid}`;
      try {
        const snap = await getDoc(receiptRef);
        if (!snap.exists()) {
          await setDoc(receiptRef, {
            postId,
            classId: DEFAULT_CLASS_ID,
            studentUid: user.uid,
            studentName: currentStudentIdentity.name,
            rollNumber: currentStudentIdentity.rollNumber,
            status: 'submitted',
            submissionNote: cleanNote,
            verificationFileName: cleanFileName,
            verificationFileUrl: cleanFileUrl,
            verificationStatus: nextVerificationStatus,
            verificationReviewNote: '',
            submittedByFriend: isFriendSubmission,
            friendSubmissionNote: cleanFriendNote,
            syncedFromDrive: false,
            seenAt: serverTimestamp(),
            submittedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const existingStatus = snap.data().status;
          await updateDoc(receiptRef, {
            status: 'submitted',
            submissionNote: cleanNote,
            verificationFileName: cleanFileName,
            verificationFileUrl: cleanFileUrl,
            verificationStatus: nextVerificationStatus,
            verificationReviewNote: '',
            submittedByFriend: isFriendSubmission,
            friendSubmissionNote: cleanFriendNote,
            syncedFromDrive: false,
            studentName: currentStudentIdentity.name,
            rollNumber: currentStudentIdentity.rollNumber,
            ...(existingStatus !== 'submitted' ? { submittedAt: serverTimestamp() } : {}),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [
      isLive,
      livePosts,
      previewPosts,
      liveReceipts,
      previewReceipts,
      user,
      adminMember,
      previewAsStudent,
      currentStudentIdentity,
      markNotificationRead,
    ],
  );

  // Admin: Approve or Request Re-upload on student verification
  const reviewVerification = useCallback(
    async (
      postId: string,
      studentUid: string,
      decision: 'approved' | 'rejected',
      reviewNote = '',
    ) => {
      const cleanNote = reviewNote.trim().slice(0, BLUEPRINT_LIMITS.verificationReviewNoteMax);
      if (!isLive) {
        const now = new Date().toISOString();
        setPreviewReceipts((prev) =>
          prev.map((r) =>
            r.postId === postId && r.studentUid === studentUid
              ? {
                  ...r,
                  verificationStatus: decision,
                  verificationReviewNote: cleanNote,
                  updatedAt: now,
                }
              : r,
          ),
        );
        return;
      }
      if (!user || !adminMember) return;
      const path = `posts/${postId}/receipts/${studentUid}`;
      try {
        await updateDoc(doc(db, 'posts', postId, 'receipts', studentUid), {
          verificationStatus: decision,
          verificationReviewNote: cleanNote,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [isLive, user, adminMember],
  );

  // Admin: Connect / switch College Google Workspace account for Drive & Sheets sync
  const connectCollegeDrive = useCallback(async () => {
    const info = await connectCollegeWorkspaceAccount(classProfile.allowedEmailDomain);
    setWorkspaceConnected(true);
    setWorkspaceEmail(info.email);
    return info;
  }, [classProfile.allowedEmailDomain]);

  const disconnectCollegeDrive = useCallback(() => {
    clearWorkspaceToken();
    setWorkspaceConnected(false);
    setWorkspaceEmail(null);
  }, []);

  // Admin: Sync student completion receipts directly from a Google Drive folder or Google Form response Sheet
  const syncPostWithGoogleWorkspace = useCallback(
    async (
      postId: string,
    ): Promise<{
      matchedCount: number;
      sourceLabel: string;
      totalScanned: number;
      skippedWithoutFileNames: string[];
    }> => {
      const activePosts = isLive ? livePosts : previewPosts;
      const activeRoster = isLive ? liveRoster : previewRoster;
      const activeReceipts = isLive ? liveReceipts : previewReceipts;
      const post = activePosts.find((p) => p.id === postId);
      if (!post) throw new Error('Update not found.');

      const sourceUrl = (post.syncSourceUrl || '').trim();
      const folderId = extractDriveFolderId(sourceUrl);
      const sheetId = extractSpreadsheetId(sourceUrl);

      if (!folderId && !sheetId) {
        throw new Error(
          'Add a Google Drive folder URL or Google Sheet URL on this post to auto-sync submissions.',
        );
      }

      const activeToken = await getActiveWorkspaceToken();

      // In offline preview mode (without connecting a Google token), simulate realistic matching
      // against pending starter students so coordinators can preview the workflow safely.
      if (!isLive && !activeToken) {
        const existingSubmittedUids = new Set(
          activeReceipts
            .filter((r) => r.postId === postId && r.status === 'submitted')
            .map((r) => r.studentUid),
        );
        const pendingCandidates = activeRoster
          .filter((s) => !existingSubmittedUids.has(s.uid || s.id))
          .slice(0, 3);

        const now = new Date().toISOString();
        setPreviewReceipts((prev) => {
          const next = [...prev];
          for (const student of pendingCandidates) {
            const stuUid = student.uid || student.id;
            const idx = next.findIndex((r) => r.postId === postId && r.studentUid === stuUid);
            const note = `${post.uploadedByLabel || 'Uploaded by Mentor / Rep'} · Auto-synced`;
            const fileLabel = sheetId
              ? `${student.rollNumber}_form_upload.pdf`
              : `${student.rollNumber}_submission.pdf`;
            if (idx >= 0) {
              next[idx] = {
                ...next[idx],
                status: 'submitted',
                submissionNote: note,
                verificationFileName: fileLabel,
                verificationFileUrl: sourceUrl,
                verificationStatus: 'approved',
                verificationReviewNote: '',
                syncedFromDrive: true,
                submittedAt: next[idx].submittedAt || now,
                updatedAt: now,
              };
            } else {
              next.push({
                id: `${postId}__${stuUid}`,
                postId,
                classId: DEFAULT_CLASS_ID,
                studentUid: stuUid,
                studentName: student.name,
                rollNumber: student.rollNumber,
                status: 'submitted',
                submissionNote: note,
                verificationFileName: fileLabel,
                verificationFileUrl: sourceUrl,
                verificationStatus: 'approved',
                verificationReviewNote: '',
                syncedFromDrive: true,
                seenAt: now,
                submittedAt: now,
                updatedAt: now,
              });
            }
          }
          return next;
        });

        const connInfo = getWorkspaceConnectionInfo();
        setWorkspaceConnected(connInfo.connected);
        setWorkspaceEmail(connInfo.email);
        return {
          matchedCount: pendingCandidates.length,
          sourceLabel: sheetId ? 'Google Form Response Sheet (Preview)' : 'Google Drive Folder (Preview)',
          totalScanned: pendingCandidates.length,
          skippedWithoutFileNames: [],
        };
      }

      // Live Google Workspace Drive / Sheets API sync
      let token = activeToken;
      if (!token) {
        const connected = await connectCollegeWorkspaceAccount(
          post.collegeAccessOnly ? classProfile.allowedEmailDomain : undefined,
        );
        token = connected.accessToken;
        setWorkspaceConnected(true);
        setWorkspaceEmail(connected.email);
      }

      let matches: ReturnType<typeof matchDriveFilesToRoster> = [];
      let totalScanned = 0;
      let skippedWithoutFileNames: string[] = [];

      if (sheetId) {
        const rows = await fetchGoogleSheetRows(sheetId, token);
        totalScanned = Math.max(0, rows.length - 1);
        const analysis = analyzeSheetRowsAgainstRoster(rows, activeRoster, sourceUrl);
        matches = analysis.matches;
        skippedWithoutFileNames = analysis.skippedWithoutFileStudents.map((s) => s.name);
      } else if (folderId) {
        const files = await fetchDriveFolderFiles(folderId, token);
        totalScanned = files.length;
        matches = matchDriveFilesToRoster(files, activeRoster);
      }

      if (matches.length === 0) {
        return {
          matchedCount: 0,
          sourceLabel: sheetId ? 'Google Sheet' : 'Google Drive Folder',
          totalScanned,
          skippedWithoutFileNames,
        };
      }

      if (!isLive) {
        const now = new Date().toISOString();
        setPreviewReceipts((prev) => {
          const next = [...prev];
          for (const m of matches) {
            const stuUid = m.student.uid || m.student.id;
            const idx = next.findIndex((r) => r.postId === postId && r.studentUid === stuUid);
            const note = `${post.uploadedByLabel || 'Uploaded by Mentor / Rep'} · Synced (${m.matchedBy.replace('_', ' ')})`;
            if (idx >= 0) {
              next[idx] = {
                ...next[idx],
                status: 'submitted',
                submissionNote: note,
                verificationFileName: m.sourceLabel,
                verificationFileUrl: m.sourceLink || sourceUrl,
                verificationStatus: 'approved',
                syncedFromDrive: true,
                submittedAt: next[idx].submittedAt || now,
                updatedAt: now,
              };
            } else {
              next.push({
                id: `${postId}__${stuUid}`,
                postId,
                classId: DEFAULT_CLASS_ID,
                studentUid: stuUid,
                studentName: m.student.name,
                rollNumber: m.student.rollNumber,
                status: 'submitted',
                submissionNote: note,
                verificationFileName: m.sourceLabel,
                verificationFileUrl: m.sourceLink || sourceUrl,
                verificationStatus: 'approved',
                syncedFromDrive: true,
                seenAt: now,
                submittedAt: now,
                updatedAt: now,
              });
            }
          }
          return next;
        });
      } else if (user && adminMember) {
        const batch = writeBatch(db);
        const existingReceiptMap = new Map(
          activeReceipts.filter((r) => r.postId === postId).map((r) => [r.studentUid, r]),
        );

        for (const m of matches) {
          const stuUid = m.student.uid || m.student.id;
          const receiptRef = doc(db, 'posts', postId, 'receipts', stuUid);
          const existing = existingReceiptMap.get(stuUid);
          const note = `${post.uploadedByLabel || 'Uploaded by Mentor / Rep'} · Synced (${m.matchedBy.replace('_', ' ')})`.slice(
            0,
            BLUEPRINT_LIMITS.submissionNoteMax,
          );

          if (!existing) {
            batch.set(receiptRef, {
              postId,
              classId: DEFAULT_CLASS_ID,
              studentUid: stuUid,
              studentName: m.student.name,
              rollNumber: m.student.rollNumber,
              status: 'submitted',
              submissionNote: note,
              verificationFileName: m.sourceLabel.slice(0, BLUEPRINT_LIMITS.verificationFileNameMax),
              verificationFileUrl: (m.sourceLink || sourceUrl).slice(0, 500),
              verificationStatus: 'approved',
              verificationReviewNote: '',
              syncedFromDrive: true,
              seenAt: serverTimestamp(),
              submittedAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.update(receiptRef, {
              status: 'submitted',
              submissionNote: note,
              verificationFileName: m.sourceLabel.slice(0, BLUEPRINT_LIMITS.verificationFileNameMax),
              verificationFileUrl: (m.sourceLink || sourceUrl).slice(0, 500),
              verificationStatus: 'approved',
              syncedFromDrive: true,
              ...(existing.status !== 'submitted' ? { submittedAt: serverTimestamp() } : {}),
              updatedAt: serverTimestamp(),
            });
          }
        }
        await batch.commit();
      }

      return {
        matchedCount: matches.length,
        sourceLabel: sheetId ? 'Google Sheet' : 'Google Drive Folder',
        totalScanned,
        skippedWithoutFileNames,
      };
    },
    [
      isLive,
      livePosts,
      previewPosts,
      liveRoster,
      previewRoster,
      liveReceipts,
      previewReceipts,
      classProfile.allowedEmailDomain,
      user,
      adminMember,
    ],
  );

  // Admin: Send instant push alert to classmates for pending items
  const sendPendingPushAlert = useCallback(
    async (postId: string): Promise<{ sent: number; totalSubscribers: number; isPreview: boolean }> => {
      const post = (isLive ? livePosts : previewPosts).find((p) => p.id === postId);
      if (!post) return { sent: 0, totalSubscribers: 0, isPreview: !isLive };
      const title = `Reminder · ${post.title}`;
      const body = `Action needed${post.dueOrEventAt ? ` (${post.dueOrEventAt})` : ''} — open ClassPulse to confirm.`;
      if (!isLive) {
        dispatchBrowserAlert(title, body);
        return { sent: 0, totalSubscribers: 0, isPreview: true };
      }
      const res = await triggerWebPushBroadcast(title, body, `reminder-${postId}`);
      return { ...res, isPreview: false };
    },
    [isLive, livePosts, previewPosts, triggerWebPushBroadcast],
  );

  // Timetable actions
  const saveTimetableSlot = useCallback(
    async (input: TimetableSlotInput, editingSlotId?: string) => {
      const check = validateTimetableInput(input);
      if (!check.valid) {
        throw new Error(Object.values(check.errors)[0]);
      }

      if (!isLive) {
        if (editingSlotId) {
          setPreviewTimetable((prev) =>
            prev.map((s) =>
              s.id === editingSlotId
                ? {
                    ...s,
                    ...input,
                    subject: input.subject.trim(),
                    room: input.room.trim(),
                    instructor: input.instructor.trim(),
                    note: input.note.trim(),
                  }
                : s,
            ),
          );
        } else {
          setPreviewTimetable((prev) => [
            ...prev,
            {
              id: makeDocId('tt'),
              classId: DEFAULT_CLASS_ID,
              ...input,
              subject: input.subject.trim(),
              room: input.room.trim(),
              instructor: input.instructor.trim(),
              note: input.note.trim(),
              updatedBy: 'rep-1',
            },
          ]);
        }
        return;
      }

      if (!user || !adminMember) return;
      const slotId = editingSlotId || makeDocId('tt');
      const slotRef = doc(db, 'timetable', slotId);
      try {
        if (editingSlotId) {
          await updateDoc(slotRef, {
            dayOfWeek: input.dayOfWeek,
            startTime: input.startTime.trim(),
            endTime: input.endTime.trim(),
            subject: input.subject.trim(),
            room: input.room.trim(),
            instructor: input.instructor.trim(),
            status: input.status,
            note: input.note.trim(),
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(slotRef, {
            classId: DEFAULT_CLASS_ID,
            dayOfWeek: input.dayOfWeek,
            startTime: input.startTime.trim(),
            endTime: input.endTime.trim(),
            subject: input.subject.trim(),
            room: input.room.trim(),
            instructor: input.instructor.trim(),
            status: input.status,
            note: input.note.trim(),
            updatedBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `timetable/${slotId}`);
      }
    },
    [isLive, user, adminMember],
  );

  const deleteTimetableSlot = useCallback(
    async (slotId: string) => {
      if (!isLive) {
        setPreviewTimetable((prev) => prev.filter((s) => s.id !== slotId));
        return;
      }
      try {
        await deleteDoc(doc(db, 'timetable', slotId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `timetable/${slotId}`);
      }
    },
    [isLive],
  );

  // 1-tap Live Timetable Status toggle (Scheduled / Rescheduled / Cancelled)
  const updateTimetableSlotStatus = useCallback(
    async (slotId: string, nextStatus: SlotStatus, nextNote?: string) => {
      if (!isLive) {
        setPreviewTimetable((prev) =>
          prev.map((s) =>
            s.id === slotId
              ? {
                  ...s,
                  status: nextStatus,
                  ...(nextNote !== undefined ? { note: nextNote.trim() } : {}),
                }
              : s,
          ),
        );
        return;
      }
      if (!user || !adminMember) return;
      try {
        await updateDoc(doc(db, 'timetable', slotId), {
          status: nextStatus,
          ...(nextNote !== undefined
            ? { note: nextNote.trim().slice(0, BLUEPRINT_LIMITS.slotNoteMax) }
            : {}),
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `timetable/${slotId}`);
      }
    },
    [isLive, user, adminMember],
  );

  // Faculty Directory actions
  const saveFacultyMember = useCallback(
    async (input: FacultyInput, editingFacultyId?: string) => {
      const check = validateFacultyInput(input);
      if (!check.valid) {
        throw new Error(Object.values(check.errors)[0]);
      }

      const clean = {
        name: input.name.trim(),
        subject: input.subject.trim(),
        designation: input.designation.trim(),
        cabin: input.cabin.trim(),
        officeHours: input.officeHours.trim(),
      };

      if (!isLive) {
        if (editingFacultyId) {
          setPreviewFaculty((prev) =>
            prev.map((f) => (f.id === editingFacultyId ? { ...f, ...clean } : f)),
          );
        } else {
          setPreviewFaculty((prev) => [
            ...prev,
            {
              id: makeDocId('fac'),
              classId: DEFAULT_CLASS_ID,
              ...clean,
              updatedBy: 'rep-1',
            },
          ]);
        }
        return;
      }

      if (!user || !adminMember) return;
      const facId = editingFacultyId || makeDocId('fac');
      const facRef = doc(db, 'faculty', facId);
      try {
        if (editingFacultyId) {
          await updateDoc(facRef, {
            ...clean,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(facRef, {
            classId: DEFAULT_CLASS_ID,
            ...clean,
            updatedBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `faculty/${facId}`);
      }
    },
    [isLive, user, adminMember],
  );

  const deleteFacultyMember = useCallback(
    async (facultyId: string) => {
      if (!isLive) {
        setPreviewFaculty((prev) => prev.filter((f) => f.id !== facultyId));
        return;
      }
      try {
        await deleteDoc(doc(db, 'faculty', facultyId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `faculty/${facultyId}`);
      }
    },
    [isLive],
  );

  // Sync / reset timetable & faculty directory to starter sample schedule
  const applyOfficialTimetableAndFaculty = useCallback(async () => {
    if (!isLive) {
      setPreviewProfile((prev) => ({
        ...prev,
        className: STARTER_CLASS_PROFILE.className,
        semester: STARTER_CLASS_PROFILE.semester,
        sectionCode: STARTER_CLASS_PROFILE.sectionCode,
        timetableImageUrl: '',
      }));
      setPreviewTimetable(STARTER_TIMETABLE);
      setPreviewFaculty(STARTER_FACULTY);
      return;
    }

    if (!user || !adminMember) return;
    try {
      const batch = writeBatch(db);

      batch.set(
        doc(db, 'settings', DEFAULT_CLASS_ID),
        {
          classId: DEFAULT_CLASS_ID,
          className: STARTER_CLASS_PROFILE.className,
          semester: STARTER_CLASS_PROFILE.semester,
          sectionCode: STARTER_CLASS_PROFILE.sectionCode,
          timetableImageUrl: '',
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      for (const existingSlot of liveTimetable) {
        batch.delete(doc(db, 'timetable', existingSlot.id));
      }
      for (const existingFac of liveFaculty) {
        batch.delete(doc(db, 'faculty', existingFac.id));
      }

      for (const slot of STARTER_TIMETABLE) {
        batch.set(doc(db, 'timetable', slot.id), {
          classId: DEFAULT_CLASS_ID,
          dayOfWeek: slot.dayOfWeek,
          startTime: slot.startTime,
          endTime: slot.endTime,
          subject: slot.subject,
          room: slot.room,
          instructor: slot.instructor,
          status: slot.status,
          note: slot.note,
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const fac of STARTER_FACULTY) {
        batch.set(doc(db, 'faculty', fac.id), {
          classId: DEFAULT_CLASS_ID,
          name: fac.name,
          subject: fac.subject,
          designation: fac.designation,
          cabin: fac.cabin,
          officeHours: fac.officeHours,
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'batch_sync_timetable');
    }
  }, [isLive, user, adminMember, liveTimetable, liveFaculty]);

  // Timetable reference image update
  const updateTimetableImage = useCallback(
    async (timetableImageUrl: string) => {
      const cleanUrl = timetableImageUrl.trim();
      if (!isLive) {
        setPreviewProfile((prev) => ({
          ...prev,
          timetableImageUrl: cleanUrl,
        }));
        return;
      }
      if (!user || !adminMember) return;
      try {
        await setDoc(
          doc(db, 'settings', DEFAULT_CLASS_ID),
          {
            classId: DEFAULT_CLASS_ID,
            className: liveProfile.className || STARTER_CLASS_PROFILE.className,
            semester: liveProfile.semester || STARTER_CLASS_PROFILE.semester,
            sectionCode: liveProfile.sectionCode || STARTER_CLASS_PROFILE.sectionCode,
            timetableImageUrl: cleanUrl,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `settings/${DEFAULT_CLASS_ID}`);
      }
    },
    [isLive, user, adminMember, liveProfile],
  );

  // Admin Team management (4 Class Reps + Class Mentors)
  const addAdminDirectoryMember = useCallback(
    async (name: string, email: string, role: AdminRole) => {
      const check = validateAdminInviteInput({ name, email, role }, adminDirectory);
      if (!check.valid) {
        throw new Error(Object.values(check.errors)[0]);
      }

      const normalizedEmail = email.trim().toLowerCase();
      if (!isLive) {
        setPreviewDirectory((prev) => [
          ...prev,
          {
            id: makeDocId('adm'),
            classId: DEFAULT_CLASS_ID,
            email: normalizedEmail,
            name: name.trim(),
            role,
            addedBy: 'rep-1',
            createdAt: new Date().toISOString(),
          },
        ]);
        return;
      }

      if (!user || !adminMember) return;
      const inviteId = makeDocId('adm');
      try {
        await setDoc(doc(db, 'adminDirectory', inviteId), {
          classId: DEFAULT_CLASS_ID,
          email: normalizedEmail,
          name: name.trim(),
          role,
          addedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `adminDirectory/${inviteId}`);
      }
    },
    [adminDirectory, isLive, user, adminMember],
  );

  const removeAdminDirectoryMember = useCallback(
    async (inviteId: string) => {
      if (!isLive) {
        setPreviewDirectory((prev) => prev.filter((d) => d.id !== inviteId));
        return;
      }
      try {
        await deleteDoc(doc(db, 'adminDirectory', inviteId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `adminDirectory/${inviteId}`);
      }
    },
    [isLive],
  );

  // Student Roster management
  const addRosterStudent = useCallback(
    async (name: string, rollNumber: string) => {
      const check = validateStudentInput({ name, rollNumber });
      if (!check.valid) {
        throw new Error(Object.values(check.errors)[0]);
      }

      if (!isLive) {
        setPreviewRoster((prev) => [
          ...prev,
          {
            id: makeDocId('stu'),
            classId: DEFAULT_CLASS_ID,
            uid: '',
            name: name.trim(),
            rollNumber: rollNumber.trim(),
            joined: false,
          },
        ]);
        return;
      }

      if (!user || !adminMember) return;
      const stuId = makeDocId('stu');
      try {
        await setDoc(doc(db, 'roster', stuId), {
          classId: DEFAULT_CLASS_ID,
          uid: '',
          name: name.trim(),
          rollNumber: rollNumber.trim(),
          joined: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `roster/${stuId}`);
      }
    },
    [isLive, user, adminMember],
  );

  const removeRosterStudent = useCallback(
    async (studentId: string) => {
      if (!isLive) {
        setPreviewRoster((prev) => prev.filter((s) => s.id !== studentId));
        return;
      }
      try {
        await deleteDoc(doc(db, 'roster', studentId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `roster/${studentId}`);
      }
    },
    [isLive],
  );

  const updateClassProfile = useCallback(
    async (
      className: string,
      semester: string,
      sectionCode: string,
      allowedEmailDomain = '',
    ) => {
      const cleanDomain = normalizeAllowedDomain(allowedEmailDomain);
      if (!isLive) {
        setPreviewProfile((prev) => ({
          ...prev,
          className: className.trim() || prev.className,
          semester: semester.trim() || prev.semester,
          sectionCode: sectionCode.trim() || prev.sectionCode,
          allowedEmailDomain: cleanDomain,
        }));
        return;
      }
      if (!user || !adminMember) return;
      try {
        await setDoc(
          doc(db, 'settings', DEFAULT_CLASS_ID),
          {
            classId: DEFAULT_CLASS_ID,
            className: className.trim(),
            semester: semester.trim(),
            sectionCode: sectionCode.trim(),
            timetableImageUrl: liveProfile.timetableImageUrl || '',
            allowedEmailDomain: cleanDomain,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `settings/${DEFAULT_CLASS_ID}`);
      }
    },
    [isLive, user, adminMember, liveProfile.timetableImageUrl],
  );

  return {
    user,
    authReady,
    loadingData,
    authError,
    isLive,
    isActualAdmin,
    effectiveIsAdmin,
    adminMember,
    previewAsStudent,
    setPreviewAsStudent,
    needsStudentOnboarding,
    currentStudentIdentity,
    classProfile,
    adminDirectory,
    roster,
    posts,
    receipts,
    timetable,
    faculty,
    unreadNotificationIds,
    notificationPermission,
    pushSubscribed,
    workspaceConnected,
    workspaceEmail,
    markNotificationRead,
    markAllNotificationsRead,
    requestBrowserNotifications,
    signInWithGoogle,
    signOutUser,
    completeStudentOnboarding,
    seedStarterDataToFirestore,
    savePost,
    deletePost,
    markPostSeen,
    submitPostReceipt,
    reviewVerification,
    connectCollegeDrive,
    disconnectCollegeDrive,
    syncPostWithGoogleWorkspace,
    sendPendingPushAlert,
    saveTimetableSlot,
    deleteTimetableSlot,
    updateTimetableSlotStatus,
    saveFacultyMember,
    deleteFacultyMember,
    applyOfficialTimetableAndFaculty,
    updateTimetableImage,
    addAdminDirectoryMember,
    removeAdminDirectoryMember,
    addRosterStudent,
    removeRosterStudent,
    updateClassProfile,
  };
}
