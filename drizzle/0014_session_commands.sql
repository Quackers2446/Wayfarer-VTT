ALTER TABLE `game_sessions` ADD `command_commit_token` text;
--> statement-breakpoint
CREATE TABLE `session_commands` (
  `session_id` text NOT NULL REFERENCES `game_sessions`(`id`) ON DELETE CASCADE,
  `controller` text NOT NULL,
  `command_id` text NOT NULL,
  `fingerprint` text NOT NULL,
  `result_revision` integer NOT NULL,
  `ack` text NOT NULL,
  `expires_at` integer NOT NULL,
  PRIMARY KEY (`session_id`, `controller`, `command_id`)
);
--> statement-breakpoint
CREATE INDEX `session_commands_expires` ON `session_commands` (`expires_at`);
