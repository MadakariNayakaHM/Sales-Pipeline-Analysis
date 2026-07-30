import { Box, Card, CardContent, Grid, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import SectionCard from "../common/SectionCard";

function Stat({ label, value }) {
  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
        <Typography variant="caption" color="text.secondary">{label}</Typography>
        <Typography variant="h6">{value}</Typography>
      </CardContent>
    </Card>
  );
}

export default function ProfilePanel({ dataset, profile, issueCounts }) {
  if (!dataset || !profile) {
    return null;
  }

  return (
    <SectionCard title="Validation and Profile" subtitle="Review quality metrics before asking for analyses.">
      <Grid container spacing={1.5}>
        <Grid item xs={12} sm={6} md={3}><Stat label="Total Rows" value={dataset.total_rows} /></Grid>
        <Grid item xs={12} sm={6} md={3}><Stat label="Valid Rows" value={dataset.valid_rows} /></Grid>
        <Grid item xs={12} sm={6} md={3}><Stat label="Invalid Rows" value={dataset.invalid_rows} /></Grid>
        <Grid item xs={12} sm={6} md={3}><Stat label="Amount Total" value={profile.amount_stats?.total?.toFixed?.(2) || profile.amount_stats?.total || 0} /></Grid>
      </Grid>

      <Stack spacing={1}>
        <Typography variant="subtitle2" color="text.secondary">Issue Distribution</Typography>
        <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(5, minmax(0, 1fr))" } }}>
          <Stat label="Missing" value={issueCounts?.missing || 0} />
          <Stat label="Duplicate" value={issueCounts?.duplicate || 0} />
          <Stat label="Malformed" value={issueCounts?.malformed || 0} />
          <Stat label="Inconsistent" value={issueCounts?.inconsistent || 0} />
          <Stat label="Suspicious" value={issueCounts?.suspicious || 0} />
        </Box>
      </Stack>

      <TableContainer sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Stage</TableCell>
              <TableCell>Count</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {Object.entries(profile.stage_distribution || {}).map(([stage, count]) => (
              <TableRow key={stage}>
                <TableCell>{stage}</TableCell>
                <TableCell>{count}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </SectionCard>
  );
}
