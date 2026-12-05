export type AvatarTone = 'olive' | 'terracotta' | 'ochre' | 'slate' | 'plum' | 'pine';

export interface Profile {
  id: string;
  display_name: string;
  avatar_tone: AvatarTone;
  created_at: string;
  updated_at: string;
}

export interface Junte {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  time_hint: string;
  location_hint: string;
  invite_code: string | null;
  allow_member_share_invite: boolean;
  date_range_start: string; // YYYY-MM-DD
  date_range_end: string;   // YYYY-MM-DD
  allowed_weekdays: number[]; // 0=Dom .. 6=Sab
  red_on_any_unavailable: boolean;
  require_reason_on_unavailable: boolean;
  allow_double_click_reason: boolean;
  voting_locked: boolean;
  confirmed_date: string | null;
  confirmed_time: string | null;
  created_at: string;
  updated_at: string;
}

export interface JunteMember {
  junte_id: string;
  user_id: string;
  role: 'owner' | 'member';
  joined_at: string;
  profile: Pick<Profile, 'id' | 'display_name' | 'avatar_tone'>;
}

export type VoteStatus = 'available' | 'unavailable' | 'note';

export interface JunteVote {
  id: string;
  junte_id: string;
  user_id: string;
  vote_date: string; // YYYY-MM-DD
  status: VoteStatus;
  reason: string;
  created_at: string;
  updated_at: string;
}

export interface BringItemDraft {
  label: string;
  note: string;
}

export interface JunteBringItem {
  id: string;
  junte_id: string;
  label: string;
  note: string;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface JunteBringCheck {
  item_id: string;
  junte_id: string;
  user_id: string;
  checked_at: string;
}

export type ActivityAction =
  | 'created'
  | 'joined'
  | 'vote_available'
  | 'vote_unavailable'
  | 'vote_note'
  | 'vote_removed'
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

export interface JunteListItem extends Junte {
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
  | 'conflict'
  | 'blocked'
  | 'noted'
  | 'confirmed';

export interface DaySummary {
  date: string;
  selectable: boolean;
  visualState: DayVisualState;
  availableVotes: JunteVote[];
  unavailableVotes: JunteVote[];
  noteVotes: JunteVote[];
  myVote: JunteVote | null;
  reasons: Array<{ userId: string; status: VoteStatus; reason: string }>;
  availableRatio: number; // 0..1
  intensityLevel: 0 | 1 | 2 | 3;
}

export type CalendarClickMode = 'cycle' | 'available' | 'unavailable' | 'inspect';
