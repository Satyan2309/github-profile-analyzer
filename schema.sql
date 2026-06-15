-- ============================================================
--  GitHub Profile Analyzer — Database Schema
--  Compatible with MySQL 8.0+
-- ============================================================

CREATE DATABASE IF NOT EXISTS `github_analyzer`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `github_analyzer`;

-- ── Table: github_profiles ───────────────────────────────────
--  Stores core public profile data fetched from GitHub API
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `github_profiles` (
  `id`                INT            AUTO_INCREMENT PRIMARY KEY,
  `username`          VARCHAR(100)   NOT NULL UNIQUE          COMMENT 'GitHub login (unique)',
  `name`              VARCHAR(255)                            COMMENT 'Display name',
  `bio`               TEXT                                    COMMENT 'Profile bio',
  `avatar_url`        VARCHAR(500)                            COMMENT 'Profile picture URL',
  `github_url`        VARCHAR(500)                            COMMENT 'https://github.com/<login>',
  `blog`              VARCHAR(500)                            COMMENT 'Personal website / blog',
  `company`           VARCHAR(255)                            COMMENT 'Company (self-reported)',
  `location`          VARCHAR(255)                            COMMENT 'Location (self-reported)',
  `email`             VARCHAR(255)                            COMMENT 'Public email (if set)',
  `twitter_handle`    VARCHAR(100)                            COMMENT 'Twitter/X username (if set)',
  `public_repos`      INT            DEFAULT 0                COMMENT 'Total public repositories',
  `public_gists`      INT            DEFAULT 0                COMMENT 'Total public gists',
  `followers`         INT            DEFAULT 0                COMMENT 'GitHub followers count',
  `following`         INT            DEFAULT 0                COMMENT 'GitHub following count',
  `github_created_at` DATETIME                               COMMENT 'When the GitHub account was created',
  `github_updated_at` DATETIME                               COMMENT 'When the GitHub profile was last updated',
  `analyzed_at`       DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Last time we ran analysis',
  `updated_at`        DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  INDEX `idx_username`    (`username`),
  INDEX `idx_analyzed_at` (`analyzed_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ── Table: profile_insights ──────────────────────────────────
--  Derived insights computed from repo data + profile metrics
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `profile_insights` (
  `id`                  INT            AUTO_INCREMENT PRIMARY KEY,
  `profile_id`          INT            NOT NULL                COMMENT 'FK → github_profiles.id',
  `most_used_language`  VARCHAR(100)                          COMMENT 'Most frequent primary language across repos',
  `top_languages`       JSON                                  COMMENT '[{"language":"Python","repo_count":12}, ...]',
  `total_stars`         INT            DEFAULT 0              COMMENT 'Sum of stargazers_count across all owned repos',
  `total_forks`         INT            DEFAULT 0              COMMENT 'Sum of forks_count across all owned repos',
  `total_watchers`      INT            DEFAULT 0              COMMENT 'Sum of watchers_count across all owned repos',
  `total_open_issues`   INT            DEFAULT 0              COMMENT 'Sum of open_issues_count across all owned repos',
  `avg_stars_per_repo`  DECIMAL(8,2)   DEFAULT 0.00           COMMENT 'Average stars per non-forked repo',
  `top_repos`           JSON                                  COMMENT 'Top 5 repos by star count (name, url, stars, forks, language)',
  `has_website`         TINYINT(1)     DEFAULT 0              COMMENT '1 if blog/website field is filled',
  `has_twitter`         TINYINT(1)     DEFAULT 0              COMMENT '1 if twitter_username is filled',
  `account_age_days`    INT            DEFAULT 0              COMMENT 'Days since GitHub account creation',
  `activity_score`      DECIMAL(6,2)   DEFAULT 0.00           COMMENT 'Composite score 0-100: followers + stars + repos + forks + bio + blog',

  FOREIGN KEY (`profile_id`) REFERENCES `github_profiles`(`id`) ON DELETE CASCADE,
  INDEX `idx_profile_id` (`profile_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
