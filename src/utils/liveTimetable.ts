import { DayOfWeek, TimetableSlot } from '../types/classHub';
import { sortTimetableSlots } from './classAnalytics';

export interface DailyBreakWindow {
  id: string;
  label: string;
  startTime: string;
  endTime: string;
}

export const DAILY_BREAKS: DailyBreakWindow[] = [
  { id: 'brk_tea', label: 'Tea Break', startTime: '10:30', endTime: '10:50' },
  { id: 'brk_lunch', label: 'Lunch Break', startTime: '12:25', endTime: '13:15' },
  { id: 'brk_afternoon', label: 'Afternoon Break', startTime: '14:10', endTime: '14:20' },
];

export interface LiveScheduleState {
  dayLabel: DayOfWeek;
  isSunday: boolean;
  currentTimeHHMM: string;
  todaySlots: TimetableSlot[];
  activeSlot: TimetableSlot | null;
  activeBreak: DailyBreakWindow | null;
  nextSlot: TimetableSlot | null;
  minutesRemaining: number;
  minutesUntilNext: number | null;
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function formatHHMM(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getDayLabelFromDate(date: Date): DayOfWeek | 'Sun' {
  const idx = date.getDay();
  const map: Record<number, DayOfWeek | 'Sun'> = {
    0: 'Sun',
    1: 'Mon',
    2: 'Tue',
    3: 'Wed',
    4: 'Thu',
    5: 'Fri',
    6: 'Sat',
  };
  return map[idx] ?? 'Mon';
}

export function getLiveScheduleState(
  slots: TimetableSlot[],
  now: Date = new Date(),
): LiveScheduleState {
  const rawDay = getDayLabelFromDate(now);
  const isSunday = rawDay === 'Sun';
  const dayLabel: DayOfWeek = isSunday ? 'Mon' : rawDay;
  const currentTimeHHMM = formatHHMM(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const todaySlots = sortTimetableSlots(slots).filter((s) => s.dayOfWeek === dayLabel);

  if (isSunday) {
    return {
      dayLabel,
      isSunday: true,
      currentTimeHHMM,
      todaySlots,
      activeSlot: null,
      activeBreak: null,
      nextSlot: todaySlots.find((s) => s.status !== 'cancelled') ?? null,
      minutesRemaining: 0,
      minutesUntilNext: null,
    };
  }

  const activeSlot =
    todaySlots.find((slot) => {
      if (slot.status === 'cancelled') return false;
      const start = toMinutes(slot.startTime);
      const end = toMinutes(slot.endTime);
      return nowMinutes >= start && nowMinutes < end;
    }) ?? null;

  const activeBreak = !activeSlot
    ? DAILY_BREAKS.find((brk) => {
        const start = toMinutes(brk.startTime);
        const end = toMinutes(brk.endTime);
        return nowMinutes >= start && nowMinutes < end;
      }) ?? null
    : null;

  const nextSlot =
    todaySlots.find((slot) => {
      if (slot.status === 'cancelled') return false;
      return toMinutes(slot.startTime) > nowMinutes;
    }) ?? null;

  const minutesRemaining = activeSlot
    ? Math.max(0, toMinutes(activeSlot.endTime) - nowMinutes)
    : activeBreak
      ? Math.max(0, toMinutes(activeBreak.endTime) - nowMinutes)
      : 0;

  const minutesUntilNext = nextSlot
    ? Math.max(0, toMinutes(nextSlot.startTime) - nowMinutes)
    : null;

  return {
    dayLabel,
    isSunday: false,
    currentTimeHHMM,
    todaySlots,
    activeSlot,
    activeBreak,
    nextSlot,
    minutesRemaining,
    minutesUntilNext,
  };
}
