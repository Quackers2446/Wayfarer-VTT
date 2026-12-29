-- Rooms their host has closed to friends. No row means friends of anyone at the table can walk in from the Friends page.
CREATE TABLE private_rooms (
  room_id TEXT PRIMARY KEY NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX session_players_controller ON session_players(controller,last_seen);
