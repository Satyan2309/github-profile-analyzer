const mysql = require("mysql2/promise");

let pool;

const getPool = () => {
  if (!pool) {
    const isSSL = process.env.NODE_ENV === "production" || process.env.DB_SSL === "true";
    pool = mysql.createPool({
      host: process.env.DB_HOST || "localhost",
      port: parseInt(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || "root",
      password: process.env.DB_PASSWORD || "",
      database: process.env.DB_NAME || "github_analyzer",
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      timezone: "+00:00",
      ssl: isSSL ? { rejectUnauthorized: false } : undefined,
    });
  }
  return pool;
};

const initializeDatabase = async () => {
  // First connect without DB to create it if needed
  try {
    const isSSL = process.env.NODE_ENV === "production" || process.env.DB_SSL === "true";
    const tempPool = mysql.createPool({
      host: process.env.DB_HOST || "localhost",
      port: parseInt(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || "root",
      password: process.env.DB_PASSWORD || "",
      ssl: isSSL ? { rejectUnauthorized: false } : undefined,
    });

    const dbName = process.env.DB_NAME || "github_analyzer";

    const conn = await tempPool.getConnection();
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
    conn.release();
    await tempPool.end();
  } catch (error) {
    console.log("ℹ️ Skipping database creation (this is perfectly normal for cloud databases like Aiven)");
  }

  // Now use the actual pool
  const db = getPool();

  await db.query(`
    CREATE TABLE IF NOT EXISTS github_profiles (
      id              INT AUTO_INCREMENT PRIMARY KEY,
      username        VARCHAR(100) NOT NULL UNIQUE,
      name            VARCHAR(255),
      bio             TEXT,
      avatar_url      VARCHAR(500),
      github_url      VARCHAR(500),
      blog            VARCHAR(500),
      company         VARCHAR(255),
      location        VARCHAR(255),
      email           VARCHAR(255),
      twitter_handle  VARCHAR(100),
      public_repos    INT DEFAULT 0,
      public_gists    INT DEFAULT 0,
      followers       INT DEFAULT 0,
      following       INT DEFAULT 0,
      github_created_at DATETIME,
      github_updated_at DATETIME,
      analyzed_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_username (username),
      INDEX idx_analyzed_at (analyzed_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS profile_insights (
      id                  INT AUTO_INCREMENT PRIMARY KEY,
      profile_id          INT NOT NULL,
      most_used_language  VARCHAR(100),
      top_languages       JSON,
      total_stars         INT DEFAULT 0,
      total_forks         INT DEFAULT 0,
      total_watchers      INT DEFAULT 0,
      total_open_issues   INT DEFAULT 0,
      avg_stars_per_repo  DECIMAL(8,2) DEFAULT 0.00,
      top_repos           JSON,
      has_website         TINYINT(1) DEFAULT 0,
      has_twitter         TINYINT(1) DEFAULT 0,
      account_age_days    INT DEFAULT 0,
      activity_score      DECIMAL(6,2) DEFAULT 0.00 COMMENT 'Score 0-100 based on followers, stars, repos',
      FOREIGN KEY (profile_id) REFERENCES github_profiles(id) ON DELETE CASCADE,
      INDEX idx_profile_id (profile_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  console.log("✅ Database & tables initialized");
};

module.exports = { getPool, initializeDatabase };
