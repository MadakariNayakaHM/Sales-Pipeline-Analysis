import { Button, Card, CardContent, Chip, Grid, Stack, Typography } from "@mui/material";
import SectionCard from "../common/SectionCard";

export default function ProposalBoard({
  proposals,
  onGenerate,
  onApprove,
  onReject,
  aiInfo,
  loading,
}) {

  const aiLabel = aiInfo?.provider
    ? `AI planner: ${aiInfo.provider}${aiInfo.model ? ` / ${aiInfo.model}` : ""}`
    : "AI planner: deterministic fallback";

  return (
    <SectionCard
      title="Proposal Approval"
      subtitle="Generate proposals, review reasoning, and approve exactly what should run."
      actions={
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
          <Chip
            size="small"
            color={aiInfo?.enabled ? "info" : "default"}
            label={aiLabel}
          />
          <Button variant="outlined" onClick={onGenerate} disabled={loading}>
            {loading ? "Generating..." : "Generate Proposals"}
          </Button>
        </Stack>
      }
    >
      {!proposals.length ? <Typography variant="body2" color="text.secondary">No proposals yet.</Typography> : null}

      <Typography variant="caption" color="text.secondary">
        Approve a proposal here, then run it from Workspace with date ranges.
      </Typography>

      <Grid container spacing={2}>
        {proposals.map((proposal) => (
          <Grid item xs={12} md={6} lg={4} key={proposal.proposal_id}>
            <Card variant="outlined" sx={{ height: "100%", borderRadius: 2 }}>
              <CardContent>
                <Stack spacing={1.5} sx={{ height: "100%" }}>
                  <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                    <Typography variant="subtitle1" fontWeight={700}>{proposal.title}</Typography>
                    <Chip
                      size="small"
                      label={proposal.status}
                      color={proposal.status === "approved" ? "success" : proposal.status === "rejected" ? "error" : "default"}
                    />
                  </Stack>
                  <Typography variant="body2" color="text.secondary">{proposal.reasoning}</Typography>
                  <Typography variant="caption" color="text.secondary">Type: {proposal.analysis_type}</Typography>
                  <Typography variant="caption" color="text.secondary">Required: {(proposal.required_fields || []).join(", ")}</Typography>
                  <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mt: "auto" }}>
                    <Button variant="outlined" size="small" sx={{ minWidth: 90 }} onClick={() => onApprove(proposal.proposal_id)}>
                      Approve
                    </Button>
                    <Button variant="text" size="small" color="error" sx={{ minWidth: 80 }} onClick={() => onReject(proposal.proposal_id)}>
                      Reject
                    </Button>
                  </Stack>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>
    </SectionCard>
  );
}
