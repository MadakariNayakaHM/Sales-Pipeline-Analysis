import { List, ListItemButton, ListItemText, Paper, Stack, Typography } from "@mui/material";

const navItems = [
  { id: "upload", label: "Upload and Mapping" },
  { id: "profile", label: "Validation Profile" },
  { id: "proposal", label: "Proposal Approval" },
  { id: "workspace", label: "Analysis Workspace" },
];

export default function Sidebar({ disabled, compact = false }) {
  return (
    <Paper
      elevation={0}
      sx={{
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 3,
        p: 2,
        position: compact ? "static" : { md: "sticky" },
        top: compact ? 0 : { md: 16 },
      }}
    >
      <Stack spacing={0.5} mb={1.5}>
        <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 1 }}>
          Workflow
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Follow each step in sequence.
        </Typography>
      </Stack>
      <List disablePadding>
        {navItems.map((item, index) => (
          <ListItemButton
            key={item.id}
            component="a"
            href={disabled ? undefined : `#${item.id}`}
            disabled={disabled}
            sx={{ mb: 0.5, borderRadius: 2 }}
            onClick={(event) => {
              if (disabled) {
                event.preventDefault();
              }
            }}
          >
            <ListItemText primary={`${index + 1}. ${item.label}`} />
          </ListItemButton>
        ))}
      </List>
      {disabled ? (
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
          Login to unlock workflow navigation.
        </Typography>
      ) : null}
    </Paper>
  );
}
