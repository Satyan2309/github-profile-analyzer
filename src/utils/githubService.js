const axios = require("axios");

const githubAxios = axios.create({
  baseURL: "https://api.github.com",
  headers: {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    ...(process.env.GITHUB_TOKEN && {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
    }),
  },
  timeout: 10000,
});

/**
 * Fetch public user profile from GitHub
 */
const fetchUserProfile = async (username) => {
  try {
    const { data } = await githubAxios.get(`/users/${username}`);
    return data;
  } catch (err) {
    if (err.response?.status === 404) {
      const error = new Error(`GitHub user '${username}' not found`);
      error.statusCode = 404;
      throw error;
    }
    if (err.response?.status === 403) {
      const error = new Error("GitHub API rate limit exceeded. Set a GITHUB_TOKEN in .env to increase the limit.");
      error.statusCode = 429;
      throw error;
    }
    throw new Error(`GitHub API error: ${err.message}`);
  }
};

/**
 * Fetch public repos of a user (up to 100)
 */
const fetchUserRepos = async (username) => {
  try {
    const { data } = await githubAxios.get(`/users/${username}/repos`, {
      params: { per_page: 100, sort: "updated", type: "owner" },
    });
    return data;
  } catch (err) {
    console.warn(`Could not fetch repos for ${username}: ${err.message}`);
    return [];
  }
};

/**
 * Compute derived insights from repos array
 */
const computeRepoInsights = (repos) => {
  if (!repos.length) {
    return {
      most_used_language: null,
      top_languages: [],
      total_stars: 0,
      total_forks: 0,
      total_watchers: 0,
      total_open_issues: 0,
      avg_stars_per_repo: 0,
      top_repos: [],
    };
  }

  // Language frequency map
  const langMap = {};
  repos.forEach((r) => {
    if (r.language) langMap[r.language] = (langMap[r.language] || 0) + 1;
  });
  const sortedLangs = Object.entries(langMap)
    .sort((a, b) => b[1] - a[1])
    .map(([lang, count]) => ({ language: lang, repo_count: count }));

  const total_stars = repos.reduce((s, r) => s + (r.stargazers_count || 0), 0);
  const total_forks = repos.reduce((s, r) => s + (r.forks_count || 0), 0);
  const total_watchers = repos.reduce((s, r) => s + (r.watchers_count || 0), 0);
  const total_open_issues = repos.reduce((s, r) => s + (r.open_issues_count || 0), 0);
  const nonForkRepos = repos.filter((r) => !r.fork);
  const avg_stars_per_repo =
    nonForkRepos.length > 0
      ? parseFloat((total_stars / nonForkRepos.length).toFixed(2))
      : 0;

  // Top 5 repos by stars
  const top_repos = repos
    .filter((r) => !r.fork)
    .sort((a, b) => b.stargazers_count - a.stargazers_count)
    .slice(0, 5)
    .map((r) => ({
      name: r.name,
      description: r.description,
      url: r.html_url,
      stars: r.stargazers_count,
      forks: r.forks_count,
      language: r.language,
    }));

  return {
    most_used_language: sortedLangs[0]?.language || null,
    top_languages: sortedLangs.slice(0, 5),
    total_stars,
    total_forks,
    total_watchers,
    total_open_issues,
    avg_stars_per_repo,
    top_repos,
  };
};

/**
 * Compute an activity score (0–100) based on public metrics
 */
const computeActivityScore = (profile, repoInsights) => {
  const followerScore = Math.min(profile.followers / 10, 30);   // max 30
  const starScore = Math.min(repoInsights.total_stars / 5, 30); // max 30
  const repoScore = Math.min(profile.public_repos / 2, 20);     // max 20
  const forkScore = Math.min(repoInsights.total_forks / 5, 10); // max 10
  const bioScore = profile.bio ? 5 : 0;                          // max 5
  const blogScore = profile.blog ? 5 : 0;                        // max 5

  return parseFloat(
    Math.min(followerScore + starScore + repoScore + forkScore + bioScore + blogScore, 100).toFixed(2)
  );
};

/**
 * How many days old the GitHub account is
 */
const accountAgeDays = (createdAt) => {
  if (!createdAt) return 0;
  const diffMs = Date.now() - new Date(createdAt).getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
};

module.exports = {
  fetchUserProfile,
  fetchUserRepos,
  computeRepoInsights,
  computeActivityScore,
  accountAgeDays,
};
