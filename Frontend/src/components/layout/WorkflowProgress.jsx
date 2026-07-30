import { Box, Chip, Paper, Stack, Typography } from "@mui/material";

function statusColor(step) {
  if (step.done) {
    return "success";
  }

  if (step.active) {
    return "primary";
  }

  return "default";
}

export default function WorkflowProgress({ steps }) {
  return (
    <Paper elevation={0} sx={{ border: "1px solid", borderColor: "divider", borderRadius: 3, p: 2 }}>
      <Stack spacing={1.25}>
        <Typography variant="subtitle2">Workflow Progress</Typography>
        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
          {steps.map((step, index) => (
            <Chip
              key={step.id}
              label={`${index + 1}. ${step.label}`}
              color={statusColor(step)}
              variant={step.done || step.active ? "filled" : "outlined"}
              size="small"
            />
          ))}
        </Box>
      </Stack>
    </Paper>
  );
}
