import type { DaySummary, DayVisualState, Fechaya, JunteVote } from '../types';

export const WEEKDAY_LABELS_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;
export const WEEKDAY_ORDER_MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0] as const;
export const WEEKDAY_HEADERS_MON_FIRST = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;

export interface CalendarPreset {
  id: 'all' | 'weekdays' | 'weekends' | 'custom';
  label: string;
  description: string;
  weekdays: number[];
}

export const CALENDAR_PRESETS: CalendarPreset[] = [
  {
    id: 'all',
    label: 'Todos los días',
    description: 'Lunes a domingo dentro del rango elegido.',
    weekdays: [0, 1, 2, 3, 4, 5, 6],
  },
  {
    id: 'weekdays',
    label: 'Solo lunes a viernes',
    description: 'Días hábiles laborales de la semana.',
    weekdays: [1, 2, 3, 4, 5],
  },
  {
    id: 'weekends',
    label: 'Fines de semana',
    description: 'Viernes, sábado y domingo.',
    weekdays: [5, 6, 0],
  },
  {
    id: 'custom',
    label: 'Personalizado',
    description: 'Elige manualmente qué días habilitar.',
    weekdays: [0, 1, 2, 3, 4, 5, 6],
  },
];

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO(): string {
  return toISODate(new Date());
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function addDaysISO(iso: string, days: number): string {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

export function formatMonthYearEs(year: number, monthIndex: number): string {
  const d = new Date(year, monthIndex, 1, 12, 0, 0);
  const formatted = new Intl.DateTimeFormat('es-ES', {
    month: 'long',
    year: 'numeric',
  }).format(d);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function formatFullDateEs(iso: string): string {
  const d = parseISODate(iso);
  const formatted = new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(d);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function formatShortDateEs(iso: string): string {
  const d = parseISODate(iso);
  return new Intl.DateTimeFormat('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(d);
}

export function formatRelativeTimeEs(isoTimestamp: string): string {
  const diffMs = Date.now() - new Date(isoTimestamp).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'ahora';
  if (mins < 60) return `hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `hace ${days} d`;
  return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(
    new Date(isoTimestamp),
  );
}

export function isDateSelectable(junte: Fechaya, isoDate: string, todayISO = getTodayISO()): boolean {
  if (isoDate < todayISO) return false;
  if (isoDate < junte.date_range_start || isoDate > junte.date_range_end) return false;
  const dow = parseISODate(isoDate).getDay(); // 0=Dom .. 6=Sab
  return junte.allowed_weekdays.includes(dow);
}

export function explainDisabledDate(
  junte: Fechaya,
  isoDate: string,
  todayISO = getTodayISO(),
): string | null {
  if (isoDate < todayISO) return 'Esta fecha ya pasó.';
  if (isoDate < junte.date_range_start || isoDate > junte.date_range_end) {
    return `Fuera del rango habilitado (${formatShortDateEs(junte.date_range_start)} — ${formatShortDateEs(junte.date_range_end)}).`;
  }
  const dow = parseISODate(isoDate).getDay();
  if (!junte.allowed_weekdays.includes(dow)) {
    const allowed = WEEKDAY_ORDER_MONDAY_FIRST.filter((d) => junte.allowed_weekdays.includes(d))
      .map((d) => WEEKDAY_LABELS_SHORT[d])
      .join(', ');
    return `Día no habilitado en este junte (solo: ${allowed}).`;
  }
  return null;
}

export interface CalendarCell {
  iso: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

/**
 * Generates a Monday-first 35 or 42 cell month grid for editorial calendar layout.
 */
export function getMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1, 12, 0, 0);
  const daysInMonth = new Date(year, monthIndex + 1, 0, 12, 0, 0).getDate();
  const firstDowMon = (firstOfMonth.getDay() + 6) % 7; // Mon=0 .. Sun=6

  const cells: CalendarCell[] = [];

  // Leading days from previous month
  for (let i = firstDowMon - 1; i >= 0; i--) {
    const d = new Date(year, monthIndex, -i, 12, 0, 0);
    cells.push({
      iso: toISODate(d),
      dayNumber: d.getDate(),
      inCurrentMonth: false,
    });
  }

  // Current month days
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, monthIndex, day, 12, 0, 0);
    cells.push({
      iso: toISODate(d),
      dayNumber: day,
      inCurrentMonth: true,
    });
  }

  // Trailing days to complete the week row
  const remainder = cells.length % 7;
  if (remainder !== 0) {
    const needed = 7 - remainder;
    for (let i = 1; i <= needed; i++) {
      const d = new Date(year, monthIndex + 1, i, 12, 0, 0);
      cells.push({
        iso: toISODate(d),
        dayNumber: d.getDate(),
        inCurrentMonth: false,
      });
    }
  }

  return cells;
}

/**
 * Computes exact consensus visual state for a calendar day according to owner settings,
 * quorum rules, and required VIP members.
 */
export function computeDaySummary(
  iso: string,
  junte: Fechaya,
  votesForDay: JunteVote[],
  currentUserId: string,
  totalMembers: number,
  todayISO = getTodayISO(),
  requiredMemberIds: string[] = [],
): DaySummary {
  const selectable = isDateSelectable(junte, iso, todayISO);
  const availableVotes = votesForDay.filter((v) => v.status === 'available');
  const maybeVotes = votesForDay.filter((v) => v.status === 'maybe');
  const unavailableVotes = votesForDay.filter((v) => v.status === 'unavailable');
  const noteVotes = votesForDay.filter((v) => v.status === 'note');
  const myVote = votesForDay.find((v) => v.user_id === currentUserId) ?? null;

  const reasons = votesForDay
    .filter((v) => v.reason.trim().length > 0 || (v.emoji ?? '').trim().length > 0)
    .map((v) => ({
      userId: v.user_id,
      status: v.status,
      reason: v.reason.trim(),
      emoji: (v.emoji ?? '').trim(),
    }));

  const safeMembers = Math.max(1, totalMembers);
  const availableRatio = Math.min(1, availableVotes.length / safeMembers);
  let intensityLevel: 0 | 1 | 2 | 3 = 0;
  if (availableVotes.length > 0) {
    if (availableRatio >= 0.85 || availableVotes.length >= safeMembers) {
      intensityLevel = 3;
    } else if (availableRatio >= 0.5) {
      intensityLevel = 2;
    } else {
      intensityLevel = 1;
    }
  }

  // VIP required check
  const availableSet = new Set(availableVotes.map((v) => v.user_id));
  const unavailableSet = new Set(unavailableVotes.map((v) => v.user_id));
  const vipBlocked = requiredMemberIds.some((id) => unavailableSet.has(id));
  const missingVipCount = requiredMemberIds.filter((id) => !availableSet.has(id)).length;

  // Quorum evaluation — avoid misleading "Quórum alcanzado" when only 1 person exists in the group
  let meetsQuorum = false;
  if (selectable && !vipBlocked && missingVipCount === 0 && availableVotes.length > 0) {
    if (junte.quorum_mode === 'percentage') {
      const pct = (availableVotes.length / safeMembers) * 100;
      const minRequired = safeMembers >= 2 ? Math.max(2, Math.ceil((safeMembers * (junte.quorum_value || 50)) / 100)) : 2;
      meetsQuorum = availableVotes.length >= minRequired && pct >= (junte.quorum_value || 50);
    } else if (junte.quorum_mode === 'min_count') {
      meetsQuorum = availableVotes.length >= Math.max(2, junte.quorum_value || 2);
    } else {
      meetsQuorum =
        safeMembers >= 2 && unavailableVotes.length === 0 && availableVotes.length >= safeMembers;
    }
  }

  let visualState: DayVisualState = 'empty';
  if (junte.confirmed_date === iso) {
    visualState = 'confirmed';
  } else if (!selectable) {
    visualState = 'disabled';
  } else if (vipBlocked) {
    visualState = 'blocked';
  } else if (unavailableVotes.length > 0) {
    if (junte.red_on_any_unavailable || availableVotes.length === 0) {
      visualState = 'blocked';
    } else {
      visualState = 'conflict';
    }
  } else if (availableVotes.length > 0) {
    visualState = 'available';
  } else if (maybeVotes.length > 0) {
    visualState = 'maybe';
  } else if (noteVotes.length > 0) {
    visualState = 'noted';
  }

  return {
    date: iso,
    selectable,
    visualState,
    availableVotes,
    maybeVotes,
    unavailableVotes,
    noteVotes,
    myVote,
    reasons,
    availableRatio,
    intensityLevel,
    meetsQuorum,
    missingVipCount,
  };
}

export interface RankedDay {
  date: string;
  availableCount: number;
  unavailableCount: number;
  noteCount: number;
  isUnanimousGreen: boolean;
  reasons: Array<{ userId: string; reason: string; status: JunteVote['status'] }>;
}

/**
 * Ranks the top candidate days:
 * 1. Green days with 0 unavailable votes first (sorted by highest available count, then earliest date).
 * 2. Fallback to partial days sorted by highest net score (available - unavailable * 2).
 */
export function computeBestDays(
  junte: Fechaya,
  votes: JunteVote[],
  todayISO = getTodayISO(),
  limit = 5,
): RankedDay[] {
  const byDate = new Map<string, JunteVote[]>();
  for (const v of votes) {
    if (!isDateSelectable(junte, v.vote_date, todayISO)) continue;
    const arr = byDate.get(v.vote_date);
    if (arr) arr.push(v);
    else byDate.set(v.vote_date, [v]);
  }

  const ranked: RankedDay[] = [];
  for (const [date, dayVotes] of byDate.entries()) {
    const availableCount = dayVotes.filter((v) => v.status === 'available').length;
    const unavailableCount = dayVotes.filter((v) => v.status === 'unavailable').length;
    const noteCount = dayVotes.filter((v) => v.status === 'note').length;
    if (availableCount === 0) continue;

    ranked.push({
      date,
      availableCount,
      unavailableCount,
      noteCount,
      isUnanimousGreen: unavailableCount === 0,
      reasons: dayVotes
        .filter((v) => v.reason.trim().length > 0)
        .map((v) => ({ userId: v.user_id, reason: v.reason.trim(), status: v.status })),
    });
  }

  ranked.sort((a, b) => {
    if (a.isUnanimousGreen !== b.isUnanimousGreen) {
      return a.isUnanimousGreen ? -1 : 1;
    }
    if (a.isUnanimousGreen && b.isUnanimousGreen) {
      if (b.availableCount !== a.availableCount) return b.availableCount - a.availableCount;
      return a.date.localeCompare(b.date);
    }
    const scoreA = a.availableCount - a.unavailableCount * 2;
    const scoreB = b.availableCount - b.unavailableCount * 2;
    if (scoreB !== scoreA) return scoreB - scoreA;
    if (a.unavailableCount !== b.unavailableCount) return a.unavailableCount - b.unavailableCount;
    return a.date.localeCompare(b.date);
  });

  return ranked.slice(0, limit);
}

export function getRangeMonths(startISO: string, endISO: string): Array<{ year: number; month: number }> {
  const start = parseISODate(startISO);
  const end = parseISODate(endISO);
  const months: Array<{ year: number; month: number }> = [];
  let y = start.getFullYear();
  let m = start.getMonth();
  const endY = end.getFullYear();
  const endM = end.getMonth();

  let guard = 0;
  while ((y < endY || (y === endY && m <= endM)) && guard < 15) {
    months.push({ year: y, month: m });
    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
    guard += 1;
  }
  return months.length > 0 ? months : [{ year: start.getFullYear(), month: start.getMonth() }];
}

export function detectPresetFromWeekdays(weekdays: number[]): CalendarPreset['id'] {
  const sorted = [...new Set(weekdays)].sort((a, b) => a - b).join(',');
  if (sorted === '0,1,2,3,4,5,6') return 'all';
  if (sorted === '1,2,3,4,5') return 'weekdays';
  if (sorted === '0,5,6') return 'weekends';
  return 'custom';
}

export const WEEKDAY_LABELS = [
  { day: 1, short: 'Lun' },
  { day: 2, short: 'Mar' },
  { day: 3, short: 'Mié' },
  { day: 4, short: 'Jue' },
  { day: 5, short: 'Vie' },
  { day: 6, short: 'Sáb' },
  { day: 0, short: 'Dom' },
] as const;

export const todayISODate = getTodayISO;
export const formatMonthHeading = formatMonthYearEs;
export const formatLongDate = formatFullDateEs;
export const formatShortDate = formatShortDateEs;
export const formatRelativeTime = formatRelativeTimeEs;

export function parseDateParts(iso: string): { year: number; month: number; day: number } {
  const [y, m, d] = iso.split('-').map(Number);
  return { year: y, month: m - 1, day: d };
}

export function buildMonthMatrix(year: number, monthIndex: number): string[] {
  return getMonthGrid(year, monthIndex).map((c) => c.iso);
}

export function monthKeyFromISO(iso: string): string {
  return iso.slice(0, 7);
}

export function shiftMonth(year: number, monthIndex: number, delta: number): { year: number; month: number } {
  const d = new Date(year, monthIndex + delta, 1, 12, 0, 0);
  return { year: d.getFullYear(), month: d.getMonth() };
}

export function enumerateSelectableDates(junte: Fechaya, todayISO = getTodayISO()): string[] {
  const start = junte.date_range_start > todayISO ? junte.date_range_start : todayISO;
  const end = junte.date_range_end;
  if (start > end) return [];
  const result: string[] = [];
  let cursor = start;
  let guard = 0;
  while (cursor <= end && guard < 370) {
    if (isDateSelectable(junte, cursor, todayISO)) {
      result.push(cursor);
    }
    cursor = addDaysISO(cursor, 1);
    guard += 1;
  }
  return result;
}

export function rankBestDates(summaries: DaySummary[]): DaySummary[] {
  return summaries
    .filter((s) => s.selectable && (s.availableVotes.length > 0 || s.maybeVotes.length > 0))
    .sort((a, b) => {
      if (a.meetsQuorum !== b.meetsQuorum) return a.meetsQuorum ? -1 : 1;
      if (a.missingVipCount !== b.missingVipCount) return a.missingVipCount - b.missingVipCount;
      const aClean = a.unavailableVotes.length === 0 ? 1 : 0;
      const bClean = b.unavailableVotes.length === 0 ? 1 : 0;
      if (bClean !== aClean) return bClean - aClean;
      const scoreA = a.availableVotes.length * 2 + a.maybeVotes.length - a.unavailableVotes.length * 4;
      const scoreB = b.availableVotes.length * 2 + b.maybeVotes.length - b.unavailableVotes.length * 4;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return a.date.localeCompare(b.date);
    });
}

