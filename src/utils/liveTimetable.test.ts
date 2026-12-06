import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_BREAKS, getLiveScheduleState } from './liveTimetable';
import { TimetableSlot } from '../types/classHub';

const SLOTS: TimetableSlot[] = [
  {
    id: 'mon_mh',
    classId: 'cs-2026-b',
    dayOfWeek: 'Mon',
    startTime: '08:45',
    endTime: '08:55',
    subject: 'Mentor Hour',
    room: 'Hall A 101',
    instructor: 'Dr. Faculty One',
    status: 'scheduled',
    note: '',
    updatedBy: 'rep-1',
  },
  {
    id: 'mon_p1',
    classId: 'cs-2026-b',
    dayOfWeek: 'Mon',
    startTime: '08:55',
    endTime: '10:30',
    subject: 'Course 103 · Programming Lab',
    room: 'Lab 1',
    instructor: 'Prof. Faculty Five',
    status: 'scheduled',
    note: '',
    updatedBy: 'rep-1',
  },
  {
    id: 'mon_p3',
    classId: 'cs-2026-b',
    dayOfWeek: 'Mon',
    startTime: '10:50',
    endTime: '11:35',
    subject: 'Mentor Session',
    room: 'Hall A 101',
    instructor: 'Dr. Faculty One',
    status: 'cancelled',
    note: 'Cancelled',
    updatedBy: 'rep-1',
  },
  {
    id: 'mon_p4',
    classId: 'cs-2026-b',
    dayOfWeek: 'Mon',
    startTime: '11:40',
    endTime: '12:25',
    subject: 'Course 104 · Calculus',
    room: 'Hall A 101',
    instructor: 'Dr. Faculty Three',
    status: 'scheduled',
    note: '',
    updatedBy: 'rep-1',
  },
];

test('getLiveScheduleState detects active period and skips cancelled next slot', () => {
  // Monday 2026-11-23 at 09:15 AM
  const monMorning = new Date(2026, 10, 23, 9, 15, 0);
  const state = getLiveScheduleState(SLOTS, monMorning);

  assert.equal(state.dayLabel, 'Mon');
  assert.equal(state.isSunday, false);
  assert.equal(state.activeSlot?.id, 'mon_p1');
  assert.equal(state.minutesRemaining, 75);
  assert.equal(state.nextSlot?.id, 'mon_p4');
  assert.equal(state.minutesUntilNext, 145);
});

test('getLiveScheduleState detects Tea Break window and Sunday schedule state', () => {
  // Monday 2026-11-23 at 10:35 AM (Tea Break)
  const monTea = new Date(2026, 10, 23, 10, 35, 0);
  const teaState = getLiveScheduleState(SLOTS, monTea);
  assert.equal(teaState.activeSlot, null);
  assert.equal(teaState.activeBreak?.label, 'Tea Break');
  assert.equal(teaState.minutesRemaining, 15);

  // Sunday 2026-11-22
  const sunday = new Date(2026, 10, 22, 11, 0, 0);
  const sunState = getLiveScheduleState(SLOTS, sunday);
  assert.equal(sunState.isSunday, true);
  assert.equal(sunState.dayLabel, 'Mon');
  assert.equal(sunState.activeSlot, null);
  assert.equal(sunState.nextSlot?.id, 'mon_mh');
  assert.equal(DAILY_BREAKS.length, 3);
});
