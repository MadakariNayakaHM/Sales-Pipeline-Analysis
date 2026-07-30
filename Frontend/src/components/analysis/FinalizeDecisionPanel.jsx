import {
  Alert,
  Button,
  Chip,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import SectionCard from "../common/SectionCard";

export default function FinalizeDecisionPanel({
  session,
  value,
  onChange,
  onSubmit,
  onAssist,
  assistLoading,
  assistInfo,
  loading,
}) {
  const verdict = value?.user_verdict || "pending";

  return (
    <SectionCard
      title="Finalize Decision"
      subtitle="Record your final business verdict with confidence and accountable ownership."
      actions={
        <Stack direction="row" spacing={1}>
          <Button
            variant="outlined"
            onClick={onAssist}
            disabled={assistLoading || loading || !session?.session_id}
          >
            {assistLoading ? "Suggesting..." : "AI Suggest (Confidence + Action)"}
          </Button>
          <Button
            variant="contained"
            onClick={onSubmit}
            disabled={loading || !session?.session_id}
          >
            Save Final Decision
          </Button>
        </Stack>
      }
    >
      {assistInfo?.rationale?.length ? (
        <Alert severity="info">
          AI updated confidence and action plan only. Verdict remains manual. Rationale: {assistInfo.rationale.join(" ")}
        </Alert>
      ) : null}

      {assistInfo?.risk_flags?.length ? (
        <Stack direction="row" spacing={1} flexWrap="wrap">
          {assistInfo.risk_flags.map((risk, index) => (
            <Chip key={`risk-${index}`} size="small" color="warning" label={risk} />
          ))}
        </Stack>
      ) : null}

      <Grid container spacing={2}>
        <Grid item xs={12} md={3}>
          <FormControl size="small" fullWidth>
            <InputLabel id="final-verdict-label">Verdict</InputLabel>
            <Select
              labelId="final-verdict-label"
              label="Verdict"
              value={verdict}
              onChange={(event) => onChange({ ...value, user_verdict: event.target.value })}
            >
              <MenuItem value="pending">Pending</MenuItem>
              <MenuItem value="accepted">Accepted</MenuItem>
              <MenuItem value="edited">Edited</MenuItem>
              <MenuItem value="rejected">Rejected</MenuItem>
            </Select>
          </FormControl>
        </Grid>

        <Grid item xs={12} md={3}>
          <TextField
            size="small"
            label="Confidence (0-100)"
            type="number"
            inputProps={{ min: 0, max: 100 }}
            value={value?.decision_confidence ?? ""}
            onChange={(event) => onChange({
              ...value,
              decision_confidence: event.target.value === "" ? "" : Number(event.target.value),
            })}
            fullWidth
          />
        </Grid>

        <Grid item xs={12} md={6}>
          <TextField
            size="small"
            label="Action Owner"
            value={value?.decision_owner || ""}
            onChange={(event) => onChange({ ...value, decision_owner: event.target.value })}
            fullWidth
          />
        </Grid>

        <Grid item xs={12}>
          <TextField
            label="Action Plan"
            value={value?.decision_action || ""}
            onChange={(event) => onChange({ ...value, decision_action: event.target.value })}
            multiline
            minRows={3}
            fullWidth
          />
        </Grid>

        <Grid item xs={12}>
          <TextField
            label="Final Notes"
            value={value?.final_user_notes || ""}
            onChange={(event) => onChange({ ...value, final_user_notes: event.target.value })}
            multiline
            minRows={4}
            fullWidth
          />
        </Grid>
      </Grid>

      <Stack direction={{ xs: "column", md: "row" }} spacing={1}>
        <Typography variant="caption" color="text.secondary">
          Session status: {session?.status || "-"}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Finalized at: {session?.finalized_at ? new Date(session.finalized_at).toLocaleString() : "Not finalized"}
        </Typography>
      </Stack>
    </SectionCard>
  );
}
