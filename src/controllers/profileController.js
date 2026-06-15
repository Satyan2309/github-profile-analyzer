const { getPool } = require("../models/db");
const {
  fetchUserProfile,
  fetchUserRepos,
  computeRepoInsights,
  computeActivityScore,
  accountAgeDays,
} = require("../utils/githubService");

/* ─────────────────────────────────────────────
   POST /api/analyze/:username
   Fetch from GitHub, upsert into DB, return insights
───────────────────────────────────────────── */
const analyzeProfile = async (req, res) => {
  const { username } = req.params;

  if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/.test(username)) {
    return res.status(400).json({ success: false, message: "Invalid GitHub username format" });
  }

  try {
    const [ghProfile, repos] = await Promise.all([
      fetchUserProfile(username),
      fetchUserRepos(username),
    ]);

    const repoInsights = computeRepoInsights(repos);
    const activity_score = computeActivityScore(ghProfile, repoInsights);
    const account_age_days = accountAgeDays(ghProfile.created_at);

    const db = getPool();

    // Upsert main profile
    const [upsertResult] = await db.query(
      `INSERT INTO github_profiles
        (username, name, bio, avatar_url, github_url, blog, company, location, email,
         twitter_handle, public_repos, public_gists, followers, following,
         github_created_at, github_updated_at, analyzed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
         name = VALUES(name), bio = VALUES(bio), avatar_url = VALUES(avatar_url),
         blog = VALUES(blog), company = VALUES(company), location = VALUES(location),
         email = VALUES(email), twitter_handle = VALUES(twitter_handle),
         public_repos = VALUES(public_repos), public_gists = VALUES(public_gists),
         followers = VALUES(followers), following = VALUES(following),
         github_updated_at = VALUES(github_updated_at), analyzed_at = NOW()`,
      [
        ghProfile.login,
        ghProfile.name,
        ghProfile.bio,
        ghProfile.avatar_url,
        ghProfile.html_url,
        ghProfile.blog || null,
        ghProfile.company,
        ghProfile.location,
        ghProfile.email,
        ghProfile.twitter_username,
        ghProfile.public_repos,
        ghProfile.public_gists,
        ghProfile.followers,
        ghProfile.following,
        ghProfile.created_at ? new Date(ghProfile.created_at) : null,
        ghProfile.updated_at ? new Date(ghProfile.updated_at) : null,
      ]
    );

    // Get the profile id (insertId on insert, 0 on update)
    let profileId = upsertResult.insertId;
    if (!profileId) {
      const [[row]] = await db.query("SELECT id FROM github_profiles WHERE username = ?", [ghProfile.login]);
      profileId = row.id;
    }

    // Upsert insights (delete + insert to keep it simple with JSON cols)
    await db.query("DELETE FROM profile_insights WHERE profile_id = ?", [profileId]);
    await db.query(
      `INSERT INTO profile_insights
        (profile_id, most_used_language, top_languages, total_stars, total_forks,
         total_watchers, total_open_issues, avg_stars_per_repo, top_repos,
         has_website, has_twitter, account_age_days, activity_score)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        profileId,
        repoInsights.most_used_language,
        JSON.stringify(repoInsights.top_languages),
        repoInsights.total_stars,
        repoInsights.total_forks,
        repoInsights.total_watchers,
        repoInsights.total_open_issues,
        repoInsights.avg_stars_per_repo,
        JSON.stringify(repoInsights.top_repos),
        ghProfile.blog ? 1 : 0,
        ghProfile.twitter_username ? 1 : 0,
        account_age_days,
        activity_score,
      ]
    );

    return res.status(200).json({
      success: true,
      message: `Profile '${ghProfile.login}' analyzed and stored successfully`,
      data: buildResponse(ghProfile, repoInsights, { activity_score, account_age_days }),
    });
  } catch (err) {
    const status = err.statusCode || 500;
    return res.status(status).json({ success: false, message: err.message });
  }
};

/* ─────────────────────────────────────────────
   GET /api/profiles
   Return all stored profiles with summary
───────────────────────────────────────────── */
const getAllProfiles = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const offset = (page - 1) * limit;
    const sort = ["followers", "public_repos", "analyzed_at", "activity_score"].includes(req.query.sort)
      ? req.query.sort
      : "analyzed_at";
    const order = req.query.order === "asc" ? "ASC" : "DESC";

    const db = getPool();

    const [[{ total }]] = await db.query("SELECT COUNT(*) AS total FROM github_profiles");

    const [rows] = await db.query(
      `SELECT
         p.id, p.username, p.name, p.avatar_url, p.github_url, p.location,
         p.public_repos, p.followers, p.following, p.analyzed_at,
         i.most_used_language, i.total_stars, i.activity_score
       FROM github_profiles p
       LEFT JOIN profile_insights i ON i.profile_id = p.id
       ORDER BY ${sort === "activity_score" ? "i.activity_score" : "p." + sort} ${order}
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );

    return res.status(200).json({
      success: true,
      pagination: { total, page, limit, total_pages: Math.ceil(total / limit) },
      data: rows,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/* ─────────────────────────────────────────────
   GET /api/profiles/:username
   Return full stored profile + insights for one user
───────────────────────────────────────────── */
const getProfile = async (req, res) => {
  const { username } = req.params;
  try {
    const db = getPool();
    const [[profile]] = await db.query(
      `SELECT
         p.*,
         i.most_used_language, i.top_languages, i.total_stars, i.total_forks,
         i.total_watchers, i.total_open_issues, i.avg_stars_per_repo, i.top_repos,
         i.has_website, i.has_twitter, i.account_age_days, i.activity_score
       FROM github_profiles p
       LEFT JOIN profile_insights i ON i.profile_id = p.id
       WHERE p.username = ?`,
      [username]
    );

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: `Profile '${username}' not found in database. Use POST /api/analyze/${username} to fetch and store it.`,
      });
    }

    // Parse JSON fields stored as strings
    if (typeof profile.top_languages === "string") profile.top_languages = JSON.parse(profile.top_languages);
    if (typeof profile.top_repos === "string") profile.top_repos = JSON.parse(profile.top_repos);

    return res.status(200).json({ success: true, data: profile });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/* ─────────────────────────────────────────────
   DELETE /api/profiles/:username
   Remove a profile from the database
───────────────────────────────────────────── */
const deleteProfile = async (req, res) => {
  const { username } = req.params;
  try {
    const db = getPool();
    const [result] = await db.query("DELETE FROM github_profiles WHERE username = ?", [username]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: `Profile '${username}' not found` });
    }
    return res.status(200).json({ success: true, message: `Profile '${username}' deleted successfully` });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/* ─────────────────────────────────────────────
   GET /api/profiles/search?q=keyword
   Search stored profiles by username or name
───────────────────────────────────────────── */
const searchProfiles = async (req, res) => {
  const q = (req.query.q || "").trim();
  if (!q) return res.status(400).json({ success: false, message: "Query param 'q' is required" });

  try {
    const db = getPool();
    const [rows] = await db.query(
      `SELECT p.id, p.username, p.name, p.avatar_url, p.location,
              p.public_repos, p.followers, i.activity_score, i.most_used_language
       FROM github_profiles p
       LEFT JOIN profile_insights i ON i.profile_id = p.id
       WHERE p.username LIKE ? OR p.name LIKE ?
       LIMIT 20`,
      [`%${q}%`, `%${q}%`]
    );
    return res.status(200).json({ success: true, count: rows.length, data: rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/* ─────────────────────────────────────────────
   GET /api/stats
   Aggregate stats across all stored profiles
───────────────────────────────────────────── */
const getStats = async (req, res) => {
  try {
    const db = getPool();
    const [[stats]] = await db.query(
      `SELECT
         COUNT(*) AS total_profiles_analyzed,
         SUM(p.followers) AS total_followers_tracked,
         SUM(p.public_repos) AS total_repos_tracked,
         AVG(i.activity_score) AS avg_activity_score,
         MAX(i.total_stars) AS highest_star_count,
         MAX(p.followers) AS highest_follower_count
       FROM github_profiles p
       LEFT JOIN profile_insights i ON i.profile_id = p.id`
    );

    const [topByStars] = await db.query(
      `SELECT p.username, p.name, p.avatar_url, i.total_stars, i.activity_score
       FROM github_profiles p LEFT JOIN profile_insights i ON i.profile_id = p.id
       ORDER BY i.total_stars DESC LIMIT 5`
    );

    const [langDistrib] = await db.query(
      `SELECT most_used_language AS language, COUNT(*) AS count
       FROM profile_insights
       WHERE most_used_language IS NOT NULL
       GROUP BY most_used_language ORDER BY count DESC LIMIT 10`
    );

    return res.status(200).json({
      success: true,
      data: {
        overview: {
          ...stats,
          avg_activity_score: stats.avg_activity_score
            ? parseFloat(parseFloat(stats.avg_activity_score).toFixed(2))
            : 0,
        },
        top_profiles_by_stars: topByStars,
        language_distribution: langDistrib,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// Helper to build a clean response object
const buildResponse = (profile, repoInsights, computed) => ({
  username: profile.login,
  name: profile.name,
  bio: profile.bio,
  avatar_url: profile.avatar_url,
  github_url: profile.html_url,
  blog: profile.blog,
  company: profile.company,
  location: profile.location,
  email: profile.email,
  twitter_handle: profile.twitter_username,
  stats: {
    public_repos: profile.public_repos,
    public_gists: profile.public_gists,
    followers: profile.followers,
    following: profile.following,
  },
  insights: {
    ...repoInsights,
    has_website: !!profile.blog,
    has_twitter: !!profile.twitter_username,
    account_age_days: computed.account_age_days,
    activity_score: computed.activity_score,
  },
  github_created_at: profile.created_at,
  github_updated_at: profile.updated_at,
});

module.exports = { analyzeProfile, getAllProfiles, getProfile, deleteProfile, searchProfiles, getStats };
