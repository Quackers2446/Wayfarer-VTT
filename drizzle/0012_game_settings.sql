CREATE TABLE game_settings (
  key TEXT PRIMARY KEY NOT NULL,
  enabled INTEGER NOT NULL CHECK (enabled IN (0, 1))
);

INSERT INTO game_settings (key, enabled) VALUES ('free-resurrection', 1);
