import { Alert } from "@mui/material";

export default function StatusBanner({ type = "info", message }) {
  if (!message) {
    return null;
  }

  return (
    <Alert severity={type === "error" ? "error" : type === "warning" ? "warning" : type === "success" ? "success" : "info"}>
      {message}
    </Alert>
  );
}
