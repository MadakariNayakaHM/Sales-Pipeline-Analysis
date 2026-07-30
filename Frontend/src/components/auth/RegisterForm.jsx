import { Box, Button, Stack, TextField, Typography } from "@mui/material";

export default function RegisterForm({ fullName, email, password, onChange, onSubmit, onSwitch, loading }) {
  return (
    <Box sx={{ maxWidth: 560, mt: 1 }}>
      <Stack spacing={2}>
        <Stack spacing={0.5}>
          <Typography variant="h5">Create Account</Typography>
          <Typography variant="body2" color="text.secondary">
            Register once to securely save and manage analysis sessions.
          </Typography>
        </Stack>

        <TextField
          label="Full Name"
          value={fullName}
          onChange={(event) => onChange("full_name", event.target.value)}
          placeholder="Priya Verma"
          autoComplete="name"
          fullWidth
        />

        <TextField
          label="Email"
          value={email}
          onChange={(event) => onChange("email", event.target.value)}
          placeholder="you@company.com"
          autoComplete="email"
          fullWidth
        />

        <TextField
          type="password"
          label="Password"
          value={password}
          onChange={(event) => onChange("password", event.target.value)}
          placeholder="Minimum 8 characters"
          autoComplete="new-password"
          fullWidth
        />

        <Button variant="contained" onClick={onSubmit} disabled={loading}>
          {loading ? "Creating..." : "Create Account"}
        </Button>

        <Typography variant="body2" color="text.secondary">
          Already have an account?{" "}
          <Button size="small" variant="text" onClick={onSwitch} sx={{ minWidth: "unset", p: 0 }}>
            Switch to login
          </Button>
        </Typography>
      </Stack>
    </Box>
  );
}
