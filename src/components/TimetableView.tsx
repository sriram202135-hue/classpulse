import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  GraduationCap,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  DayOfWeek,
  FacultyMember,
  SlotStatus,
  TimetableSlot,
} from '../types/classHub';
import { sortTimetableSlots } from '../utils/classAnalytics';
import { getLiveScheduleState } from '../utils/liveTimetable';
import {
  FacultyInput,
  TimetableSlotInput,
  validateFacultyInput,
  validateTimetableInput,
} from '../utils/validation';
import { ConfirmDialogModal } from './ConfirmDialogModal';

const DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface TimetableViewProps {
  slots: TimetableSlot[];
  faculty: FacultyMember[];
  isAdminView: boolean;
  onSaveSlot: (input: TimetableSlotInput, editingSlotId?: string) => Promise<void>;
  onDeleteSlot: (slotId: string) => Promise<void>;
  onUpdateSlotStatus?: (slotId: string, status: SlotStatus) => Promise<void>;
  onSaveFaculty: (input: FacultyInput, editingFacultyId?: string) => Promise<void>;
  onDeleteFaculty: (facultyId: string) => Promise<void>;
  onApplyOfficialSchedule: () => Promise<void>;
  onNotify: (message: string) => void;
}

function getTodayDayLabel(): DayOfWeek {
  const idx = new Date().getDay();
  const map: Record<number, DayOfWeek> = {
    0: 'Mon',
    1: 'Mon',
    2: 'Tue',
    3: 'Wed',
    4: 'Thu',
    5: 'Fri',
    6: 'Sat',
  };
  return map[idx] ?? 'Mon';
}

export const TimetableView: React.FC<TimetableViewProps> = ({
  slots,
  faculty,
  isAdminView,
  onSaveSlot,
  onDeleteSlot,
  onUpdateSlotStatus,
  onSaveFaculty,
  onDeleteFaculty,
  onApplyOfficialSchedule,
  onNotify,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const liveSchedule = useMemo(() => getLiveScheduleState(slots, now), [slots, now]);
  const todayDay = getTodayDayLabel();
  const [selectedDay, setSelectedDay] = useState<'ALL' | DayOfWeek>('ALL');
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<TimetableSlot | null>(null);

  const [dayOfWeek, setDayOfWeek] = useState<DayOfWeek>('Mon');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [subject, setSubject] = useState('');
  const [room, setRoom] = useState('');
  const [instructor, setInstructor] = useState('');
  const [status, setStatus] = useState<SlotStatus>('scheduled');
  const [note, setNote] = useState('');
  const [slotErrors, setSlotErrors] = useState<Record<string, string>>({});
  const [savingSlot, setSavingSlot] = useState(false);

  // Faculty modal state
  const [facultyModalOpen, setFacultyModalOpen] = useState(false);
  const [editingFaculty, setEditingFaculty] = useState<FacultyMember | null>(null);
  const [facName, setFacName] = useState('');
  const [facSubject, setFacSubject] = useState('');
  const [facDesignation, setFacDesignation] = useState('');
  const [facCabin, setFacCabin] = useState('');
  const [facOfficeHours, setFacOfficeHours] = useState('');
  const [facErrors, setFacErrors] = useState<Record<string, string>>({});
  const [savingFaculty, setSavingFaculty] = useState(false);

  const [syncingSchedule, setSyncingSchedule] = useState(false);
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'reset_schedule' }
    | { type: 'delete_slot'; slot: TimetableSlot }
    | { type: 'delete_faculty'; member: FacultyMember }
    | null
  >(null);
  const [confirmingAction, setConfirmingAction] = useState(false);

  const sortedSlots = useMemo(() => sortTimetableSlots(slots), [slots]);
  const visibleDays = selectedDay === 'ALL' ? DAYS : [selectedDay];

  const openNewSlotModal = (presetDay?: DayOfWeek) => {
    setEditingSlot(null);
    setDayOfWeek(presetDay || todayDay);
    setStartTime('09:00');
    setEndTime('10:00');
    setSubject('');
    setRoom('');
    setInstructor('');
    setStatus('scheduled');
    setNote('');
    setSlotErrors({});
    setSlotModalOpen(true);
  };

  const openEditSlotModal = (slot: TimetableSlot) => {
    setEditingSlot(slot);
    setDayOfWeek(slot.dayOfWeek);
    setStartTime(slot.startTime);
    setEndTime(slot.endTime);
    setSubject(slot.subject);
    setRoom(slot.room);
    setInstructor(slot.instructor);
    setStatus(slot.status);
    setNote(slot.note);
    setSlotErrors({});
    setSlotModalOpen(true);
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: TimetableSlotInput = {
      dayOfWeek,
      startTime,
      endTime,
      subject,
      room,
      instructor,
      status,
      note,
    };
    const check = validateTimetableInput(payload);
    if (!check.valid) {
      setSlotErrors(check.errors);
      return;
    }
    setSavingSlot(true);
    try {
      await onSaveSlot(payload, editingSlot?.id);
      setSlotModalOpen(false);
    } catch (err) {
      setSlotErrors({ form: err instanceof Error ? err.message : 'Could not save slot.' });
    } finally {
      setSavingSlot(false);
    }
  };

  const openNewFacultyModal = () => {
    setEditingFaculty(null);
    setFacName('');
    setFacSubject('');
    setFacDesignation('');
    setFacCabin('');
    setFacOfficeHours('');
    setFacErrors({});
    setFacultyModalOpen(true);
  };

  const openEditFacultyModal = (member: FacultyMember) => {
    setEditingFaculty(member);
    setFacName(member.name);
    setFacSubject(member.subject);
    setFacDesignation(member.designation);
    setFacCabin(member.cabin);
    setFacOfficeHours(member.officeHours);
    setFacErrors({});
    setFacultyModalOpen(true);
  };

  const handleSaveFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: FacultyInput = {
      name: facName,
      subject: facSubject,
      designation: facDesignation,
      cabin: facCabin,
      officeHours: facOfficeHours,
    };
    const check = validateFacultyInput(payload);
    if (!check.valid) {
      setFacErrors(check.errors);
      return;
    }
    setSavingFaculty(true);
    try {
      await onSaveFaculty(payload, editingFaculty?.id);
      setFacultyModalOpen(false);
    } catch (err) {
      setFacErrors({ form: err instanceof Error ? err.message : 'Could not save faculty member.' });
    } finally {
      setSavingFaculty(false);
    }
  };

  const handleSyncOfficialSchedule = async () => {
    setSyncingSchedule(true);
    try {
      await onApplyOfficialSchedule();
      onNotify('Sample timetable and faculty directory synced.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to sync schedule.');
    } finally {
      setSyncingSchedule(false);
    }
  };

  return (
    <section className="space-y-8">
      {/* Structured Schedule Summary & Break Timings */}
      <div className="bg-[#0A110E]/85 backdrop-blur-md border border-emerald-950/75 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="text-sm font-semibold text-zinc-50">
              Weekly Class Schedule &amp; Break Timings
            </div>
            <p className="text-xs text-zinc-400">
              Standard daily session timings, break windows, and live class indicator.
            </p>
          </div>

          {isAdminView && (
            <button
              type="button"
              disabled={syncingSchedule}
              onClick={() => setConfirmAction({ type: 'reset_schedule' })}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-100 bg-[#0D1612] hover:bg-[#13221C] border border-emerald-900/70 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 w-fit"
            >
              <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
              {syncingSchedule ? 'Syncing...' : 'Reset Sample Schedule'}
            </button>
          )}
        </div>

        {/* Live Schedule Now / Next Strip */}
        <div className="p-3.5 bg-[#050A08] border border-emerald-500/30 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Clock className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-mono tabular-nums text-emerald-300 font-semibold shrink-0">
              {liveSchedule.currentTimeHHMM} ({liveSchedule.isSunday ? 'Sun' : liveSchedule.dayLabel})
            </span>
            <span className="text-zinc-500" aria-hidden="true">·</span>
            {liveSchedule.isSunday ? (
              <span className="text-zinc-200 truncate">
                Sunday · Next class Monday at {liveSchedule.nextSlot?.startTime || '08:55'}
              </span>
            ) : liveSchedule.activeSlot ? (
              <span className="text-zinc-100 font-medium truncate">
                Happening Now: <span className="text-emerald-300">{liveSchedule.activeSlot.subject}</span> ({liveSchedule.activeSlot.room}) —{' '}
                <span className="font-mono tabular-nums text-emerald-400">{liveSchedule.minutesRemaining}m left</span>
              </span>
            ) : liveSchedule.activeBreak ? (
              <span className="text-amber-300 font-medium truncate">
                {liveSchedule.activeBreak.label} —{' '}
                <span className="font-mono tabular-nums">{liveSchedule.minutesRemaining}m left</span>
              </span>
            ) : (
              <span className="text-zinc-300 truncate">No active session right now</span>
            )}
          </div>
          {!liveSchedule.isSunday && liveSchedule.nextSlot && (
            <div className="text-zinc-400 font-mono tabular-nums shrink-0">
              Up Next: {liveSchedule.nextSlot.subject} at {liveSchedule.nextSlot.startTime} (in {liveSchedule.minutesUntilNext}m)
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-emerald-950/70 text-xs">
          <div className="bg-[#050A08] border border-emerald-950/75 rounded-lg px-3 py-2">
            <div className="text-zinc-400">Daily Mentor Hour</div>
            <div className="font-mono tabular-nums text-emerald-400 font-medium mt-0.5">08:45 – 08:55</div>
          </div>
          <div className="bg-[#050A08] border border-emerald-950/75 rounded-lg px-3 py-2">
            <div className="text-zinc-400">Tea Break (20m)</div>
            <div className="font-mono tabular-nums text-zinc-200 font-medium mt-0.5">10:30 – 10:50</div>
          </div>
          <div className="bg-[#050A08] border border-emerald-950/75 rounded-lg px-3 py-2">
            <div className="text-zinc-400">Lunch Break (50m)</div>
            <div className="font-mono tabular-nums text-zinc-200 font-medium mt-0.5">12:25 – 13:15</div>
          </div>
          <div className="bg-[#050A08] border border-emerald-950/75 rounded-lg px-3 py-2">
            <div className="text-zinc-400">Afternoon Break (10m)</div>
            <div className="font-mono tabular-nums text-zinc-200 font-medium mt-0.5">14:10 – 14:20</div>
          </div>
        </div>
      </div>

      {/* Day Filter Tabs + Add Slot */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#0A110E]/85 backdrop-blur-md border border-emerald-950/75 rounded-lg overflow-x-auto w-fit max-w-full">
            <button
              type="button"
              onClick={() => setSelectedDay('ALL')}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                selectedDay === 'ALL'
                  ? 'bg-[#12211B] text-emerald-300 border border-emerald-500/25'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Week
            </button>
            {DAYS.map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => setSelectedDay(day)}
                className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedDay === day
                    ? 'bg-[#12211B] text-emerald-300 border border-emerald-500/25'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {day}
                {day === todayDay ? ' · Today' : ''}
              </button>
            ))}
          </div>

          {isAdminView && (
            <button
              type="button"
              onClick={() => openNewSlotModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-zinc-100 bg-[#0D1612] border border-emerald-900/70 hover:bg-[#13221C] rounded-lg transition-colors whitespace-nowrap shrink-0 w-fit"
            >
              <Plus className="w-4 h-4 text-emerald-400" />
              Add Class Slot
            </button>
          )}
        </div>

        {/* Timetable Grid */}
        <div className="space-y-4">
          {visibleDays.map((day) => {
            const daySlots = sortedSlots.filter((s) => s.dayOfWeek === day);
            if (selectedDay === 'ALL' && day === 'Sat' && daySlots.length === 0) return null;

            return (
              <div
                key={day}
                className="bg-[#0A110E]/85 backdrop-blur-md border border-emerald-950/75 rounded-xl overflow-hidden"
              >
                <div className="px-5 py-3 bg-[#050A08] border-b border-emerald-950/75 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold text-zinc-50">
                    <span>{day}</span>
                    {day === todayDay && (
                      <span className="text-xs font-medium text-emerald-400">· Today</span>
                    )}
                  </div>
                  <span className="text-xs font-mono tabular-nums text-zinc-400">
                    {daySlots.length} {daySlots.length === 1 ? 'session' : 'sessions'}
                  </span>
                </div>

                {daySlots.length === 0 ? (
                  <div className="p-6 text-sm text-zinc-500 flex items-center justify-between">
                    <span>No classes scheduled for {day}.</span>
                    {isAdminView && (
                      <button
                        type="button"
                        onClick={() => openNewSlotModal(day)}
                        className="text-xs font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap"
                      >
                        + Add {day} slot
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="divide-y divide-emerald-950/60">
                    {daySlots.map((slot) => {
                      const isLiveNow = liveSchedule.activeSlot?.id === slot.id;
                      return (
                        <div
                          key={slot.id}
                          className={`px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                            isLiveNow
                              ? 'bg-emerald-500/[0.06] hover:bg-emerald-500/[0.09]'
                              : 'hover:bg-[#0F1B16]/70'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-6 min-w-0">
                            <div className="font-mono tabular-nums text-xs font-medium text-emerald-400/90 whitespace-nowrap shrink-0 sm:w-28">
                              {slot.startTime} – {slot.endTime}
                            </div>

                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span
                                  className={`text-sm font-medium ${
                                    slot.status === 'cancelled'
                                      ? 'line-through text-zinc-500'
                                      : 'text-zinc-100'
                                  }`}
                                >
                                  {slot.subject}
                                </span>
                                {isLiveNow && (
                                  <span className="text-xs font-semibold text-emerald-400">
                                    · Live Now
                                  </span>
                                )}
                                {slot.status === 'rescheduled' && (
                                  <span className="text-xs font-medium text-amber-400">
                                    · Rescheduled
                                  </span>
                                )}
                                {slot.status === 'cancelled' && (
                                  <span className="text-xs font-medium text-rose-400">
                                    · Cancelled
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-zinc-400 mt-0.5">
                                {slot.room} · {slot.instructor}
                                {slot.note ? ` · ${slot.note}` : ''}
                              </div>
                            </div>
                          </div>

                          {isAdminView && (
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              {onUpdateSlotStatus && (
                                <div
                                  className="inline-flex items-center p-0.5 bg-[#050A08] border border-emerald-950/75 rounded-lg mr-1"
                                  role="group"
                                  aria-label={`Quick status for ${slot.subject} on ${slot.dayOfWeek}`}
                                >
                                  {(
                                    [
                                      { id: 'scheduled', label: 'Scheduled' },
                                      { id: 'rescheduled', label: 'Resched' },
                                      { id: 'cancelled', label: 'Cancelled' },
                                    ] as const
                                  ).map((st) => (
                                    <button
                                      key={st.id}
                                      type="button"
                                      onClick={() => {
                                        if (slot.status === st.id) return;
                                        void onUpdateSlotStatus(slot.id, st.id);
                                      }}
                                      className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                                        slot.status === st.id
                                          ? st.id === 'cancelled'
                                            ? 'bg-rose-500/20 text-rose-300'
                                            : st.id === 'rescheduled'
                                              ? 'bg-amber-500/20 text-amber-300'
                                              : 'bg-emerald-500/18 text-emerald-300'
                                          : 'text-zinc-500 hover:text-zinc-200'
                                      }`}
                                    >
                                      {st.label}
                                    </button>
                                  ))}
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditSlotModal(slot)}
                                aria-label={`Edit ${slot.subject} on ${slot.dayOfWeek}`}
                                className="p-2 text-zinc-400 hover:text-zinc-50 hover:bg-[#13221C] rounded-lg transition-colors"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmAction({ type: 'delete_slot', slot })}
                                aria-label={`Delete ${slot.subject} on ${slot.dayOfWeek}`}
                                className="p-2 text-zinc-400 hover:text-rose-400 hover:bg-rose-950/50 rounded-lg transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Editable Faculty Directory Section */}
      <div className="bg-[#0A110E]/85 backdrop-blur-md border border-emerald-950/75 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-emerald-950/75 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-50 flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-emerald-400" />
              Course Faculty Directory
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Subject instructors, faculty cabins, and office hours — editable anytime by Class Reps &amp; Mentors.
            </p>
          </div>
          {isAdminView && (
            <button
              type="button"
              onClick={openNewFacultyModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-100 bg-[#0D1612] border border-emerald-900/70 hover:bg-[#13221C] rounded-lg transition-colors whitespace-nowrap shrink-0 w-fit"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-400" />
              Add Faculty
            </button>
          )}
        </div>

        {faculty.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">
            No faculty members listed yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-emerald-950/60">
            {faculty.map((member) => (
              <div
                key={member.id}
                className="bg-[#0A110E] p-5 flex items-start justify-between gap-3 hover:bg-[#0F1B16]/70 transition-colors"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="text-sm font-semibold text-zinc-50">{member.name}</div>
                  <div className="text-xs font-medium text-emerald-400">{member.subject}</div>
                  <div className="text-xs text-zinc-400">{member.designation}</div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400 pt-1">
                    {member.cabin && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-zinc-500" />
                        {member.cabin}
                      </span>
                    )}
                    {member.officeHours && (
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="w-3 h-3 text-zinc-500" />
                        {member.officeHours}
                      </span>
                    )}
                  </div>
                </div>

                {isAdminView && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditFacultyModal(member)}
                      aria-label={`Edit faculty ${member.name}`}
                      className="p-2 text-zinc-400 hover:text-zinc-50 hover:bg-[#13221C] rounded-lg transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction({ type: 'delete_faculty', member })}
                      aria-label={`Delete faculty ${member.name}`}
                      className="p-2 text-zinc-400 hover:text-rose-400 hover:bg-rose-950/50 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Timetable Slot Modal */}
      {slotModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={editingSlot ? 'Edit timetable slot' : 'Add timetable slot'}
        >
          <div className="w-full max-w-md bg-[#0A110E] border border-emerald-950/80 rounded-xl overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-emerald-950/75 flex items-center justify-between">
              <h3 className="text-base font-semibold text-zinc-50">
                {editingSlot ? 'Edit Class Slot' : 'Add Class Slot'}
              </h3>
              <button
                type="button"
                onClick={() => setSlotModalOpen(false)}
                aria-label="Close timetable modal"
                className="p-2 text-zinc-400 hover:text-zinc-50 hover:bg-[#13221C] rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSlot} className="p-6 space-y-4" noValidate>
              {slotErrors.form && (
                <div className="p-3 text-xs text-rose-300 bg-rose-950/50 border border-rose-800/60 rounded-lg">
                  {slotErrors.form}
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="tt-day" className="block text-xs font-medium text-zinc-300 mb-1">
                    Day
                  </label>
                  <select
                    id="tt-day"
                    value={dayOfWeek}
                    onChange={(e) => setDayOfWeek(e.target.value as DayOfWeek)}
                    className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                  >
                    {DAYS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="tt-start" className="block text-xs font-medium text-zinc-300 mb-1">
                    Start
                  </label>
                  <input
                    id="tt-start"
                    type="text"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    placeholder="09:00"
                    className="w-full px-3 py-2 text-sm font-mono bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                  />
                  {slotErrors.startTime && (
                    <p className="text-xs text-rose-400 mt-1">{slotErrors.startTime}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="tt-end" className="block text-xs font-medium text-zinc-300 mb-1">
                    End
                  </label>
                  <input
                    id="tt-end"
                    type="text"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    placeholder="10:00"
                    className="w-full px-3 py-2 text-sm font-mono bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                  />
                  {slotErrors.endTime && (
                    <p className="text-xs text-rose-400 mt-1">{slotErrors.endTime}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="tt-subject" className="block text-xs font-medium text-zinc-300 mb-1">
                  Subject
                </label>
                <input
                  id="tt-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g., Operating Systems"
                  className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                />
                {slotErrors.subject && (
                  <p className="text-xs text-rose-400 mt-1">{slotErrors.subject}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tt-room" className="block text-xs font-medium text-zinc-300 mb-1">
                    Room / Lab
                  </label>
                  <input
                    id="tt-room"
                    type="text"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder="LH-204"
                    className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                  />
                  {slotErrors.room && (
                    <p className="text-xs text-rose-400 mt-1">{slotErrors.room}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="tt-status" className="block text-xs font-medium text-zinc-300 mb-1">
                    Status
                  </label>
                  <select
                    id="tt-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as SlotStatus)}
                    className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                  >
                    <option value="scheduled">Scheduled</option>
                    <option value="rescheduled">Rescheduled</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="tt-instructor" className="block text-xs font-medium text-zinc-300 mb-1">
                  Faculty / Instructor
                </label>
                <input
                  id="tt-instructor"
                  type="text"
                  value={instructor}
                  onChange={(e) => setInstructor(e.target.value)}
                  placeholder="e.g., Dr. Meera Sharma"
                  className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                />
                {slotErrors.instructor && (
                  <p className="text-xs text-rose-400 mt-1">{slotErrors.instructor}</p>
                )}
              </div>

              <div>
                <label htmlFor="tt-note" className="block text-xs font-medium text-zinc-300 mb-1">
                  Note (optional)
                </label>
                <input
                  id="tt-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g., Moved to Innovation Lab 3"
                  className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div className="pt-3 border-t border-emerald-950/75 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSlotModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-zinc-300 bg-[#0D1612] border border-emerald-900/70 hover:bg-[#13221C] rounded-lg transition-colors whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSlot}
                  className="px-4 py-2 text-sm font-semibold text-[#04130D] bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  {savingSlot ? 'Saving...' : 'Save Slot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Faculty Member Modal */}
      {facultyModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={editingFaculty ? 'Edit faculty member' : 'Add faculty member'}
        >
          <div className="w-full max-w-md bg-[#0A110E] border border-emerald-950/80 rounded-xl overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-emerald-950/75 flex items-center justify-between">
              <h3 className="text-base font-semibold text-zinc-50">
                {editingFaculty ? 'Edit Faculty Member' : 'Add Faculty Member'}
              </h3>
              <button
                type="button"
                onClick={() => setFacultyModalOpen(false)}
                aria-label="Close faculty modal"
                className="p-2 text-zinc-400 hover:text-zinc-50 hover:bg-[#13221C] rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveFaculty} className="p-6 space-y-4" noValidate>
              {facErrors.form && (
                <div className="p-3 text-xs text-rose-300 bg-rose-950/50 border border-rose-800/60 rounded-lg">
                  {facErrors.form}
                </div>
              )}

              <div>
                <label htmlFor="fac-name" className="block text-xs font-medium text-zinc-300 mb-1">
                  Faculty Name
                </label>
                <input
                  id="fac-name"
                  type="text"
                  value={facName}
                  onChange={(e) => setFacName(e.target.value)}
                  placeholder="e.g., Prof. R. Subramanian"
                  className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                />
                {facErrors.name && <p className="text-xs text-rose-400 mt-1">{facErrors.name}</p>}
              </div>

              <div>
                <label htmlFor="fac-subject" className="block text-xs font-medium text-zinc-300 mb-1">
                  Subject / Course
                </label>
                <input
                  id="fac-subject"
                  type="text"
                  value={facSubject}
                  onChange={(e) => setFacSubject(e.target.value)}
                  placeholder="e.g., Operating Systems"
                  className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                />
                {facErrors.subject && (
                  <p className="text-xs text-rose-400 mt-1">{facErrors.subject}</p>
                )}
              </div>

              <div>
                <label htmlFor="fac-desig" className="block text-xs font-medium text-zinc-300 mb-1">
                  Designation
                </label>
                <input
                  id="fac-desig"
                  type="text"
                  value={facDesignation}
                  onChange={(e) => setFacDesignation(e.target.value)}
                  placeholder="e.g., Associate Professor"
                  className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                />
                {facErrors.designation && (
                  <p className="text-xs text-rose-400 mt-1">{facErrors.designation}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="fac-cabin" className="block text-xs font-medium text-zinc-300 mb-1">
                    Cabin / Office
                  </label>
                  <input
                    id="fac-cabin"
                    type="text"
                    value={facCabin}
                    onChange={(e) => setFacCabin(e.target.value)}
                    placeholder="Block B · 304"
                    className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                  />
                </div>

                <div>
                  <label htmlFor="fac-hours" className="block text-xs font-medium text-zinc-300 mb-1">
                    Office Hours
                  </label>
                  <input
                    id="fac-hours"
                    type="text"
                    value={facOfficeHours}
                    onChange={(e) => setFacOfficeHours(e.target.value)}
                    placeholder="Mon 15:00–16:00"
                    className="w-full px-3 py-2 text-sm font-mono bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-emerald-950/75 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setFacultyModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-zinc-300 bg-[#0D1612] border border-emerald-900/70 hover:bg-[#13221C] rounded-lg transition-colors whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingFaculty}
                  className="px-4 py-2 text-sm font-semibold text-[#04130D] bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  {savingFaculty ? 'Saving...' : 'Save Faculty'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialogModal
        isOpen={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'reset_schedule'
            ? 'Reset Sample Schedule?'
            : confirmAction?.type === 'delete_slot'
              ? 'Delete Timetable Slot?'
              : 'Delete Faculty Member?'
        }
        message={
          confirmAction?.type === 'reset_schedule'
            ? 'Are you sure you want to reset the timetable and faculty directory to the starter sample schedule? Existing timetable slots and faculty entries will be overwritten.'
            : confirmAction?.type === 'delete_slot'
              ? `Are you sure you want to delete "${confirmAction.slot.subject}" (${confirmAction.slot.dayOfWeek} ${confirmAction.slot.startTime}–${confirmAction.slot.endTime})?`
              : confirmAction?.type === 'delete_faculty'
                ? `Are you sure you want to delete "${confirmAction.member.name}" from the Course Faculty Directory?`
                : ''
        }
        confirmLabel={confirmAction?.type === 'reset_schedule' ? 'Yes, Reset Schedule' : 'Yes, Delete'}
        tone={confirmAction?.type === 'reset_schedule' ? 'warning' : 'danger'}
        confirming={confirmingAction}
        onCancel={() => {
          if (!confirmingAction) setConfirmAction(null);
        }}
        onConfirm={async () => {
          if (!confirmAction) return;
          setConfirmingAction(true);
          try {
            if (confirmAction.type === 'reset_schedule') {
              await handleSyncOfficialSchedule();
            } else if (confirmAction.type === 'delete_slot') {
              await onDeleteSlot(confirmAction.slot.id);
            } else {
              await onDeleteFaculty(confirmAction.member.id);
            }
            setConfirmAction(null);
          } finally {
            setConfirmingAction(false);
          }
        }}
      />
    </section>
  );
};
