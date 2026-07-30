import { Button, Paper, Stack, Typography } from "@mui/material";

export default function WorkflowNavigator({
  sections,
  activeSection,
  onChange,
  onPrevious,
  onNext,
  canGoPrevious,
  canGoNext,
}) {
  const active = sections.find((section) => section.id === activeSection) || sections[0] || null;

  return (
    <Paper elevation={0} sx={{ border: "1px solid", borderColor: "divider", borderRadius: 3, p: 2 }}>
      <Stack spacing={1.25}>
        <Typography variant="subtitle2" fontWeight={700}>Guided Workflow</Typography>

        <Stack direction="row" spacing={1} flexWrap="wrap">
          {sections.map((section, index) => (
            <Button
              key={section.id}
              size="small"
              variant={section.id === activeSection ? "contained" : "outlined"}
              disabled={!section.enabled}
              onClick={() => onChange(section.id)}
              sx={{ textTransform: "none" }}
            >
              {index + 1}. {section.label}
            </Button>
          ))}
        </Stack>

        {active ? (
          <Typography variant="body2" color="text.secondary">
            {active.description}
          </Typography>
        ) : null}

        <Stack direction="row" spacing={1} justifyContent="flex-end">
          <Button variant="outlined" size="small" onClick={onPrevious} disabled={!canGoPrevious}>
            Previous
          </Button>
          <Button variant="contained" size="small" onClick={onNext} disabled={!canGoNext}>
            Next
          </Button>
        </Stack>
      </Stack>
    </Paper>
  );
}
