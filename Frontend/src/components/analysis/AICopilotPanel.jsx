import { Alert, Button, Chip, Paper, Stack, TextField, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import SectionCard from "../common/SectionCard";
import { sessionCopilot } from "../../lib/api";

function bulletList(items) {
  if (!Array.isArray(items) || !items.length) {
    return "None";
  }

  return items.map((item) => `- ${item}`).join("\n");
}

export default function AICopilotPanel({
  token,
  baseUrl,
  sessionId,
  session,
  aiOptions,
  onStatus,
}) {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    setHistory([]);
  }, [sessionId]);

  async function handleAsk() {
    const prompt = question.trim();
    if (!prompt) {
      onStatus?.("warning", "Enter a question for AI Copilot.");
      return;
    }

    setLoading(true);
    try {
      const response = await sessionCopilot({
        token,
        baseUrl,
        sessionId,
        body: {
          question: prompt,
          ai_options: aiOptions,
        },
      });

      setHistory((prev) => [
        {
          question: response.question,
          answer: response?.copilot?.answer || "",
          key_points: response?.copilot?.key_points || [],
          risk_flags: response?.copilot?.risk_flags || [],
          ai: response?.ai,
        },
        ...prev,
      ].slice(0, 8));
      setQuestion("");
      onStatus?.("success", "AI copilot response generated.");
    } catch (error) {
      onStatus?.("error", `Copilot failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <SectionCard
      title="AI Copilot"
      subtitle="Ask focused follow-up questions while reviewing this workspace session."
      actions={
        <Button variant="contained" onClick={handleAsk} disabled={loading || !sessionId}>
          {loading ? "Thinking..." : "Ask Copilot"}
        </Button>
      }
    >
      {!sessionId ? (
        <Alert severity="info">Open any saved session first, then ask Copilot.</Alert>
      ) : (
        <Stack direction="row" spacing={1} flexWrap="wrap">
          <Chip size="small" label={`Session: ${sessionId}`} />
          <Chip size="small" variant="outlined" label={`Dataset: ${session?.dataset?.name || "Unknown"}`} />
          <Chip size="small" variant="outlined" label={`Analysis: ${session?.calculation_type || "-"}`} />
        </Stack>
      )}

      <TextField
        label="Ask a question"
        placeholder="Example: What is the biggest risk before final acceptance?"
        value={question}
        onChange={(event) => setQuestion(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            handleAsk();
          }
        }}
        multiline
        minRows={2}
        fullWidth
      />

      {!history.length && sessionId ? (
        <Typography variant="body2" color="text.secondary">
          No AI Q&A yet. Ask the copilot about evidence, risk flags, or next actions.
        </Typography>
      ) : null}

      <Stack spacing={1.5}>
        {history.map((item, index) => (
          <Paper key={`copilot-${index}`} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
            <Stack spacing={1}>
              <Typography variant="subtitle2">Q: {item.question}</Typography>
              <Typography variant="body2">{item.answer}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "pre-line" }}>
                Key points{"\n"}{bulletList(item.key_points)}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "pre-line" }}>
                Risk flags{"\n"}{bulletList(item.risk_flags)}
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap">
                <Chip size="small" label={`Provider: ${item?.ai?.provider || "fallback"}`} />
                <Chip size="small" variant="outlined" label={`Model: ${item?.ai?.model || "deterministic"}`} />
              </Stack>
            </Stack>
          </Paper>
        ))}
      </Stack>
    </SectionCard>
  );
}
