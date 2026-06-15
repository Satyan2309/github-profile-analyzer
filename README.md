# GitHub Profile Analyzer API

A production-ready Node.js + Express backend that fetches GitHub user profiles via the GitHub Public API, computes meaningful insights from their repositories, and stores everything in a MySQL database.

**🚀 Live API Endpoint:** [https://github-profile-analyzer-qtix.onrender.com](https://github-profile-analyzer-qtix.onrender.com)  
_(Deployed on Render with a managed Aiven MySQL database)_

---

## Features

- **Analyze any GitHub user** — fetches profile + up to 100 public repos in parallel
- **Rich insights stored per profile:**
  - Public repo/gist/follower/following counts
  - Most-used programming language + top-5 language breakdown
  - Total stars, forks, watchers, and open issues across all repos
  - Average stars per non-forked repo
  - Top 5 repos by star count
  - Account age in days
  - **Activity Score (0–100)** — composite metric across followers, stars, repos, forks, and profile completeness
- **Upsert on re-analyze** — re-running analysis on the same user refreshes their data
- **Pagination + sorting** on the profiles list endpoint
- **Search** stored profiles by username or display name
- **Aggregate stats** across all analyzed profiles
- Rate limiting, Helmet security headers, CORS enabled

---

## Tech Stack

| Layer     | Technology                       |
| --------- | -------------------------------- |
| Runtime   | Node.js 18+                      |
| Framework | Express.js                       |
| Database  | MySQL 8.0+                       |
| ORM/DB    | mysql2 (Promise API)             |
| HTTP      | Axios                            |
| Security  | Helmet, express-rate-limit, CORS |

---

## Prerequisites

- Node.js ≥ 18
- MySQL 8.0+
- (Optional) GitHub Personal Access Token — increases rate limit from 60 → 5000 req/hr

---

## Setup Instructions

### 1. Clone the repository

```bash
git clone https://github.com/Satyan2309/github-profile-analyzer.git
cd github-profile-analyzer
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

```bash
cp .env.example .env
```

Edit `.env`:

```env
PORT=3000
NODE_ENV=development

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=github_analyzer
DB_SSL=false

# Optional but highly recommended
GITHUB_TOKEN=ghp_xxxxxxxxxxxxxxxxxxxx
```

### 4. Start MySQL/Database

If running locally, make sure MySQL is running. The app will **auto-create the database and tables** on first startup securely. If you are using a cloud database (like Aiven), set `DB_SSL=true`.

```bash
# macOS (Homebrew)
brew services start mysql

# Linux
sudo systemctl start mysql
```

### 5. Run the server

```bash
# Development
npm run dev

# Production
npm start
```

The server starts at **http://localhost:3000**

---

## API Reference

### Base URL

**Live (Render):**

```
https://github-profile-analyzer-qtix.onrender.com
```

**Local fallback:**

```
http://localhost:3000
```

---

### `GET /`

Returns API info and all available endpoints.

---

### `POST /api/analyze/:username`

Fetches the GitHub profile + repos for `username`, computes insights, and upserts into MySQL.

**Example:**

```bash
curl -X POST http://localhost:3000/api/analyze/torvalds
```

**Response:**

```json
{
  "success": true,
  "message": "Profile 'torvalds' analyzed and stored successfully",
  "data": {
    "username": "torvalds",
    "name": "Linus Torvalds",
    "stats": { "public_repos": 8, "followers": 230000, ... },
    "insights": {
      "most_used_language": "C",
      "top_languages": [{"language": "C", "repo_count": 4}, ...],
      "total_stars": 18000,
      "total_forks": 3200,
      "activity_score": 97.5,
      "account_age_days": 5200,
      "top_repos": [...]
    }
  }
}
```

---

### `GET /api/profiles`

Returns all stored profiles (paginated).

**Query params:**

| Param   | Default       | Options                                                      |
| ------- | ------------- | ------------------------------------------------------------ |
| `page`  | `1`           | Any positive integer                                         |
| `limit` | `20`          | 1–100                                                        |
| `sort`  | `analyzed_at` | `followers`, `public_repos`, `analyzed_at`, `activity_score` |
| `order` | `desc`        | `asc`, `desc`                                                |

**Example:**

```bash
curl "http://localhost:3000/api/profiles?sort=activity_score&limit=5"
```

---

### `GET /api/profiles/:username`

Returns full stored profile + insights for a single user.

```bash
curl http://localhost:3000/api/profiles/torvalds
```

---

### `GET /api/profiles/search?q=keyword`

Search stored profiles by username or display name.

```bash
curl "http://localhost:3000/api/profiles/search?q=linus"
```

---

### `DELETE /api/profiles/:username`

Removes a profile and its insights from the database.

```bash
curl -X DELETE http://localhost:3000/api/profiles/torvalds
```

---

### `GET /api/stats`

Returns aggregate stats across all stored profiles.

```bash
curl http://localhost:3000/api/stats
```

**Response includes:**

- Total profiles analyzed
- Total followers/repos tracked
- Average activity score
- Top 5 profiles by stars
- Language distribution (top 10)

---

## Database Schema

Two tables are auto-created on startup:

### `github_profiles`

Core public profile data (username, bio, location, follower/repo counts, etc.)

### `profile_insights`

Derived insights linked to a profile (language breakdown, star totals, top repos, activity score, account age).

See [`docs/schema.sql`](docs/schema.sql) for the full annotated schema.

---

## Activity Score Formula

A composite score between 0 and 100:

| Factor           | Max Points |
| ---------------- | ---------- |
| Followers ÷ 10   | 30         |
| Total Stars ÷ 5  | 30         |
| Public Repos ÷ 2 | 20         |
| Total Forks ÷ 5  | 10         |
| Has Bio          | 5          |
| Has Website      | 5          |

---

## Postman Collection

Import [`docs/postman_collection.json`](docs/postman_collection.json) into Postman.

Set the `base_url` collection variable to your deployed API URL for instant testing.

---

## Deployment

### Railway / Render / Fly.io (recommended for beginners)

1. Push the repo to GitHub
2. Connect to Railway/Render and add a MySQL plugin
3. Set all environment variables from `.env.example`
4. Deploy — the app auto-creates tables on boot

### Environment variables needed in production

```
PORT, DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, GITHUB_TOKEN
```

---

## Project Structure

```
github-profile-analyzer/
├── src/
│   ├── index.js                  # Express app + startup
│   ├── routes/
│   │   └── profileRoutes.js      # All route definitions
│   ├── controllers/
│   │   └── profileController.js  # Business logic for each endpoint
│   ├── models/
│   │   └── db.js                 # MySQL pool + table init
│   └── utils/
│       └── githubService.js      # GitHub API calls + insight computation
├── docs/
│   ├── schema.sql                # Full DB schema export
│   └── postman_collection.json   # Importable Postman collection
├── .env.example
└── README.md
```
