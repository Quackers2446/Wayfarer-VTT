CREATE TABLE account_sheet_shares (
 id TEXT PRIMARY KEY NOT NULL,
 owner_id TEXT NOT NULL REFERENCES account_workspaces(user_id) ON DELETE CASCADE,
 character_id TEXT NOT NULL,
 editors TEXT NOT NULL DEFAULT '[]',
 UNIQUE (owner_id, character_id)
);

CREATE TRIGGER account_remove_deleted_sheet_shares
AFTER UPDATE OF data ON account_workspaces
BEGIN
 DELETE FROM account_sheet_shares
 WHERE owner_id = NEW.user_id AND NOT EXISTS (
  SELECT 1 FROM json_each(NEW.data,'$.characters') AS character
  WHERE json_extract(character.value,'$.id') = account_sheet_shares.character_id
 );
END;
