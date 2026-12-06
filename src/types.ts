export type AvatarTone = 'olive' | 'terracotta' | 'ochre' | 'slate' | 'plum' | 'pine';
export type TimeMode = 'full_day' | 'slots';
export type TimeSlot = 'full_day' | 'morning' | 'afternoon' | 'night';
export type QuorumMode = 'strict' | 'percentage' | 'min_count';

export interface Profile {
  id: string;
  display_name: string;
  avatar_tone: AvatarTone;
  is_guest?: boolean;
  created_at: string;
  updated_at: string;
}

export interface Fechaya {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  time_hint: string;
  location_hint: string;
  location_address: string;
  location_url: string;
  photos_url: string;
  bring_title: string;
  bring_everyone_title: string;
  invite_code: string | null;
  allow_member_share_invite: boolean;
  allow_member_bring_items: boolean;
  date_range_start: string; // YYYY-MM-DD
  date_range_end: string;   // YYYY-MM-DD
  allowed_weekdays: number[]; // 0=Dom .. 6=Sab
  red_on_any_unavailable: boolean;
  require_reason_on_unavailable: boolean;
  allow_double_click_reason: boolean;
  voting_locked: boolean;
  time_mode: TimeMode;
  quorum_mode: QuorumMode;
  quorum_value: number;
  voting_deadline: string | null;
  confirmed_date: string | null;
  confirmed_time: string | null;
  confirmed_note: string;
  /** Hora de inicio local del lugar (HH:MM). Null en juntes anteriores a la ronda 17. */
  starts_at?: string | null;
  /** Hora de fin local; si es menor que starts_at, termina al día siguiente. */
  ends_at?: string | null;
  /** Zona IANA del lugar; null = sin zona, nunca se inventan equivalencias. */
  place_timezone?: string | null;
  place_label?: string | null;
  created_at: string;
  updated_at: string;
}

/** Momento intermedio del junte: título + hora + nota. No es una franja de voto. */
export interface JunteMoment {
  id: string;
  junte_id: string;
  created_by: string;
  title: string;
  at_time: string; // HH:MM[:SS]
  note: string;
  created_at: string;
  updated_at: string;
}

export interface JuntePublicSchedule {
  starts_at: string | null;
  ends_at: string | null;
  place_timezone: string | null;
  place_label: string | null;
  moments: Array<Pick<JunteMoment, 'id' | 'title' | 'at_time' | 'note' | 'created_by'>>;
}

export interface JunteMember {
  junte_id: string;
  user_id: string;
  role: 'owner' | 'member';
  is_required: boolean;
  joined_at: string;
  profile: Pick<Profile, 'id' | 'display_name' | 'avatar_tone'>;
}

export type VoteStatus = 'available' | 'maybe' | 'unavailable' | 'note';

export interface JunteVote {
  id: string;
  junte_id: string;
  user_id: string;
  vote_date: string; // YYYY-MM-DD
  time_slot: TimeSlot;
  status: VoteStatus;
  reason: string;
  emoji?: string;
  created_at: string;
  updated_at: string;
}

export interface BringItemDraft {
  label: string;
  note: string;
  quantity?: string;
  item_type?: BringItemType;
  max_claims?: number;
  estimated_cents?: number | null;
  estimated_currency?: ExpenseCurrency;
}

export type BringItemType = 'everyone' | 'shared';

export interface JunteBringItem {
  id: string;
  junte_id: string;
  label: string;
  note: string;
  quantity: string;
  item_type: BringItemType;
  max_claims: number;
  estimated_cents: number | null;
  estimated_currency: ExpenseCurrency;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface JunteBringCheck {
  item_id: string;
  junte_id: string;
  user_id: string;
  claim_note: string;
  checked_at: string;
}

export interface JunteExpenseSettlement {
  id: string;
  junte_id: string;
  from_user_id: string;
  to_user_id: string;
  amount_cents: number;
  currency: ExpenseCurrency;
  paid_by_actor: string | null;
  created_at: string;
}

export interface OnlineMember {
  user_id: string;
  display_name: string;
  avatar_tone: AvatarTone;
}

export type RsvpStatus = 'going' | 'late' | 'not_going';

export interface JunteRsvp {
  junte_id: string;
  user_id: string;
  status: RsvpStatus;
  eta_note: string;
  updated_at: string;
}

export interface JuntePoll {
  id: string;
  junte_id: string;
  question: string;
  allow_multiple: boolean;
  is_closed: boolean;
  created_by: string | null;
  created_at: string;
}

export interface JuntePollOption {
  id: string;
  poll_id: string;
  junte_id: string;
  label: string;
  sort_order: number;
}

export interface JuntePollVote {
  poll_id: string;
  option_id: string;
  junte_id: string;
  user_id: string;
  created_at: string;
}

export type ExpenseCurrency = 'BOB' | 'USD' | 'ARS' | 'CLP' | 'PEN' | 'MXN' | 'EUR';

export interface JunteExpense {
  id: string;
  junte_id: string;
  paid_by: string;
  title: string;
  amount_cents: number;
  currency: ExpenseCurrency;
  split_between: string[];
  created_at: string;
}

export interface JunteTask {
  id: string;
  junte_id: string;
  title: string;
  assignee_id: string | null;
  is_done: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface JunteNote {
  id: string;
  junte_id: string;
  author_id: string | null;
  body: string;
  is_pinned: boolean;
  created_at: string;
}

export type ActivityAction =
  | 'created'
  | 'joined'
  | 'vote_available'
  | 'vote_maybe'
  | 'vote_unavailable'
  | 'vote_note'
  | 'vote_removed'
  | 'vote_bulk'
  | 'confirmed_date'
  | 'cleared_confirmed_date'
  | 'settings_updated'
  | 'invite_rotated'
  | 'member_removed';

export interface JunteActivity {
  id: number;
  junte_id: string;
  actor_id: string | null;
  actor_name: string;
  action: ActivityAction;
  target_date: string | null;
  detail: string;
  created_at: string;
}

export interface JuntePreview {
  id: string;
  title: string;
  description: string;
  time_hint: string;
  location_hint: string;
  owner_name: string;
  member_count: number;
  already_member: boolean;
  voting_locked: boolean;
  confirmed_date: string | null;
  confirmed_time: string | null;
  date_range_start: string;
  date_range_end: string;
}

export interface JunteListItem extends Fechaya {
  member_count: number;
  voted_member_count: number;
  top_date: string | null;
  top_date_available: number;
  top_date_unavailable: number;
  my_role: 'owner' | 'member';
  owner_name: string;
}

export type SupportCategory = 'soporte' | 'arco' | 'bug' | 'sugerencia';

export type DayVisualState =
  | 'disabled'
  | 'empty'
  | 'available'
  | 'maybe'
  | 'conflict'
  | 'blocked'
  | 'noted'
  | 'confirmed';

export interface DaySummary {
  date: string;
  selectable: boolean;
  visualState: DayVisualState;
  availableVotes: JunteVote[];
  maybeVotes: JunteVote[];
  unavailableVotes: JunteVote[];
  noteVotes: JunteVote[];
  myVote: JunteVote | null;
  reasons: Array<{ userId: string; status: VoteStatus; reason: string; emoji?: string }>;
  availableRatio: number; // 0..1
  intensityLevel: 0 | 1 | 2 | 3;
  meetsQuorum: boolean;
  missingVipCount: number;
}

export type CalendarClickMode = 'cycle' | 'available' | 'maybe' | 'unavailable' | 'inspect';
