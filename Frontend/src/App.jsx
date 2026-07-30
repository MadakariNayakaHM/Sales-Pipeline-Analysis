import { useEffect, useState } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Container,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Stack,
  Typography,
} from "@mui/material";
import StatusBanner from "./components/common/StatusBanner";
import UploadPanel from "./components/dataset/UploadPanel";
import ProfilePanel from "./components/dataset/ProfilePanel";
import ProposalBoard from "./components/analysis/ProposalBoard";
import WorkspacePanel from "./components/analysis/WorkspacePanel";
import AICopilotPanel from "./components/analysis/AICopilotPanel";
import FinalizeDecisionPanel from "./components/analysis/FinalizeDecisionPanel";
import SavedSessionsPanel from "./components/analysis/SavedSessionsPanel";
import LoginForm from "./components/auth/LoginForm";
import RegisterForm from "./components/auth/RegisterForm";
import TopNavbar from "./components/layout/TopNavbar";
import WorkflowNavigator from "./components/layout/WorkflowNavigator";
import { inferMapping, parseCsvFile } from "./lib/csv";
import {
  DEFAULT_BASE_URL,
  approveProposal,
  createProposals,
  getMe,
  ingestDataset,
  login,
  listProposals,
  reuploadDataset,
  register,
  rejectProposal,
  rerunSession,
  runAnalysis,
  saveSession,
  sessionFinalizeAssist,
  updateSessionInterpretation,
} from "./lib/api";

export default function App() {
  const modelOptionsByProvider = {
    groq: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "mixtral-8x7b-32768"],
    openai: ["gpt-4o-mini", "gpt-4.1-mini", "gpt-4.1"],
    anthropic: ["claude-3-5-haiku-latest", "claude-3-5-sonnet-latest"],
    custom: ["gpt-4o-mini"],
  };

  const [token, setToken] = useState("");
  const baseUrl = (import.meta.env.VITE_API_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, "");
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({
    full_name: "",
    email: "",
    password: "",
  });
  const [currentUser, setCurrentUser] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [datasetName, setDatasetName] = useState("");
  const [rows, setRows] = useState([]);
  const [headers, setHeaders] = useState([]);
  const [mapping, setMapping] = useState({});

  const [dataset, setDataset] = useState(null);
  const [profile, setProfile] = useState(null);
  const [issueCounts, setIssueCounts] = useState(null);
  const [proposals, setProposals] = useState([]);
  const [runConfig, setRunConfig] = useState({
    proposal_id: "",
    current_start: "",
    current_end: "",
    compare_start: "",
    compare_end: "",
  });
  const [result, setResult] = useState(null);
  const [savedSessionsRefreshSignal, setSavedSessionsRefreshSignal] = useState(0);
  const [editableInterpretation, setEditableInterpretation] = useState({
    observations: [],
    correlations: [],
    hypotheses: [],
  });
  const [finalDecision, setFinalDecision] = useState({
    user_verdict: "pending",
    decision_confidence: "",
    decision_owner: "",
    decision_action: "",
    final_user_notes: "",
  });
  const [aiUsage, setAiUsage] = useState({
    proposal: null,
    interpretation: null,
  });
  const [finalizeAssistInfo, setFinalizeAssistInfo] = useState(null);
  const [finalizeAssistLoading, setFinalizeAssistLoading] = useState(false);
  const [aiSelection, setAiSelection] = useState({
    provider: "groq",
    model: "llama-3.3-70b-versatile",
  });

  const [status, setStatus] = useState({
    type: "info",
    message: "Sign in first, then upload CSV data to start analysis.",
  });
  const [loading, setLoading] = useState(false);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("auth");

  const hasApprovedProposal = proposals.some((proposal) => proposal.status === "approved");
  const hasSession = Boolean(result?.session?.session_id);
  const isSavedSession = result?.session?.status === "saved";

  const workflowSections = currentUser
    ? [
        {
          id: "upload",
          label: "Upload",
          description: "Import your CSV and map fields before analysis.",
          enabled: true,
        },
        {
          id: "profile",
          label: "Profile",
          description: "Inspect data quality and profile summaries.",
          enabled: Boolean(dataset),
        },
        {
          id: "proposal",
          label: "Proposal",
          description: "Generate and approve analysis proposals.",
          enabled: Boolean(profile),
        },
        {
          id: "workspace",
          label: "Workspace",
          description: "Run analysis, inspect evidence, and use Copilot in one place.",
          enabled: hasApprovedProposal || hasSession,
        },
        {
          id: "finalize",
          label: "Finalize",
          description: "Record verdict, confidence, owner, and action plan.",
          enabled: hasSession && isSavedSession,
        },
        {
          id: "sessions",
          label: "Sessions",
          description: "Search, compare, and reopen saved sessions.",
          enabled: true,
        },
      ]
    : [
        {
          id: "auth",
          label: "Login",
          description: "Sign in to start the analytics workflow.",
          enabled: true,
        },
      ];

  const activeIndex = workflowSections.findIndex((section) => section.id === activeSection);

  function moveToNeighborSection(direction) {
    if (activeIndex < 0) {
      return;
    }

    let cursor = activeIndex + direction;
    while (cursor >= 0 && cursor < workflowSections.length) {
      if (workflowSections[cursor].enabled) {
        setActiveSection(workflowSections[cursor].id);
        return;
      }
      cursor += direction;
    }
  }

  const canGoPrevious = (() => {
    for (let index = activeIndex - 1; index >= 0; index -= 1) {
      if (workflowSections[index].enabled) {
        return true;
      }
    }
    return false;
  })();

  const canGoNext = (() => {
    for (let index = activeIndex + 1; index < workflowSections.length; index += 1) {
      if (workflowSections[index].enabled) {
        return true;
      }
    }
    return false;
  })();

  function updateStatus(type, message) {
    setStatus({ type, message });
    setSnackbarOpen(Boolean(message));
  }

  function getAiOptionsPayload() {
    return {
      provider: aiSelection.provider,
      model: aiSelection.model,
    };
  }

  function handleAiProviderChange(provider) {
    const nextModels = modelOptionsByProvider[provider] || [];
    setAiSelection({
      provider,
      model: nextModels[0] || "",
    });
  }

  useEffect(() => {
    const savedToken = window.localStorage.getItem("aggroso_token");
    if (!savedToken) {
      return;
    }

    setToken(savedToken);
  }, []);

  useEffect(() => {
    if (!token) {
      return;
    }

    handleFetchCurrentUser(token);
  }, [token]);

  useEffect(() => {
    const active = workflowSections.find((section) => section.id === activeSection);
    if (!active || !active.enabled) {
      const firstEnabled = workflowSections.find((section) => section.enabled);
      if (firstEnabled) {
        setActiveSection(firstEnabled.id);
      }
    }
  }, [workflowSections, activeSection]);

  async function handleFetchCurrentUser(activeToken) {
    setLoading(true);
    try {
      const response = await getMe({ token: activeToken, baseUrl });
      setCurrentUser(response.user);
      updateStatus("success", `Signed in as ${response.user.full_name}.`);
    } catch (error) {
      window.localStorage.removeItem("aggroso_token");
      setToken("");
      setCurrentUser(null);
      updateStatus("error", `Session validation failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  function handleAuthFieldChange(field, value) {
    setAuthForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleAuthenticate() {
    if (!authForm.email || !authForm.password) {
      updateStatus("warning", "Email and password are required.");
      return;
    }

    if (authMode === "register" && !authForm.full_name.trim()) {
      updateStatus("warning", "Full name is required for registration.");
      return;
    }

    setLoading(true);
    try {
      const response =
        authMode === "register"
          ? await register({
              baseUrl,
              body: {
                full_name: authForm.full_name.trim(),
                email: authForm.email.trim(),
                password: authForm.password,
              },
            })
          : await login({
              baseUrl,
              body: {
                email: authForm.email.trim(),
                password: authForm.password,
              },
            });

      const nextToken = response.token;
      window.localStorage.setItem("aggroso_token", nextToken);
      setToken(nextToken);
      setCurrentUser(response.user);
      setAuthForm({ full_name: "", email: authForm.email.trim(), password: "" });
      setAuthMode("login");
      updateStatus(
        "success",
        authMode === "register"
          ? "Registration successful. You are now signed in."
          : "Login successful."
      );
    } catch (error) {
      updateStatus("error", `Authentication failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    window.localStorage.removeItem("aggroso_token");
    setToken("");
    setCurrentUser(null);
    setDataset(null);
    setProfile(null);
    setIssueCounts(null);
    setProposals([]);
    setResult(null);
    setSavedSessionsRefreshSignal(0);
    setActiveSection("auth");
    setEditableInterpretation({ observations: [], correlations: [], hypotheses: [] });
    setFinalDecision({
      user_verdict: "pending",
      decision_confidence: "",
      decision_owner: "",
      decision_action: "",
      final_user_notes: "",
    });
    setAiUsage({ proposal: null, interpretation: null });
    setFinalizeAssistInfo(null);
    updateStatus("info", "Signed out.");
  }

  async function handleFileChange(file) {
    setSelectedFile(file);
    setRows([]);
    setHeaders([]);

    if (!file) {
      return;
    }

    try {
      const parsed = await parseCsvFile(file);
      setRows(parsed.rows);
      setHeaders(parsed.headers);
      setMapping(inferMapping(parsed.headers));
      if (!datasetName.trim()) {
        setDatasetName(file.name.replace(/\.csv$/i, ""));
      }
      updateStatus("success", `Loaded ${parsed.rows.length} rows from CSV.`);
    } catch (error) {
      updateStatus("error", `CSV parse failed: ${error.message}`);
    }
  }

  function handleMappingChange(field, value) {
    setMapping((prev) => ({ ...prev, [field]: value || undefined }));
  }

  async function handleIngest() {
    if (!token) {
      updateStatus("warning", "Please login first.");
      return;
    }

    if (!datasetName.trim()) {
      updateStatus("warning", "Dataset name is required.");
      return;
    }

    if (!rows.length) {
      updateStatus("warning", "Load a CSV file before ingest.");
      return;
    }

    setLoading(true);
    try {
      const response = await ingestDataset({
        token,
        baseUrl,
        body: {
          dataset_name: datasetName.trim(),
          source_type: "csv",
          records: rows,
          mapping,
        },
      });

      setDataset(response.dataset);
      setProfile(response.profile);
      setIssueCounts(response.issue_counts);
      updateStatus("success", "Dataset ingested and profiled successfully.");
      setProposals([]);
      setRunConfig({
        proposal_id: "",
        current_start: "",
        current_end: "",
        compare_start: "",
        compare_end: "",
      });
      setResult(null);
      setSavedSessionsRefreshSignal((prev) => prev + 1);
      setActiveSection("profile");
      setFinalDecision({
        user_verdict: "pending",
        decision_confidence: "",
        decision_owner: "",
        decision_action: "",
        final_user_notes: "",
      });
      setAiUsage({ proposal: null, interpretation: null });
      setFinalizeAssistInfo(null);
    } catch (error) {
      updateStatus("error", `Ingest failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerateProposals() {
    if (!dataset?.dataset_id) {
      updateStatus("warning", "Ingest a dataset first.");
      return;
    }

    setLoading(true);
    try {
      const created = await createProposals({
        token,
        baseUrl,
        datasetId: dataset.dataset_id,
        aiOptions: getAiOptionsPayload(),
      });
      const listed = await listProposals({ token, baseUrl, datasetId: dataset.dataset_id });
      setProposals(listed.proposals || []);
      const firstApproved = (listed.proposals || []).find((proposal) => proposal.status === "approved") || null;
      setRunConfig((prev) => ({
        ...prev,
        proposal_id: firstApproved?.proposal_id || prev.proposal_id || "",
      }));
      setAiUsage((prev) => ({ ...prev, proposal: created?.ai || null }));
      updateStatus("success", "Proposals generated.");
    } catch (error) {
      updateStatus("error", `Proposal generation failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleReupload() {
    if (!token) {
      updateStatus("warning", "Please login first.");
      return;
    }

    if (!dataset?.dataset_id) {
      updateStatus("warning", "Ingest a dataset first before uploading an updated version.");
      return;
    }

    if (!rows.length) {
      updateStatus("warning", "Load an updated CSV file first.");
      return;
    }

    setLoading(true);
    try {
      const response = await reuploadDataset({
        token,
        baseUrl,
        datasetId: dataset.dataset_id,
        body: {
          source_type: "csv",
          records: rows,
          mapping,
        },
      });

      setDataset(response.dataset);
      setProfile(response.profile);
      setIssueCounts(response.issue_counts);
      setProposals([]);
      setResult(null);
      setSavedSessionsRefreshSignal((prev) => prev + 1);
      setActiveSection("profile");
      setFinalizeAssistInfo(null);
      updateStatus("success", "Updated dataset version uploaded. Re-run saved sessions to re-check staleness.");
    } catch (error) {
      updateStatus("error", `Dataset update failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleApproveProposal(proposalId) {
    setLoading(true);
    try {
      await approveProposal({ token, baseUrl, proposalId });
      const listed = await listProposals({ token, baseUrl, datasetId: dataset.dataset_id });
      setProposals(listed.proposals || []);
      if (!runConfig.proposal_id) {
        setRunConfig((prev) => ({ ...prev, proposal_id: proposalId }));
      }
      updateStatus("success", "Proposal approved.");
    } catch (error) {
      updateStatus("error", `Approve failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleRejectProposal(proposalId) {
    setLoading(true);
    try {
      await rejectProposal({ token, baseUrl, proposalId, reason: "Rejected in UI review" });
      const listed = await listProposals({ token, baseUrl, datasetId: dataset.dataset_id });
      setProposals(listed.proposals || []);
      updateStatus("success", "Proposal rejected.");
    } catch (error) {
      updateStatus("error", `Reject failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  function buildPeriod(start, end) {
    if (!start || !end) {
      return null;
    }

    return {
      start: `${start}T00:00:00.000Z`,
      end: `${end}T23:59:59.999Z`,
    };
  }

  async function handleRunApprovedFromWorkspace() {
    const proposalId = runConfig?.proposal_id;
    if (!proposalId) {
      updateStatus("warning", "Select an approved proposal in Workspace first.");
      return;
    }

    setLoading(true);
    try {
      const response = await runAnalysis({
        token,
        baseUrl,
        body: {
          proposal_id: proposalId,
          period_current: buildPeriod(runConfig.current_start, runConfig.current_end),
          period_compare: buildPeriod(runConfig.compare_start, runConfig.compare_end),
          ai_options: getAiOptionsPayload(),
        },
      });
      setResult(response);
      setAiUsage((prev) => ({ ...prev, interpretation: response?.ai || null }));
      setEditableInterpretation(response.interpretation || { observations: [], correlations: [], hypotheses: [] });
      setFinalDecision({
        user_verdict: response?.session?.user_verdict || "pending",
        decision_confidence: response?.session?.decision_confidence ?? "",
        decision_owner: response?.session?.decision_owner || "",
        decision_action: response?.session?.decision_action || "",
        final_user_notes: response?.session?.final_user_notes || "",
      });
      setFinalizeAssistInfo(null);
      setActiveSection("workspace");
      updateStatus("success", "Analysis run completed.");
    } catch (error) {
      updateStatus("error", `Run failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveSession() {
    const sessionId = result?.session?.session_id;
    if (!sessionId) {
      updateStatus("warning", "No active session to save.");
      return;
    }

    setLoading(true);
    try {
      const response = await saveSession({ token, baseUrl, sessionId });
      setResult((prev) => ({ ...prev, session: response.session }));
      setSavedSessionsRefreshSignal((prev) => prev + 1);
      updateStatus("success", "Session saved.");
    } catch (error) {
      updateStatus("error", `Save failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handlePatchInterpretation() {
    const sessionId = result?.session?.session_id;
    if (!sessionId) {
      updateStatus("warning", "No active session to update.");
      return;
    }

    setLoading(true);
    try {
      const response = await updateSessionInterpretation({
        token,
        baseUrl,
        sessionId,
        body: {
          interpretation: editableInterpretation,
          user_verdict: "edited",
        },
      });
      setResult((prev) => ({ ...prev, session: response.session, interpretation: response.session.interpretation }));
      updateStatus("success", "Interpretation updated.");
    } catch (error) {
      updateStatus("error", `Interpretation update failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleRerun() {
    const sessionId = result?.session?.session_id;
    if (!sessionId) {
      updateStatus("warning", "No session to rerun.");
      return;
    }

    setLoading(true);
    try {
      const response = await rerunSession({
        token,
        baseUrl,
        sessionId,
        body: {
          ai_options: getAiOptionsPayload(),
        },
      });
      setResult(response);
      setAiUsage((prev) => ({ ...prev, interpretation: response?.ai || null }));
      setEditableInterpretation(response.interpretation || { observations: [], correlations: [], hypotheses: [] });
      setFinalDecision({
        user_verdict: response?.session?.user_verdict || "pending",
        decision_confidence: response?.session?.decision_confidence ?? "",
        decision_owner: response?.session?.decision_owner || "",
        decision_action: response?.session?.decision_action || "",
        final_user_notes: response?.session?.final_user_notes || "",
      });
      setFinalizeAssistInfo(null);
      setActiveSection("workspace");
      updateStatus("success", "Rerun completed. Previous session staleness updated when changed.");
    } catch (error) {
      updateStatus("error", `Rerun failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  function handleSessionLoaded(response, targetSection = "workspace") {
    setResult({
      session: response.session,
      chart: response.chart,
      evidence_table: response.evidence_table,
      interpretation: response.interpretation,
      period_comparison: response.period_comparison,
    });
    setEditableInterpretation(
      response.interpretation || { observations: [], correlations: [], hypotheses: [] }
    );
    setFinalDecision({
      user_verdict: response?.session?.user_verdict || "pending",
      decision_confidence: response?.session?.decision_confidence ?? "",
      decision_owner: response?.session?.decision_owner || "",
      decision_action: response?.session?.decision_action || "",
      final_user_notes: response?.session?.final_user_notes || "",
    });
    setFinalizeAssistInfo(null);
    setActiveSection(targetSection);
  }

  async function handleAssistFinalizeDecision() {
    const sessionId = result?.session?.session_id;
    if (!sessionId) {
      updateStatus("warning", "Open or run a session before requesting AI finalize suggestions.");
      return;
    }

    setFinalizeAssistLoading(true);
    try {
      const response = await sessionFinalizeAssist({
        token,
        baseUrl,
        sessionId,
        body: {
          ai_options: getAiOptionsPayload(),
          draft_decision: finalDecision,
          assist_mode: "non_verdict",
        },
      });

      const suggestion = response?.suggestion || {};
      setFinalDecision((prev) => ({
        ...prev,
        decision_confidence:
          suggestion?.decision_confidence === undefined || suggestion?.decision_confidence === null
            ? prev.decision_confidence
            : Number(suggestion.decision_confidence),
        decision_action: suggestion?.decision_action ?? prev.decision_action,
      }));
      setFinalizeAssistInfo({
        rationale: suggestion?.rationale || [],
        risk_flags: suggestion?.risk_flags || [],
        ai: response?.ai || null,
      });
      updateStatus("success", "AI suggestion applied to confidence and action plan only.");
    } catch (error) {
      updateStatus("error", `Finalize AI assist failed: ${error.message}`);
    } finally {
      setFinalizeAssistLoading(false);
    }
  }

  async function handleFinalizeDecision() {
    const sessionId = result?.session?.session_id;
    if (!sessionId) {
      updateStatus("warning", "No active session to finalize.");
      return;
    }

    setLoading(true);
    try {
      const response = await updateSessionInterpretation({
        token,
        baseUrl,
        sessionId,
        body: {
          user_verdict: finalDecision.user_verdict,
          final_user_notes: finalDecision.final_user_notes,
          decision_confidence:
            finalDecision.decision_confidence === ""
              ? null
              : Number(finalDecision.decision_confidence),
          decision_owner: finalDecision.decision_owner,
          decision_action: finalDecision.decision_action,
        },
      });

      setResult((prev) => ({ ...prev, session: response.session }));
      setFinalDecision({
        user_verdict: response?.session?.user_verdict || "pending",
        decision_confidence: response?.session?.decision_confidence ?? "",
        decision_owner: response?.session?.decision_owner || "",
        decision_action: response?.session?.decision_action || "",
        final_user_notes: response?.session?.final_user_notes || "",
      });
      setSavedSessionsRefreshSignal((prev) => prev + 1);
      updateStatus("success", "Final decision saved.");
    } catch (error) {
      updateStatus("error", `Final decision update failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Container maxWidth={false} sx={{ maxWidth: 1400, py: 2 }}>
      <Stack spacing={2}>
        <TopNavbar currentUser={currentUser} onLogout={handleLogout} />

        <WorkflowNavigator
          sections={workflowSections}
          activeSection={activeSection}
          onChange={setActiveSection}
          onPrevious={() => moveToNeighborSection(-1)}
          onNext={() => moveToNeighborSection(1)}
          canGoPrevious={canGoPrevious}
          canGoNext={canGoNext}
        />

        <Box>
          <Stack spacing={2}>
              <Paper
                elevation={0}
                sx={{
                  borderRadius: 3,
                  px: { xs: 2, md: 3 },
                  py: { xs: 2, md: 2.5 },
                  border: "1px solid",
                  borderColor: "primary.light",
                  background: "linear-gradient(120deg, #0f766e 0%, #115e59 45%, #1d4d4f 100%)",
                  color: "white",
                }}
              >
                <Typography variant="overline" sx={{ letterSpacing: 1 }}>Sales Pipeline Activity</Typography>
                <Typography variant="h4" sx={{ mt: 0.5 }}>Deterministic Analytics With Human Approval</Typography>
                <Typography variant="body1" sx={{ mt: 1, opacity: 0.95, maxWidth: 860 }}>
                  Upload historical data, validate quality, approve proposed analyses, and save evidence-backed conclusions.
                </Typography>
              </Paper>

              <StatusBanner type={status.type} message={status.message} />

              {!currentUser ? (
                <Paper elevation={0} sx={{ p: { xs: 2, md: 3 }, border: "1px solid", borderColor: "divider", borderRadius: 3 }}>
                  {authMode === "login" ? (
                    <LoginForm
                      email={authForm.email}
                      password={authForm.password}
                      onChange={handleAuthFieldChange}
                      onSubmit={handleAuthenticate}
                      onSwitch={() => setAuthMode("register")}
                      loading={loading}
                    />
                  ) : (
                    <RegisterForm
                      fullName={authForm.full_name}
                      email={authForm.email}
                      password={authForm.password}
                      onChange={handleAuthFieldChange}
                      onSubmit={handleAuthenticate}
                      onSwitch={() => setAuthMode("login")}
                      loading={loading}
                    />
                  )}
                </Paper>
              ) : (
                <Stack spacing={2}>
                  <Accordion disableGutters elevation={0} sx={{ border: "1px solid", borderColor: "divider", borderRadius: 3, overflow: "hidden", "&:before": { display: "none" } }}>
                    <AccordionSummary expandIcon={<span>v</span>}>
                      <Typography variant="subtitle2">Analysis Model Settings</Typography>
                    </AccordionSummary>
                    <AccordionDetails>
                      <Stack direction={{ xs: "column", md: "row" }} spacing={1.5}>
                        <FormControl size="small" sx={{ minWidth: 200 }}>
                          <InputLabel id="ai-provider-label">Provider</InputLabel>
                          <Select
                            labelId="ai-provider-label"
                            label="Provider"
                            value={aiSelection.provider}
                            onChange={(event) => handleAiProviderChange(event.target.value)}
                          >
                            <MenuItem value="groq">Groq</MenuItem>
                            <MenuItem value="openai">OpenAI</MenuItem>
                            <MenuItem value="anthropic">Anthropic</MenuItem>
                            <MenuItem value="custom">Custom</MenuItem>
                          </Select>
                        </FormControl>

                        <FormControl size="small" sx={{ minWidth: 260 }}>
                          <InputLabel id="ai-model-label">Model</InputLabel>
                          <Select
                            labelId="ai-model-label"
                            label="Model"
                            value={aiSelection.model}
                            onChange={(event) =>
                              setAiSelection((prev) => ({
                                ...prev,
                                model: event.target.value,
                              }))
                            }
                          >
                            {(modelOptionsByProvider[aiSelection.provider] || []).map((model) => (
                              <MenuItem key={model} value={model}>{model}</MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      </Stack>
                    </AccordionDetails>
                  </Accordion>

                  <Box>
                  {activeSection === "upload" ? (
                    <UploadPanel
                      selectedFile={selectedFile}
                      onFileChange={handleFileChange}
                      datasetName={datasetName}
                      onDatasetNameChange={setDatasetName}
                      headers={headers}
                      previewRows={rows.slice(0, 5)}
                      mapping={mapping}
                      onMappingChange={handleMappingChange}
                      onIngest={handleIngest}
                      onReupload={handleReupload}
                      canReupload={Boolean(dataset?.dataset_id)}
                      loading={loading}
                    />
                  ) : null}

                  {activeSection === "profile" ? (
                    <ProfilePanel dataset={dataset} profile={profile} issueCounts={issueCounts} />
                  ) : null}

                  {activeSection === "proposal" ? (
                    <ProposalBoard
                      proposals={proposals}
                      onGenerate={handleGenerateProposals}
                      onApprove={handleApproveProposal}
                      onReject={handleRejectProposal}
                      aiInfo={aiUsage.proposal}
                      loading={loading}
                    />
                  ) : null}

                  {activeSection === "workspace" ? (
                    <Stack direction={{ xs: "column", lg: "row" }} spacing={2} alignItems="stretch">
                      <Box sx={{ flex: 1.7, minWidth: 0 }}>
                        <WorkspacePanel
                          proposals={proposals}
                          runConfig={runConfig}
                          onRunConfigChange={setRunConfig}
                          onRunApproved={handleRunApprovedFromWorkspace}
                          result={result}
                          interpretation={editableInterpretation}
                          onInterpretationChange={setEditableInterpretation}
                          onSaveSession={handleSaveSession}
                          onPatchInterpretation={handlePatchInterpretation}
                          onRerun={handleRerun}
                          aiInfo={aiUsage.interpretation}
                          loading={loading}
                        />
                      </Box>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <AICopilotPanel
                          token={token}
                          baseUrl={baseUrl}
                          sessionId={result?.session?.session_id}
                          session={result?.session}
                          aiOptions={getAiOptionsPayload()}
                          onStatus={updateStatus}
                        />
                      </Box>
                    </Stack>
                  ) : null}

                  {activeSection === "finalize" && result?.session?.session_id ? (
                    <FinalizeDecisionPanel
                      session={result?.session}
                      value={finalDecision}
                      onChange={setFinalDecision}
                      onSubmit={handleFinalizeDecision}
                      onAssist={handleAssistFinalizeDecision}
                      assistLoading={finalizeAssistLoading}
                      assistInfo={finalizeAssistInfo}
                      loading={loading}
                    />
                  ) : null}

                  {activeSection === "sessions" ? (
                    <SavedSessionsPanel
                      token={token}
                      baseUrl={baseUrl}
                      refreshSignal={savedSessionsRefreshSignal}
                      onSessionLoaded={handleSessionLoaded}
                      onStatus={updateStatus}
                    />
                  ) : null}
                  </Box>
                </Stack>
              )}
          </Stack>
        </Box>

        <Snackbar
          open={snackbarOpen}
          autoHideDuration={2600}
          onClose={() => setSnackbarOpen(false)}
          anchorOrigin={{ vertical: "top", horizontal: "right" }}
        >
          <Alert
            onClose={() => setSnackbarOpen(false)}
            severity={status.type === "error" ? "error" : status.type === "warning" ? "warning" : status.type === "success" ? "success" : "info"}
            variant="filled"
            sx={{ width: "100%" }}
          >
            {status.message}
          </Alert>
        </Snackbar>
      </Stack>
    </Container>
  );
}
