CREATE TABLE character_purses (
  user_id TEXT NOT NULL REFERENCES account_users(id) ON DELETE CASCADE,
  character_id TEXT NOT NULL,
  gold_cp INTEGER NOT NULL DEFAULT 0 CHECK (gold_cp >= 0),
  revision INTEGER NOT NULL DEFAULT 0,
  workspace_revision INTEGER NOT NULL DEFAULT -1,
  commit_token TEXT,
  PRIMARY KEY (user_id, character_id)
);
CREATE TABLE shop_receipts (
  user_id TEXT NOT NULL REFERENCES account_users(id) ON DELETE CASCADE,
  receipt_id TEXT NOT NULL,
  character_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, receipt_id)
);
-- A receipt is written only after the purse and the account library both moved.
-- If either compare-and-swap missed, this aborts the whole batch.
CREATE TRIGGER shop_receipts_commit
BEFORE INSERT ON shop_receipts
FOR EACH ROW
BEGIN
  SELECT RAISE(ABORT, 'The purchase could not be committed.')
  WHERE (SELECT commit_token FROM character_purses WHERE user_id = NEW.user_id AND character_id = NEW.character_id) IS NOT NEW.receipt_id
     OR (SELECT workspace_revision FROM character_purses WHERE user_id = NEW.user_id AND character_id = NEW.character_id) IS NOT json_extract(NEW.payload, '$.workspaceRevision')
     OR (SELECT revision FROM character_purses WHERE user_id = NEW.user_id AND character_id = NEW.character_id) IS NOT json_extract(NEW.payload, '$.revision')
     OR (SELECT gold_cp FROM character_purses WHERE user_id = NEW.user_id AND character_id = NEW.character_id) IS NOT json_extract(NEW.payload, '$.goldCp')
     OR (SELECT revision FROM account_workspaces WHERE user_id = NEW.user_id) IS NOT json_extract(NEW.payload, '$.workspaceRevision');
END;
