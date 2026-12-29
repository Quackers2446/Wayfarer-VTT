CREATE TABLE account_friend_codes (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES account_users(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE
);
--> statement-breakpoint
-- One row per pair, low_id < high_id. accepted_at stays null while requested_by waits for an answer.
CREATE TABLE account_friends (
  low_id TEXT NOT NULL REFERENCES account_users(id) ON DELETE CASCADE,
  high_id TEXT NOT NULL REFERENCES account_users(id) ON DELETE CASCADE,
  requested_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  accepted_at INTEGER,
  PRIMARY KEY (low_id, high_id)
);
--> statement-breakpoint
CREATE INDEX account_friends_high ON account_friends(high_id);
--> statement-breakpoint
-- One finished One in a Dungeon run per account per day.
CREATE TABLE daily_word_results (
  user_id TEXT NOT NULL REFERENCES account_users(id) ON DELETE CASCADE,
  day INTEGER NOT NULL,
  hits TEXT NOT NULL,
  slain INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, day)
);
--> statement-breakpoint
-- Every finished run, signed in or not, one per player per day.
CREATE TABLE daily_word_scores (
  day INTEGER NOT NULL,
  player TEXT NOT NULL,
  slain INTEGER NOT NULL,
  hits TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (day, player)
);
--> statement-breakpoint
-- Running counts, so showing the crowd never means reading every run. Slot -1 counts scores, 0-6 the answers to each question.
CREATE TABLE daily_word_tally (
  day INTEGER NOT NULL,
  slot INTEGER NOT NULL,
  value TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, slot, value)
);
