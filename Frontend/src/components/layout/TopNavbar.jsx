import { AppBar, Box, Button, Chip, Stack, Toolbar, Typography } from "@mui/material";

export default function TopNavbar({ currentUser, onLogout }) {
  return (
    <AppBar position="static" color="inherit" elevation={0} sx={{ borderRadius: 3, border: "1px solid", borderColor: "divider" }}>
      <Toolbar sx={{ justifyContent: "space-between", gap: 2, flexWrap: "wrap" }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Box>
          <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 1.2 }}>
            Aggroso
          </Typography>
          <Typography variant="h6">Retrospective Analytics Workbench</Typography>
          </Box>
        </Stack>

        {currentUser ? (
          <Stack direction="row" spacing={1} alignItems="center">
            <Chip label={currentUser.full_name} color="primary" variant="outlined" title={currentUser.email} />
            <Button variant="outlined" onClick={onLogout}>Logout</Button>
          </Stack>
        ) : (
          <Typography variant="body2" color="text.secondary">Sign in to access dataset and analysis modules.</Typography>
        )}
      </Toolbar>
    </AppBar>
  );
}
