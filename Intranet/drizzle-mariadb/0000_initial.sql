CREATE TABLE `roles` (
  `id` varchar(36) NOT NULL,
  `name` varchar(191) NOT NULL,
  `description` text,
  `is_system` boolean NOT NULL DEFAULT false,
  CONSTRAINT `roles_id` PRIMARY KEY(`id`),
  CONSTRAINT `roles_name_uq` UNIQUE(`name`)
) ENGINE=InnoDB;--> statement-breakpoint
CREATE TABLE `pages` (
  `id` varchar(36) NOT NULL,
  `slug` varchar(191) NOT NULL,
  `title` varchar(191) NOT NULL,
  `description` text,
  `is_published` boolean NOT NULL DEFAULT true,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `pages_id` PRIMARY KEY(`id`),
  CONSTRAINT `pages_slug_uq` UNIQUE(`slug`)
) ENGINE=InnoDB;--> statement-breakpoint
CREATE TABLE `users` (
  `id` varchar(36) NOT NULL,
  `email` varchar(320) NOT NULL,
  `display_name` varchar(191) NOT NULL,
  `password_hash` text NOT NULL,
  `status` enum('active','disabled') NOT NULL DEFAULT 'active',
  `role_id` varchar(36) NOT NULL,
  `mfa_required` boolean NOT NULL DEFAULT false,
  `mfa_secret_encrypted` text,
  `password_changed_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `users_id` PRIMARY KEY(`id`),
  CONSTRAINT `users_email_uq` UNIQUE(`email`),
  CONSTRAINT `users_role_id_roles_id_fk` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`)
) ENGINE=InnoDB;--> statement-breakpoint
CREATE INDEX `users_role_idx` ON `users` (`role_id`);--> statement-breakpoint
CREATE TABLE `permissions` (
  `id` varchar(36) NOT NULL,
  `role_id` varchar(36) NOT NULL,
  `page_id` varchar(36) NOT NULL,
  `can_view` boolean NOT NULL DEFAULT false,
  `can_edit` boolean NOT NULL DEFAULT false,
  `can_admin` boolean NOT NULL DEFAULT false,
  CONSTRAINT `permissions_id` PRIMARY KEY(`id`),
  CONSTRAINT `permissions_role_page_uq` UNIQUE(`role_id`,`page_id`),
  CONSTRAINT `permissions_role_id_roles_id_fk` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE CASCADE,
  CONSTRAINT `permissions_page_id_pages_id_fk` FOREIGN KEY (`page_id`) REFERENCES `pages`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;--> statement-breakpoint
CREATE TABLE `content_blocks` (
  `id` varchar(36) NOT NULL,
  `page_id` varchar(36) NOT NULL,
  `type` enum('link','text','notice') NOT NULL,
  `title` varchar(191) NOT NULL,
  `body` text,
  `url` text,
  `position` int NOT NULL DEFAULT 0,
  `created_by` varchar(36) NOT NULL,
  `updated_by` varchar(36) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `content_blocks_id` PRIMARY KEY(`id`),
  CONSTRAINT `content_blocks_page_id_pages_id_fk` FOREIGN KEY (`page_id`) REFERENCES `pages`(`id`) ON DELETE CASCADE,
  CONSTRAINT `content_blocks_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`),
  CONSTRAINT `content_blocks_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`)
) ENGINE=InnoDB;--> statement-breakpoint
CREATE INDEX `content_blocks_page_position_idx` ON `content_blocks` (`page_id`,`position`);--> statement-breakpoint
CREATE TABLE `sessions` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `token_hash` varchar(64) NOT NULL,
  `csrf_hash` varchar(64) NOT NULL,
  `ip_hash` varchar(64),
  `user_agent` varchar(500),
  `expires_at` timestamp NOT NULL,
  `revoked_at` timestamp NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_seen_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `sessions_id` PRIMARY KEY(`id`),
  CONSTRAINT `sessions_token_uq` UNIQUE(`token_hash`),
  CONSTRAINT `sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `audit_logs` (
  `id` varchar(36) NOT NULL,
  `occurred_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `actor_user_id` varchar(36),
  `event_type` varchar(191) NOT NULL,
  `target_type` varchar(191),
  `target_id` varchar(191),
  `success` boolean NOT NULL,
  `ip_hash` varchar(64),
  `user_agent` varchar(500),
  `metadata` json NOT NULL,
  CONSTRAINT `audit_logs_id` PRIMARY KEY(`id`),
  CONSTRAINT `audit_logs_actor_user_id_users_id_fk` FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`)
) ENGINE=InnoDB;--> statement-breakpoint
CREATE INDEX `audit_logs_time_idx` ON `audit_logs` (`occurred_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_actor_idx` ON `audit_logs` (`actor_user_id`);--> statement-breakpoint
CREATE TABLE `login_attempts` (
  `key_hash` varchar(64) NOT NULL,
  `attempts` int NOT NULL DEFAULT 0,
  `window_started_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `blocked_until` timestamp NULL,
  CONSTRAINT `login_attempts_key_hash` PRIMARY KEY(`key_hash`)
) ENGINE=InnoDB;
