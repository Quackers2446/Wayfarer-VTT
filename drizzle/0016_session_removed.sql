CREATE TABLE `session_removed` (
  `session_id` text NOT NULL REFERENCES `game_sessions`(`id`) ON DELETE CASCADE,
  `controller` text NOT NULL,
  `removed_at` integer NOT NULL,
  PRIMARY KEY (`session_id`, `controller`)
);
