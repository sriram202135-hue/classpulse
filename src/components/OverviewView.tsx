import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  FileSpreadsheet,
  MapPin,
  Pin,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  ClassPost,
  PostEngagementSummary,
  PostReceipt,
  TimetableSlot,
} from '../types/classHub';
import { getLiveScheduleState } from '../utils/liveTimetable';
import { CompletionRing } from './CompletionRing';

export type NavTabId =
  | 'overview'
  | 'tasks'
  | 'forms'
  | 'events'
  | 'timetable'
  | 'notices'
  | 'team';

interface OverviewViewProps {
  posts: ClassPost[];
  timetable: TimetableSlot[];
  isAdminView: boolean;
  summariesByPostId: Map<string, PostEngagementSummary>;
  myReceiptsByPostId: Map<string, PostReceipt>;
  onNavigate: (tab: NavTabId) => void;
  onOpenReceipts: (post: ClassPost) => void;
  onOpenStudentDetail: (post: ClassPost) => void;
}

function getPostDoneLabel(category: ClassPost['category']): string {
  switch (category) {
    case 'form':
      return 'Completed';
    case 'event':
      return 'Registered';
    case 'notice':
      return 'Acknowledged';
    default:
      return 'Submitted';
  }
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  posts,
  timetable,
  isAdminView,
  summariesByPostId,
  myReceiptsByPostId,
  onNavigate,
  onOpenReceipts,
  onOpenStudentDetail,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const liveSchedule = getLiveScheduleState(timetable, now);
  const todayDay = liveSchedule.dayLabel;
  const todayClasses = liveSchedule.todaySlots;

  const tasks = posts.filter((p) => p.category === 'task');
  const forms = posts.filter((p) => p.category === 'form');
  const events = posts.filter((p) => p.category === 'event');
  const pinnedOrUrgent = posts.filter((p) => p.pinned || p.priority === 'urgent').slice(0, 4);

  const totalSeenOnlyFollowups = isAdminView
    ? [...tasks, ...forms].reduce(
        (acc, t) => acc + (summariesByPostId.get(t.id)?.seenOnlyCount ?? 0),
        0,
      )
    : [...tasks, ...forms].filter(
        (t) => myReceiptsByPostId.get(t.id)?.status !== 'submitted',
      ).length;

  return (
    <section className="space-y-6">
      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-[#0A110E]/85 backdrop-blur-md border border-emerald-950/75 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-emerald-950/70">
        <div className="p-5">
          <div className="text-xs font-medium text-zinc-400">Tasks &amp; Google Forms</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-zinc-50 mt-1">
            {tasks.length + forms.length}
          </div>
          <button
            type="button"
            onClick={() => onNavigate(forms.length > 0 ? 'forms' : 'tasks')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors whitespace-nowrap"
          >
            {forms.length} Forms · {tasks.length} Tasks
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-zinc-400">
            {isAdminView ? 'Seen-Only Follow-ups' : 'Your Pending Actions'}
          </div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-amber-400 mt-1">
            {totalSeenOnlyFollowups}
          </div>
          <div className="mt-2 text-xs text-zinc-500">
            {isAdminView
              ? 'Seen updates without completion'
              : 'Tasks & forms awaiting confirmation'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-zinc-400">Upcoming Events</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-zinc-50 mt-1">
            {events.length}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('events')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors whitespace-nowrap"
          >
            Registration status
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-zinc-400">Classes Today ({todayDay})</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-zinc-50 mt-1">
            {todayClasses.length}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('timetable')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors whitespace-nowrap"
          >
            Timetable &amp; Faculty
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* 2-Column Balanced Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Priority Tasks, Forms & Pinned Notices */}
        <div className="lg:col-span-7 bg-[#0A110E]/85 backdrop-blur-md border border-emerald-950/75 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-emerald-950/70 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-zinc-50">
                Priority Updates, Forms &amp; Tasks
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                {isAdminView
                  ? 'Live seen vs. completed/registered receipts on pinned items.'
                  : 'Open any update to mark it seen, fill linked forms, or confirm registration.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap"
            >
              See Tasks
            </button>
          </div>

          {pinnedOrUrgent.length === 0 ? (
            <div className="p-8 text-center text-sm text-zinc-500">
              No urgent or pinned updates right now.
            </div>
          ) : (
            <div className="divide-y divide-emerald-950/70">
              {pinnedOrUrgent.map((post, idx) => {
                const summary = summariesByPostId.get(post.id);
                const myReceipt = myReceiptsByPostId.get(post.id);
                const doneWord = getPostDoneLabel(post.category);

                return (
                  <motion.div
                    key={post.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, delay: idx * 0.04 }}
                    className="p-5 space-y-3 hover:bg-emerald-950/20 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        {isAdminView && summary && (
                          <div className="hidden sm:block pt-0.5">
                            <CompletionRing
                              percentage={summary.submissionRate}
                              label={`${post.title} ${doneWord} rate`}
                            />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 text-xs text-zinc-400">
                            {post.pinned && (
                              <span className="inline-flex items-center gap-1 font-medium text-zinc-200">
                                <Pin className="w-3 h-3 text-emerald-400" />
                                Pinned
                              </span>
                            )}
                            {post.priority === 'urgent' && (
                              <span className="inline-flex items-center gap-1 font-medium text-rose-400">
                                {post.pinned && <span aria-hidden="true">·</span>}
                                <AlertCircle className="w-3.5 h-3.5" />
                                Urgent
                              </span>
                            )}
                            <span>· {post.subject || post.category}</span>
                            <span>
                              · {post.authorName} ({post.authorRole})
                            </span>
                          </div>
                          <h3 className="text-sm font-semibold text-zinc-50 mt-1">
                            {post.title}
                          </h3>
                          <div className="text-xs font-mono tabular-nums text-zinc-400 mt-1">
                            {post.dueOrEventAt}
                          </div>
                        </div>
                      </div>

                      {isAdminView ? (
                        <button
                          type="button"
                          onClick={() => onOpenReceipts(post)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-100 bg-[#101C17] hover:bg-[#172821] border border-emerald-900/70 rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          <Users className="w-3.5 h-3.5 text-emerald-400" />
                          View Receipts
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOpenStudentDetail(post)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                            myReceipt?.status === 'submitted'
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20'
                              : 'bg-emerald-400 text-[#04130D] hover:bg-emerald-300'
                          }`}
                        >
                          {myReceipt?.status === 'submitted'
                            ? doneWord
                            : post.category === 'form'
                              ? 'Open Form'
                              : post.category === 'event'
                                ? 'Register / View'
                                : 'Open & Confirm'}
                        </button>
                      )}
                    </div>

                    {isAdminView && summary ? (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums sm:pl-[62px]">
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {summary.submittedCount} {doneWord}
                        </span>
                        <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                          <Eye className="w-3.5 h-3.5" />
                          {summary.seenOnlyCount} Seen Only
                        </span>
                        <span className="text-zinc-500">{summary.notSeenCount} Not Seen</span>
                      </div>
                    ) : null}
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Today's Schedule, Google Forms Quick Card & Upcoming Events */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-[#0A110E]/85 backdrop-blur-md border border-emerald-950/75 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-emerald-950/70 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-zinc-50">
                  Live Classes ({todayDay})
                </h2>
                <span className="text-xs font-mono tabular-nums text-emerald-400">
                  {liveSchedule.currentTimeHHMM}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('timetable')}
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap"
              >
                Edit / Faculty
              </button>
            </div>

            {/* Live Schedule Banner */}
            <div className="px-6 py-3 bg-[#050A08] border-b border-emerald-950/70 space-y-1 text-xs">
              {liveSchedule.isSunday ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-300 font-medium inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-emerald-400" />
                    Sunday · Monday schedule starts at {liveSchedule.nextSlot?.startTime || '08:55'}
                  </span>
                </div>
              ) : liveSchedule.activeSlot ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-emerald-300 font-medium truncate">
                    Happening Now: {liveSchedule.activeSlot.subject} ({liveSchedule.activeSlot.room})
                  </span>
                  <span className="font-mono tabular-nums text-emerald-400 shrink-0">
                    {liveSchedule.minutesRemaining}m left
                  </span>
                </div>
              ) : liveSchedule.activeBreak ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-amber-300 font-medium">
                    {liveSchedule.activeBreak.label}
                  </span>
                  <span className="font-mono tabular-nums text-amber-400 shrink-0">
                    {liveSchedule.minutesRemaining}m left
                  </span>
                </div>
              ) : (
                <div className="text-zinc-400">
                  {liveSchedule.nextSlot
                    ? `Up Next: ${liveSchedule.nextSlot.subject} at ${liveSchedule.nextSlot.startTime} (in ${liveSchedule.minutesUntilNext}m)`
                    : 'All scheduled classes for today have finished.'}
                </div>
              )}
            </div>

            {todayClasses.length === 0 ? (
              <div className="p-6 text-sm text-zinc-500">No classes scheduled today.</div>
            ) : (
              <div className="divide-y divide-emerald-950/70">
                {todayClasses.map((slot) => {
                  const isActive = liveSchedule.activeSlot?.id === slot.id;
                  return (
                    <div
                      key={slot.id}
                      className={`px-6 py-3.5 flex items-start justify-between gap-3 ${
                        isActive ? 'bg-emerald-500/[0.06]' : ''
                      }`}
                    >
                      <div>
                        <div className="text-sm font-medium text-zinc-100">
                          {slot.subject}
                          {isActive && (
                            <span className="text-xs font-medium text-emerald-400 ml-1.5">· Now</span>
                          )}
                          {slot.status === 'rescheduled' && (
                            <span className="text-xs text-amber-400 ml-1.5">· Rescheduled</span>
                          )}
                          {slot.status === 'cancelled' && (
                            <span className="text-xs text-rose-400 ml-1.5">· Cancelled</span>
                          )}
                        </div>
                        <div className="text-xs text-zinc-400 mt-0.5">
                          {slot.room} · {slot.instructor}
                        </div>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-emerald-300/90 whitespace-nowrap">
                        {slot.startTime}–{slot.endTime}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-[#0A110E]/85 backdrop-blur-md border border-emerald-950/75 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-emerald-950/70 flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-50">Google Forms Tracker</h2>
              <button
                type="button"
                onClick={() => onNavigate('forms')}
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap"
              >
                All Forms
              </button>
            </div>
            {forms.length === 0 ? (
              <div className="p-6 text-sm text-zinc-500">No active Google Forms posted yet.</div>
            ) : (
              <div className="divide-y divide-emerald-950/70">
                {forms.slice(0, 2).map((formPost) => {
                  const sum = summariesByPostId.get(formPost.id);
                  return (
                    <div key={formPost.id} className="px-6 py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-zinc-100 truncate flex items-center gap-1.5">
                          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span className="truncate">{formPost.title}</span>
                        </div>
                        <div className="text-xs font-mono tabular-nums text-zinc-400 mt-0.5">
                          {sum ? `${sum.submittedCount}/${sum.totalStudents} completed` : formPost.dueOrEventAt}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          isAdminView ? onOpenReceipts(formPost) : onOpenStudentDetail(formPost)
                        }
                        className="text-xs font-medium text-zinc-200 bg-[#101C17] hover:bg-[#172821] border border-emerald-900/60 px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0"
                      >
                        {isAdminView ? 'Check' : 'Open'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-[#0A110E]/85 backdrop-blur-md border border-emerald-950/75 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-emerald-950/70 flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-50">Event Registrations</h2>
              <button
                type="button"
                onClick={() => onNavigate('events')}
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap"
              >
                All Events
              </button>
            </div>
            {events.length === 0 ? (
              <div className="p-6 text-sm text-zinc-500">No upcoming events posted yet.</div>
            ) : (
              <div className="divide-y divide-emerald-950/70">
                {events.slice(0, 3).map((ev) => {
                  const sum = summariesByPostId.get(ev.id);
                  return (
                    <div key={ev.id} className="px-6 py-3.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-sm font-medium text-zinc-100 truncate">{ev.title}</div>
                        {sum && (
                          <span className="text-xs font-mono tabular-nums text-emerald-400 whitespace-nowrap shrink-0">
                            {sum.submittedCount} registered
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 text-xs text-zinc-400 font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-zinc-500" />
                          {ev.dueOrEventAt}
                        </span>
                        {ev.venue && (
                          <span className="inline-flex items-center gap-1 font-sans">
                            <MapPin className="w-3.5 h-3.5 text-zinc-500" />
                            {ev.venue}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
