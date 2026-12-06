import { useMemo, useState } from 'react';
import {
  Bell,
  CalendarDays,
  CheckSquare,
  Clock,
  FileSpreadsheet,
  LayoutDashboard,
  LogIn,
  LogOut,
  Megaphone,
  Menu,
  Plus,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ConfirmDialogModal } from './components/ConfirmDialogModal';
import { ImageLightboxModal } from './components/ImageLightboxModal';
import { NotificationDrawer } from './components/NotificationDrawer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { NavTabId, OverviewView } from './components/OverviewView';
import { PostComposerModal } from './components/PostComposerModal';
import { PostDetailModal } from './components/PostDetailModal';
import { PostFeed } from './components/PostFeed';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReceiptDrawer } from './components/ReceiptDrawer';
import { RosterTeamView } from './components/RosterTeamView';
import { StudentOnboardingModal } from './components/StudentOnboardingModal';
import { TimetableView } from './components/TimetableView';
import { useClassHubStore } from './firebase/useClassHubStore';
import {
  ClassPost,
  PostCategory,
  PostEngagementSummary,
  PostReceipt,
} from './types/classHub';
import { computePostEngagement } from './utils/classAnalytics';

const NAV_ITEMS: Array<{ id: NavTabId; label: string; shortLabel: string; subtitle: string }> = [
  {
    id: 'overview',
    label: 'Overview',
    shortLabel: 'Overview',
    subtitle: 'Priority deadlines, Google Forms, today’s schedule, and live receipt progress.',
  },
  {
    id: 'tasks',
    label: 'Task Reminders',
    shortLabel: 'Tasks',
    subtitle: 'Assignments and lab deadlines with per-student seen and submission receipts.',
  },
  {
    id: 'forms',
    label: 'Google Forms',
    shortLabel: 'Forms',
    subtitle: 'Share Google Form links and track who completed the form vs. seen-only.',
  },
  {
    id: 'events',
    label: 'Event Details',
    shortLabel: 'Events',
    subtitle: 'Department briefings, posters, and live student event registration tracking.',
  },
  {
    id: 'timetable',
    label: 'Timetable & Faculty',
    shortLabel: 'Timetable',
    subtitle: 'Editable weekly class schedule, period timings, and course faculty directory.',
  },
  {
    id: 'notices',
    label: 'Important Info',
    shortLabel: 'Notices',
    subtitle: 'Exam rules, attendance cut-offs, and urgent announcements from Class Reps & Mentors.',
  },
  {
    id: 'team',
    label: 'Roster & Team',
    shortLabel: 'Roster & Team',
    subtitle: 'Manage up to 4 Class Representatives, Class Mentors, and your student roster.',
  },
];

function NavIcon({ id }: { id: NavTabId }) {
  const cls = 'w-4 h-4 shrink-0';
  switch (id) {
    case 'overview':
      return <LayoutDashboard className={cls} />;
    case 'tasks':
      return <CheckSquare className={cls} />;
    case 'forms':
      return <FileSpreadsheet className={cls} />;
    case 'events':
      return <CalendarDays className={cls} />;
    case 'timetable':
      return <Clock className={cls} />;
    case 'notices':
      return <Megaphone className={cls} />;
    case 'team':
      return <Users className={cls} />;
  }
}

export default function App() {
  const store = useClassHubStore();

  const [activeTab, setActiveTab] = useState<NavTabId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [composerOpen, setComposerOpen] = useState(false);
  const [composerDefaultCategory, setComposerDefaultCategory] = useState<PostCategory>('task');
  const [editingPost, setEditingPost] = useState<ClassPost | null>(null);

  const [receiptPostId, setReceiptPostId] = useState<string | null>(null);
  const [studentDetailPostId, setStudentDetailPostId] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; caption: string } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [confirmLoadStarter, setConfirmLoadStarter] = useState(false);
  const [loadingStarter, setLoadingStarter] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3600);
  };

  // Precompute engagement summaries per post
  const summariesByPostId = useMemo(() => {
    const map = new Map<string, PostEngagementSummary>();
    for (const post of store.posts) {
      map.set(post.id, computePostEngagement(post.id, store.roster, store.receipts));
    }
    return map;
  }, [store.posts, store.roster, store.receipts]);

  // Current student's own receipts keyed by postId
  const myReceiptsByPostId = useMemo(() => {
    const map = new Map<string, PostReceipt>();
    const uid = store.currentStudentIdentity.uid;
    for (const r of store.receipts) {
      if (r.studentUid === uid) {
        map.set(r.postId, r);
      }
    }
    return map;
  }, [store.receipts, store.currentStudentIdentity.uid]);

  const receiptPost = useMemo(
    () => store.posts.find((p) => p.id === receiptPostId) ?? null,
    [store.posts, receiptPostId],
  );
  const receiptSummary = receiptPost ? summariesByPostId.get(receiptPost.id) ?? null : null;

  const studentDetailPost = useMemo(
    () => store.posts.find((p) => p.id === studentDetailPostId) ?? null,
    [store.posts, studentDetailPostId],
  );

  const openNewComposer = (category: PostCategory = 'task') => {
    setEditingPost(null);
    setComposerDefaultCategory(category);
    setComposerOpen(true);
  };

  const openEditComposer = (post: ClassPost) => {
    setEditingPost(post);
    setComposerDefaultCategory(post.category);
    setComposerOpen(true);
  };

  const handleHeaderPrimaryAction = () => {
    if (store.effectiveIsAdmin) {
      const cat: PostCategory =
        activeTab === 'forms'
          ? 'form'
          : activeTab === 'events'
            ? 'event'
            : activeTab === 'notices'
              ? 'notice'
              : 'task';
      openNewComposer(cat);
    } else if (!store.user) {
      void store.signInWithGoogle();
    } else {
      setActiveTab('tasks');
    }
  };

  const handleNotificationSelect = (post: ClassPost) => {
    if (post.category === 'form') setActiveTab('forms');
    else if (post.category === 'event') setActiveTab('events');
    else if (post.category === 'notice') setActiveTab('notices');
    else setActiveTab('tasks');

    if (store.effectiveIsAdmin) {
      setReceiptPostId(post.id);
    } else {
      setStudentDetailPostId(post.id);
    }
  };

  const unreadCount = store.unreadNotificationIds.length;

  return (
    <div className="min-h-screen classpulse-grid-backdrop text-zinc-50 flex flex-col relative isolate">
      <OfflineIndicator />
      {/* Fixed Architectural Emerald Grid Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 classpulse-grid-lines"
      />

      {/* Strict 3-Zone Top Bar */}
      <header className="bg-[#050A08]/85 backdrop-blur-md border-b border-emerald-950/75 px-4 sm:px-6 h-16 flex items-center justify-between gap-8 sticky top-0 z-30">
        {/* Zone 1: Single-line Brand Wordmark (+ mobile drawer trigger) */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 -ml-2 text-zinc-400 hover:text-zinc-50 hover:bg-emerald-950/60 rounded-lg transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('overview');
            }}
            className="text-lg font-bold tracking-tight text-zinc-50 whitespace-nowrap shrink-0"
          >
            Class<span className="text-emerald-400">Pulse</span>
          </a>
        </div>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav
          aria-label="Primary sections"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {NAV_ITEMS.slice(0, 5).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === item.id
                  ? 'text-zinc-50 border-emerald-400'
                  : 'text-zinc-400 border-transparent hover:text-zinc-100 hover:border-emerald-900'
              }`}
            >
              {item.shortLabel}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={handleHeaderPrimaryAction}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-[#04130D] bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {store.effectiveIsAdmin ? (
              <>
                <Plus className="w-4 h-4" />
                Post Update
              </>
            ) : !store.user ? (
              <>
                <LogIn className="w-4 h-4" />
                Sign in with Google
              </>
            ) : (
              'Pending Tasks'
            )}
          </button>
        </div>
      </header>

      {/* Main Workspace Frame: Sidebar + Viewport */}
      <div className="flex-1 flex max-w-[1440px] w-full mx-auto">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-64 shrink-0 border-r border-emerald-950/75 bg-[#050A08]/80 backdrop-blur-md flex-col justify-between p-5">
          <div className="space-y-6">
            <div>
              <div className="text-sm font-semibold text-zinc-50 truncate">
                {store.classProfile.className}
              </div>
              <div className="text-xs text-zinc-400 mt-0.5 truncate">
                {store.classProfile.semester}
              </div>
            </div>

            <nav aria-label="Workspace navigation" className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-emerald-500/12 text-emerald-300 font-medium border border-emerald-500/30'
                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-emerald-950/40 border border-transparent'
                    }`}
                  >
                    <NavIcon id={item.id} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Account Footer */}
          <div className="pt-4 border-t border-emerald-950/75 space-y-3">
            {store.user ? (
              <>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-zinc-100 truncate">
                    {store.adminMember
                      ? store.adminMember.name
                      : store.currentStudentIdentity.name}
                  </div>
                  <div className="text-xs text-zinc-400 truncate">
                    {store.adminMember
                      ? store.adminMember.role === 'mentor'
                        ? 'Class Mentor · Admin'
                        : 'Class Rep · Admin'
                      : `Student · ${store.currentStudentIdentity.rollNumber}`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void store.signOutUser()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-zinc-200 bg-[#0A110E] hover:bg-emerald-950/50 border border-emerald-950/80 rounded-lg transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </>
            ) : (
              <div className="space-y-2">
                <div className="text-xs text-zinc-400 leading-relaxed">
                  Exploring sample class data. Sign in with Google to sync live class receipts.
                </div>
                <button
                  type="button"
                  onClick={() => void store.signInWithGoogle()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-zinc-100 bg-[#0A110E] hover:bg-emerald-950/50 border border-emerald-900/70 rounded-lg transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5 text-emerald-400" />
                  Sign in with Google
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Mobile Slide-Out Sidebar Drawer */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden flex bg-black/75 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation menu"
          >
            <div className="w-72 bg-[#050A08] h-full border-r border-emerald-950/80 p-5 flex flex-col justify-between">
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <span className="text-base font-bold text-zinc-50">
                    Class<span className="text-emerald-400">Pulse</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close navigation menu"
                    className="p-2 text-zinc-400 hover:text-zinc-50 rounded-lg"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <nav className="space-y-1">
                  {NAV_ITEMS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm rounded-lg transition-colors whitespace-nowrap ${
                        activeTab === item.id
                          ? 'bg-emerald-500/12 text-emerald-300 font-medium border border-emerald-500/30'
                          : 'text-zinc-400 hover:text-zinc-100 hover:bg-emerald-950/40 border border-transparent'
                      }`}
                    >
                      <NavIcon id={item.id} />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </nav>
              </div>

              <div className="pt-4 border-t border-emerald-950/75">
                {store.user ? (
                  <button
                    type="button"
                    onClick={() => {
                      void store.signOutUser();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-zinc-200 bg-[#0A110E] border border-emerald-950/80 rounded-lg"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      void store.signInWithGoogle();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#04130D] bg-emerald-400 rounded-lg"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Sign in with Google
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
          {/* Workspace Toolbar (Mode Switcher, Notifications & Status) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-emerald-950/75">
            <div>
              <div className="text-xs text-zinc-400">
                {store.classProfile.className} · {store.classProfile.semester} ·{' '}
                {store.isLive ? 'Live Class Sync' : 'Starter Sample Preview'}
              </div>
              <h1 className="text-2xl font-bold text-zinc-50 mt-0.5">
                {NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Overview'}
              </h1>
              <p className="text-sm text-zinc-400 mt-1">
                {NAV_ITEMS.find((n) => n.id === activeTab)?.subtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {store.isLive && store.isActualAdmin && store.posts.length === 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmLoadStarter(true)}
                  className="px-3.5 py-2 text-xs font-medium text-zinc-100 bg-[#0A110E] border border-emerald-900/70 hover:bg-emerald-950/50 rounded-lg transition-colors whitespace-nowrap"
                >
                  Load Starter Class Data
                </button>
              )}

              {/* Installable PWA Trigger */}
              <PWAInstallButton
                compact
                onInstalled={() => showToast('ClassPulse installed on your device.')}
              />

              {/* Notification Center Trigger */}
              <button
                type="button"
                onClick={() => setNotificationsOpen(true)}
                aria-label={`Open notifications (${unreadCount} unread)`}
                className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-zinc-100 bg-[#0A110E]/90 border border-emerald-950/80 hover:border-emerald-800 hover:bg-emerald-950/40 rounded-lg transition-colors whitespace-nowrap"
              >
                <Bell className="w-4 h-4 text-emerald-400" />
                <span>Alerts</span>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[11px] font-mono font-semibold tabular-nums bg-emerald-400 text-[#04130D] rounded">
                    {unreadCount}
                  </span>
                )}
              </button>

              {store.isActualAdmin && (
                <div
                  className="flex items-center gap-1 p-1 bg-[#0A110E]/90 border border-emerald-950/80 rounded-lg"
                  role="group"
                  aria-label="Workspace view mode"
                >
                  <button
                    type="button"
                    onClick={() => store.setPreviewAsStudent(false)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      !store.previewAsStudent
                        ? 'bg-[#12211B] text-emerald-300 border border-emerald-500/25'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    Admin View (Rep / Mentor)
                  </button>
                  <button
                    type="button"
                    onClick={() => store.setPreviewAsStudent(true)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      store.previewAsStudent
                        ? 'bg-[#12211B] text-emerald-300 border border-emerald-500/25'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    Preview as Student
                  </button>
                </div>
              )}
            </div>
          </div>

          {store.authError && (
            <div className="p-4 bg-rose-950/50 border border-rose-800/60 rounded-xl text-sm text-rose-300">
              {store.authError}
            </div>
          )}

          {store.loadingData ? (
            <div className="space-y-4" aria-label="Loading class workspace">
              <div className="h-24 bg-[#0A110E]/85 border border-emerald-950/75 rounded-xl" />
              <div className="h-64 bg-[#0A110E]/85 border border-emerald-950/75 rounded-xl" />
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
              >
                {activeTab === 'overview' && (
                  <OverviewView
                    posts={store.posts}
                    timetable={store.timetable}
                    isAdminView={store.effectiveIsAdmin}
                    summariesByPostId={summariesByPostId}
                    myReceiptsByPostId={myReceiptsByPostId}
                    onNavigate={setActiveTab}
                    onOpenReceipts={(post) => setReceiptPostId(post.id)}
                    onOpenStudentDetail={(post) => setStudentDetailPostId(post.id)}
                  />
                )}

                {activeTab === 'tasks' && (
                  <PostFeed
                    title="Task Reminders"
                    category="task"
                    posts={store.posts}
                    isAdminView={store.effectiveIsAdmin}
                    summariesByPostId={summariesByPostId}
                    myReceiptsByPostId={myReceiptsByPostId}
                    onOpenReceipts={(post) => setReceiptPostId(post.id)}
                    onOpenStudentDetail={(post) => setStudentDetailPostId(post.id)}
                    onPreviewImage={(url, caption) => setLightboxImage({ url, caption })}
                    onCreateNew={openNewComposer}
                    onEditPost={openEditComposer}
                    onDeletePost={async (id) => {
                      await store.deletePost(id);
                      showToast('Task removed.');
                    }}
                  />
                )}

                {activeTab === 'forms' && (
                  <PostFeed
                    title="Google Forms"
                    category="form"
                    posts={store.posts}
                    isAdminView={store.effectiveIsAdmin}
                    summariesByPostId={summariesByPostId}
                    myReceiptsByPostId={myReceiptsByPostId}
                    onOpenReceipts={(post) => setReceiptPostId(post.id)}
                    onOpenStudentDetail={(post) => setStudentDetailPostId(post.id)}
                    onPreviewImage={(url, caption) => setLightboxImage({ url, caption })}
                    onCreateNew={openNewComposer}
                    onEditPost={openEditComposer}
                    onDeletePost={async (id) => {
                      await store.deletePost(id);
                      showToast('Google Form removed.');
                    }}
                  />
                )}

                {activeTab === 'events' && (
                  <PostFeed
                    title="Event Details"
                    category="event"
                    posts={store.posts}
                    isAdminView={store.effectiveIsAdmin}
                    summariesByPostId={summariesByPostId}
                    myReceiptsByPostId={myReceiptsByPostId}
                    onOpenReceipts={(post) => setReceiptPostId(post.id)}
                    onOpenStudentDetail={(post) => setStudentDetailPostId(post.id)}
                    onPreviewImage={(url, caption) => setLightboxImage({ url, caption })}
                    onCreateNew={openNewComposer}
                    onEditPost={openEditComposer}
                    onDeletePost={async (id) => {
                      await store.deletePost(id);
                      showToast('Event removed.');
                    }}
                  />
                )}

                {activeTab === 'notices' && (
                  <PostFeed
                    title="Important Info & Notices"
                    category="notice"
                    posts={store.posts}
                    isAdminView={store.effectiveIsAdmin}
                    summariesByPostId={summariesByPostId}
                    myReceiptsByPostId={myReceiptsByPostId}
                    onOpenReceipts={(post) => setReceiptPostId(post.id)}
                    onOpenStudentDetail={(post) => setStudentDetailPostId(post.id)}
                    onPreviewImage={(url, caption) => setLightboxImage({ url, caption })}
                    onCreateNew={openNewComposer}
                    onEditPost={openEditComposer}
                    onDeletePost={async (id) => {
                      await store.deletePost(id);
                      showToast('Notice removed.');
                    }}
                  />
                )}

                {activeTab === 'timetable' && (
                  <TimetableView
                    slots={store.timetable}
                    faculty={store.faculty}
                    isAdminView={store.effectiveIsAdmin}
                    onSaveSlot={async (input, id) => {
                      await store.saveTimetableSlot(input, id);
                      showToast(id ? 'Timetable slot updated.' : 'Timetable slot added.');
                    }}
                    onDeleteSlot={async (id) => {
                      await store.deleteTimetableSlot(id);
                      showToast('Timetable slot removed.');
                    }}
                    onUpdateSlotStatus={async (id, nextStatus) => {
                      await store.updateTimetableSlotStatus(id, nextStatus);
                      showToast(`Session marked ${nextStatus}.`);
                    }}
                    onSaveFaculty={async (input, id) => {
                      await store.saveFacultyMember(input, id);
                      showToast(id ? 'Faculty member updated.' : 'Faculty member added.');
                    }}
                    onDeleteFaculty={async (id) => {
                      await store.deleteFacultyMember(id);
                      showToast('Faculty member removed.');
                    }}
                    onApplyOfficialSchedule={store.applyOfficialTimetableAndFaculty}
                    onNotify={showToast}
                  />
                )}

                {activeTab === 'team' && (
                  <RosterTeamView
                    classProfile={store.classProfile}
                    adminDirectory={store.adminDirectory}
                    roster={store.roster}
                    isAdminView={store.effectiveIsAdmin}
                    workspaceConnected={store.workspaceConnected}
                    workspaceEmail={store.workspaceEmail}
                    onConnectCollegeDrive={store.connectCollegeDrive}
                    onDisconnectCollegeDrive={store.disconnectCollegeDrive}
                    onUpdateProfile={store.updateClassProfile}
                    onAddAdmin={store.addAdminDirectoryMember}
                    onRemoveAdmin={async (id) => {
                      await store.removeAdminDirectoryMember(id);
                      showToast('Coordinator removed from Admin Team.');
                    }}
                    onAddStudent={store.addRosterStudent}
                    onRemoveStudent={async (id) => {
                      await store.removeRosterStudent(id);
                      showToast('Student removed from roster.');
                    }}
                    onNotify={showToast}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </main>
      </div>

      {/* Drawers & Modals */}
      <ReceiptDrawer
        post={receiptPost}
        summary={receiptSummary}
        workspaceEmail={store.workspaceEmail}
        onSyncWorkspace={store.syncPostWithGoogleWorkspace}
        onConnectCollegeAccount={store.connectCollegeDrive}
        onReviewVerification={store.reviewVerification}
        onPushPending={store.sendPendingPushAlert}
        onPreviewImage={(url, caption) => setLightboxImage({ url, caption })}
        onClose={() => setReceiptPostId(null)}
        onNotify={showToast}
      />

      <PostDetailModal
        post={studentDetailPost}
        myReceipt={studentDetailPost ? myReceiptsByPostId.get(studentDetailPost.id) : undefined}
        onMarkSeen={store.markPostSeen}
        onSubmitReceipt={store.submitPostReceipt}
        onPreviewImage={(url, caption) => setLightboxImage({ url, caption })}
        onClose={() => setStudentDetailPostId(null)}
        onNotify={showToast}
      />

      <PostComposerModal
        isOpen={composerOpen}
        editingPost={editingPost}
        defaultCategory={composerDefaultCategory}
        onSave={async (input, id) => {
          await store.savePost(input, id);
          showToast(id ? 'Update saved.' : 'Update published to class.');
        }}
        onClose={() => setComposerOpen(false)}
      />

      <NotificationDrawer
        isOpen={notificationsOpen}
        posts={store.posts}
        unreadIds={store.unreadNotificationIds}
        permission={store.notificationPermission}
        pushSubscribed={store.pushSubscribed}
        onEnableBrowserAlerts={store.requestBrowserNotifications}
        onMarkRead={store.markNotificationRead}
        onMarkAllRead={store.markAllNotificationsRead}
        onSelectPost={handleNotificationSelect}
        onClose={() => setNotificationsOpen(false)}
        onNotify={showToast}
      />

      <ImageLightboxModal
        imageUrl={lightboxImage?.url ?? null}
        caption={lightboxImage?.caption}
        onClose={() => setLightboxImage(null)}
      />

      <StudentOnboardingModal
        isOpen={store.needsStudentOnboarding}
        defaultName={store.user?.displayName || ''}
        onComplete={store.completeStudentOnboarding}
      />

      <ConfirmDialogModal
        isOpen={confirmLoadStarter}
        title="Load Starter Class Data?"
        message="Are you sure you want to load the starter sample tasks, forms, events, timetable, faculty, and student roster into your live workspace?"
        confirmLabel="Yes, Load Starter Data"
        tone="warning"
        confirming={loadingStarter}
        onCancel={() => {
          if (!loadingStarter) setConfirmLoadStarter(false);
        }}
        onConfirm={async () => {
          setLoadingStarter(true);
          try {
            await store.seedStarterDataToFirestore();
            setConfirmLoadStarter(false);
            showToast('Sample tasks, forms, events, timetable, faculty, and roster loaded.');
          } finally {
            setLoadingStarter(false);
          }
        }}
      />

      {/* Non-blocking Confirmation Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 bg-[#0A110E] text-zinc-50 text-xs sm:text-sm px-4 py-2.5 rounded-lg shadow-lg border border-emerald-500/40"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
