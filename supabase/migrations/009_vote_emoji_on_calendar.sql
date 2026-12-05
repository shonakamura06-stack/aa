-- 009: Add optional emoji tag per calendar vote/reason so days display clean visual badges
-- Applied live to Supabase project bwlrhifpfmknkpeyjypa as vote_emoji_on_calendar

ALTER TABLE public.junte_votes
  ADD COLUMN IF NOT EXISTS emoji text NOT NULL DEFAULT ''
    CHECK (char_length(emoji) <= 16);
