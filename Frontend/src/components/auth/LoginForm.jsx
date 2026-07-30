import { Box, Button, Stack, TextField, Typography } from "@mui/material";

export default function LoginForm({ email, password, onChange, onSubmit, onSwitch, loading }) {
  return (
    <Box sx={{ maxWidth: 480, mt: 1 }}>
      <Stack spacing={2}>
        <Stack spacing={0.5}>
          <Typography variant="h5">Welcome Back</Typography>
          <Typography variant="body2" color="text.secondary">
            Sign in to continue your analytics workflow.
          </Typography>
        </Stack>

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
          placeholder="Enter your password"
          autoComplete="current-password"
          fullWidth
        />

        <Button variant="contained" onClick={onSubmit} disabled={loading}>
          {loading ? "Signing In..." : "Login"}
        </Button>

        <Typography variant="body2" color="text.secondary">
          New here?{" "}
          <Button size="small" variant="text" onClick={onSwitch} sx={{ minWidth: "unset", p: 0 }}>
            Create an account
          </Button>
        </Typography>
      </Stack>
    </Box>
  );
}
