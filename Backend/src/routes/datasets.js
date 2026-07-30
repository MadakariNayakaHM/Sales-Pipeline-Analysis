const express = require("express");
const { requireAuth } = require("../middleware/auth");
const {
  ingestDataset,
  ingestDatasetUpdate,
  getDatasetProfile,
  getDatasetIssues,
} = require("../controllers/datasetController");

const router = express.Router();

router.post("/ingest", requireAuth, ingestDataset);
router.post("/:datasetId/reupload", requireAuth, ingestDatasetUpdate);
router.get("/:datasetId/profile", requireAuth, getDatasetProfile);
router.get("/:datasetId/issues", requireAuth, getDatasetIssues);

module.exports = router;
