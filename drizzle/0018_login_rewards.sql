CREATE TABLE login_ledgers (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES account_users(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  commit_token TEXT
);
--> statement-breakpoint
-- One row for everything a claim paid: the inbox while uncollected, and the log of claims after.
CREATE TABLE login_rewards (
  user_id TEXT NOT NULL REFERENCES account_users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  collected_at INTEGER,
  character_id TEXT,
  receipt TEXT,
  commit_token TEXT,
  PRIMARY KEY (user_id, id)
);
--> statement-breakpoint
CREATE INDEX login_rewards_waiting ON login_rewards (user_id) WHERE collected_at IS NULL;
