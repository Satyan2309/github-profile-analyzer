const express = require("express");
const router = express.Router();
const {
  analyzeProfile,
  getAllProfiles,
  getProfile,
  deleteProfile,
  searchProfiles,
  getStats,
} = require("../controllers/profileController");

// Aggregate stats across all stored profiles
router.get("/stats", getStats);

// Search profiles by username or name
router.get("/profiles/search", searchProfiles);

// Fetch all stored profiles (paginated, sortable)
router.get("/profiles", getAllProfiles);

// Fetch a single stored profile by username
router.get("/profiles/:username", getProfile);

// Delete a stored profile
router.delete("/profiles/:username", deleteProfile);

// Analyze a GitHub user and store/update results
router.post("/analyze/:username", analyzeProfile);

module.exports = router;
