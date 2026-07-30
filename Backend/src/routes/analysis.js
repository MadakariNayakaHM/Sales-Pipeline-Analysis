const express = require("express");
const { requireAuth } = require("../middleware/auth");
const {
  createProposals,
  listProposals,
  approveProposal,
  rejectProposal,
  runApprovedAnalysis,
  saveSession,
  updateSessionInterpretation,
  rerunSession,
  listSessions,
  getSession,
  exportSession,
  exportComparedSessions,
  sessionCopilot,
  sessionFinalizeAssist,
} = require("../controllers/analysisController");

const router = express.Router();

router.post("/proposals", requireAuth, createProposals);
router.get("/proposals/:datasetId", requireAuth, listProposals);
router.post("/proposals/:proposalId/approve", requireAuth, approveProposal);
router.post("/proposals/:proposalId/reject", requireAuth, rejectProposal);
router.post("/run", requireAuth, runApprovedAnalysis);
router.get("/sessions", requireAuth, listSessions);
router.get("/sessions/compare/export", requireAuth, exportComparedSessions);
router.get("/sessions/:sessionId", requireAuth, getSession);
router.get("/sessions/:sessionId/export", requireAuth, exportSession);
router.post("/sessions/:sessionId/copilot", requireAuth, sessionCopilot);
router.post("/sessions/:sessionId/finalize-assist", requireAuth, sessionFinalizeAssist);
router.post("/sessions/:sessionId/save", requireAuth, saveSession);
router.patch("/sessions/:sessionId/interpretation", requireAuth, updateSessionInterpretation);
router.post("/sessions/:sessionId/rerun", requireAuth, rerunSession);

module.exports = router;
