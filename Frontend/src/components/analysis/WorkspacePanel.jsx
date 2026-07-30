import {
  Bar,
  BarChart,
  Funnel,
  FunnelChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Alert,
  Box,
  Button,
  Chip,
  Grid,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import SectionCard from "../common/SectionCard";

function ChartRenderer({ chart }) {
  if (!chart || !Array.isArray(chart.series)) {
    return <Typography variant="body2" color="text.secondary">Run an approved proposal to see a chart.</Typography>;
  }

  if (chart.type === "bar") {
    return (
      <ResponsiveContainer width="100%" height={320}>
        <BarChart data={chart.series}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey={chart.xKey} />
          <YAxis />
          <Tooltip />
          <Legend />
          <Bar dataKey={chart.yKey} fill="#0f766e" />
        </BarChart>
      </ResponsiveContainer>
    );
  }

  if (chart.type === "line") {
    return (
      <ResponsiveContainer width="100%" height={320}>
        <LineChart data={chart.series}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey={chart.xKey} />
          <YAxis />
          <Tooltip />
          <Legend />
          <Line type="monotone" dataKey={chart.yKey} stroke="#be123c" strokeWidth={2} />
        </LineChart>
      </ResponsiveContainer>
    );
  }

  if (chart.type === "funnel") {
    return (
      <ResponsiveContainer width="100%" height={320}>
        <FunnelChart>
          <Tooltip />
          <Funnel dataKey={chart.yKey} data={chart.series} isAnimationActive />
        </FunnelChart>
      </ResponsiveContainer>
    );
  }

  return <Typography variant="body2" color="text.secondary">Chart type not supported.</Typography>;
}

function InterpretationEditor({ value, onChange }) {
  const observations = value?.observations || [];
  const correlations = value?.correlations || [];
  const hypotheses = value?.hypotheses || [];

  const toText = (items) => items.map((item) => item.text).join("\n");

  function preserveEvidenceRefs(previousItems, text, index) {
    const key = text.toLowerCase();
    const textMatch = previousItems.find((item) => String(item?.text || "").trim().toLowerCase() === key);
    const fallback = previousItems[index];
    const source = textMatch || fallback || {};

    return {
      record_ids: Array.isArray(source.record_ids) ? source.record_ids : [],
      calculation_ids: Array.isArray(source.calculation_ids) ? source.calculation_ids : [],
    };
  }

  const updateGroup = (group, text) => {
    const previousItems = Array.isArray(value?.[group]) ? value[group] : [];
    const lines = text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, index) => {
        const refs = preserveEvidenceRefs(previousItems, line, index);
        return {
          text: line,
          record_ids: refs.record_ids,
          calculation_ids: refs.calculation_ids,
        };
      });

    onChange({
      ...value,
      [group]: lines,
    });
  };

  return (
    <Grid container spacing={2}>
      <Grid item xs={12} md={4}>
        <TextField
          label="Observations"
          value={toText(observations)}
          onChange={(event) => updateGroup("observations", event.target.value)}
          multiline
          minRows={8}
          fullWidth
        />
      </Grid>
      <Grid item xs={12} md={4}>
        <TextField
          label="Correlations"
          value={toText(correlations)}
          onChange={(event) => updateGroup("correlations", event.target.value)}
          multiline
          minRows={8}
          fullWidth
        />
      </Grid>
      <Grid item xs={12} md={4}>
        <TextField
          label="Hypotheses"
          value={toText(hypotheses)}
          onChange={(event) => updateGroup("hypotheses", event.target.value)}
          multiline
          minRows={8}
          fullWidth
        />
      </Grid>
    </Grid>
  );
}

export default function WorkspacePanel({
  proposals,
  runConfig,
  onRunConfigChange,
  onRunApproved,
  result,
  interpretation,
  onInterpretationChange,
  onSaveSession,
  onPatchInterpretation,
  onRerun,
  aiInfo,
  loading,
}) {
  const approvedProposals = Array.isArray(proposals)
    ? proposals.filter((proposal) => proposal.status === "approved")
    : [];
  const selectedProposalId = runConfig?.proposal_id || "";
  const selectedProposal = approvedProposals.find((proposal) => proposal.proposal_id === selectedProposalId) || null;
  const chart = result?.chart;
  const evidenceTable = result?.evidence_table || [];
  const aiLabel = aiInfo?.provider
    ? `AI insights: ${aiInfo.provider}${aiInfo.model ? ` / ${aiInfo.model}` : ""}`
    : "AI insights: deterministic fallback";

  return (
    <SectionCard
      title="Analysis Workspace"
      subtitle="Inspect deterministic output, verify evidence, and finalize interpretation."
      actions={
        <Stack direction="row" spacing={1} flexWrap="wrap" alignItems="center">
          <Chip
            size="small"
            color={aiInfo?.enabled ? "info" : "default"}
            label={aiLabel}
          />
          <Button
            variant="contained"
            onClick={onRunApproved}
            disabled={loading || !selectedProposalId}
          >
            Run Approved Analysis
          </Button>
          <Button variant="outlined" onClick={onPatchInterpretation} disabled={loading || !result?.session?.session_id}>
            Update Interpretation
          </Button>
          <Button variant="outlined" color="secondary" onClick={onSaveSession} disabled={loading || !result?.session?.session_id}>
            Save Session
          </Button>
          <Button variant="contained" onClick={onRerun} disabled={loading || !result?.session?.session_id}>
            Rerun
          </Button>
        </Stack>
      }
    >
      <Grid container spacing={1.25}>
        <Grid item xs={12} md={4}>
          <TextField
            label="Approved proposal"
            select
            value={selectedProposalId}
            onChange={(event) => onRunConfigChange({ ...runConfig, proposal_id: event.target.value })}
            fullWidth
            size="small"
            SelectProps={{ native: true }}
          >
            <option value="">Select approved proposal</option>
            {approvedProposals.map((proposal) => (
              <option key={proposal.proposal_id} value={proposal.proposal_id}>
                {proposal.title}
              </option>
            ))}
          </TextField>
        </Grid>
        <Grid item xs={12} md={4}>
          <TextField
            size="small"
            label="Current start date"
            type="date"
            value={runConfig?.current_start || ""}
            onChange={(event) => onRunConfigChange({ ...runConfig, current_start: event.target.value })}
            InputLabelProps={{ shrink: true }}
            fullWidth
          />
        </Grid>
        <Grid item xs={12} md={4}>
          <TextField
            size="small"
            label="Current end date"
            type="date"
            value={runConfig?.current_end || ""}
            onChange={(event) => onRunConfigChange({ ...runConfig, current_end: event.target.value })}
            InputLabelProps={{ shrink: true }}
            fullWidth
          />
        </Grid>
        <Grid item xs={12} md={6}>
          <TextField
            size="small"
            label="Compare start date"
            type="date"
            value={runConfig?.compare_start || ""}
            onChange={(event) => onRunConfigChange({ ...runConfig, compare_start: event.target.value })}
            InputLabelProps={{ shrink: true }}
            fullWidth
          />
        </Grid>
        <Grid item xs={12} md={6}>
          <TextField
            size="small"
            label="Compare end date"
            type="date"
            value={runConfig?.compare_end || ""}
            onChange={(event) => onRunConfigChange({ ...runConfig, compare_end: event.target.value })}
            InputLabelProps={{ shrink: true }}
            fullWidth
          />
        </Grid>
      </Grid>

      {selectedProposal ? (
        <Alert severity="info">
          Selected analysis: {selectedProposal.analysis_type}
        </Alert>
      ) : null}

      <Box sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2, p: 1 }}>
        <ChartRenderer chart={chart} />
      </Box>

      {evidenceTable.length ? (
        <>
          <Typography variant="caption" color="text.secondary">
            Showing all evidence rows.
          </Typography>
          <TableContainer
            sx={{
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 2,
              maxHeight: 420,
              overflowY: "auto",
              overflowX: "auto",
              scrollbarWidth: "none",
              "&::-webkit-scrollbar": {
                display: "none",
              },
            }}
          >
            <Table size="small" sx={{ tableLayout: "fixed" }}>
            <TableHead>
              <TableRow>
                {Object.keys(evidenceTable[0]).map((key) => (
                  <TableCell key={key} sx={{ fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {key}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {evidenceTable.map((row, index) => (
                <TableRow key={`evidence-${index}`}>
                  {Object.keys(evidenceTable[0]).map((key) => (
                    <TableCell key={`${index}-${key}`} sx={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {JSON.stringify(row[key])}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
            </Table>
          </TableContainer>
        </>
      ) : null}

      <InterpretationEditor value={interpretation} onChange={onInterpretationChange} />
    </SectionCard>
  );
}
