import {
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  Grid,
  InputLabel,
  Menu,
  MenuItem,
  Pagination,
  Paper,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import SectionCard from "../common/SectionCard";
import { getSession, listSessions } from "../../lib/api";

function statusColor(status) {
  if (status === "saved") {
    return "success";
  }

  if (status === "stale") {
    return "warning";
  }

  return "default";
}

export default function SavedSessionsPanel({
  token,
  baseUrl,
  refreshSignal,
  onSessionLoaded,
  onStatus,
}) {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");
  const [datasetQueryInput, setDatasetQueryInput] = useState("");
  const [datasetQuery, setDatasetQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    total_pages: 0,
    total_count: 0,
    limit: 10,
  });
  const [selectedSessionIds, setSelectedSessionIds] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareItems, setCompareItems] = useState([]);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareExportLoading, setCompareExportLoading] = useState(false);
  const [exportAnchorEl, setExportAnchorEl] = useState(null);
  const [exportSessionId, setExportSessionId] = useState(null);
  const [exportLoadingSessionId, setExportLoadingSessionId] = useState(null);

  const canLoad = Boolean(token && baseUrl);

  async function fetchSessions({ nextPage = page, nextStatus = statusFilter, nextQuery = datasetQuery } = {}) {
    if (!canLoad) {
      setSessions([]);
      setPagination({ page: 1, total_pages: 0, total_count: 0, limit: 10 });
      return;
    }

    setLoading(true);
    try {
      const response = await listSessions({
        token,
        baseUrl,
        status: nextStatus,
        page: nextPage,
        limit: 10,
        query: nextQuery,
      });
      setSessions(response.sessions || []);
      setPagination(
        response.pagination || { page: 1, total_pages: 0, total_count: 0, limit: 10 }
      );
    } catch (error) {
      if (onStatus) {
        onStatus("error", `Loading sessions failed: ${error.message}`);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchSessions({ nextPage: 1 });
  }, [token, baseUrl]);

  useEffect(() => {
    fetchSessions({ nextPage: 1 });
  }, [refreshSignal]);

  useEffect(() => {
    const visibleIds = new Set(sessions.map((session) => session.session_id));
    setSelectedSessionIds((prev) => prev.filter((id) => visibleIds.has(id)).slice(0, 2));
  }, [sessions]);

  const summaryText = useMemo(() => {
    if (!pagination.total_count) {
      return "No sessions found for current filters.";
    }

    return `${pagination.total_count} session(s) found`;
  }, [pagination.total_count]);

  async function handleOpen(sessionId, targetSection = "workspace") {
    setLoading(true);
    try {
      const response = await getSession({ token, baseUrl, sessionId });
      if (onSessionLoaded) {
        onSessionLoaded(response, targetSection);
      }
      if (onStatus) {
        onStatus("success", "Saved session loaded.");
      }
    } catch (error) {
      if (onStatus) {
        onStatus("error", `Open saved session failed: ${error.message}`);
      }
    } finally {
      setLoading(false);
    }
  }

  function interpretationCount(interpretation) {
    const observations = interpretation?.observations?.length || 0;
    const correlations = interpretation?.correlations?.length || 0;
    const hypotheses = interpretation?.hypotheses?.length || 0;

    return {
      observations,
      correlations,
      hypotheses,
      total: observations + correlations + hypotheses,
    };
  }

  async function handleCompare() {
    if (selectedSessionIds.length !== 2) {
      if (onStatus) {
        onStatus("warning", "Select exactly two sessions to compare.");
      }
      return;
    }

    setCompareLoading(true);
    try {
      const [first, second] = await Promise.all(
        selectedSessionIds.map((sessionId) => getSession({ token, baseUrl, sessionId }))
      );

      const compared = [first, second].map((item) => ({
        ...item,
        interpretation_count: interpretationCount(item?.interpretation),
        evidence_count: Array.isArray(item?.evidence_table) ? item.evidence_table.length : 0,
        chart_points: Array.isArray(item?.chart?.series) ? item.chart.series.length : 0,
        metric: item?.session?.deterministic_result?.current?.metric || "-",
      }));

      setCompareItems(compared);
      setCompareOpen(true);
    } catch (error) {
      if (onStatus) {
        onStatus("error", `Compare failed: ${error.message}`);
      }
    } finally {
      setCompareLoading(false);
    }
  }

  function toggleSelection(sessionId) {
    setSelectedSessionIds((prev) => {
      if (prev.includes(sessionId)) {
        return prev.filter((id) => id !== sessionId);
      }

      if (prev.length >= 2) {
        return [prev[1], sessionId];
      }

      return [...prev, sessionId];
    });
  }

  function parseFilename(contentDispositionHeader, fallbackName) {
    if (!contentDispositionHeader) {
      return fallbackName;
    }

    const match = contentDispositionHeader.match(/filename="?([^";]+)"?/i);
    return match?.[1] || fallbackName;
  }

  async function handleExport(sessionId, format, finalizedOnly = false) {
    setExportLoadingSessionId(sessionId);
    setExportAnchorEl(null);

    try {
      const response = await fetch(
        `${baseUrl}/analysis/sessions/${sessionId}/export?format=${encodeURIComponent(format)}&finalized_only=${finalizedOnly ? "true" : "false"}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload?.error || `Export failed with status ${response.status}`);
      }

      const blob = await response.blob();
      const fallback = `session-${sessionId}-${format}.${format === "csv" ? "csv" : "json"}`;
      const filename = parseFilename(response.headers.get("content-disposition"), fallback);
      const objectUrl = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(objectUrl);

      if (onStatus) {
        onStatus("success", `Exported ${format.toUpperCase()} package.`);
      }
    } catch (error) {
      if (onStatus) {
        onStatus("error", `Export failed: ${error.message}`);
      }
    } finally {
      setExportLoadingSessionId(null);
    }
  }

  async function handleCompareExport(format, finalizedOnly = false) {
    if (selectedSessionIds.length !== 2) {
      if (onStatus) {
        onStatus("warning", "Select exactly two sessions to export comparison.");
      }
      return;
    }

    setCompareExportLoading(true);
    try {
      const response = await fetch(
        `${baseUrl}/analysis/sessions/compare/export?session_ids=${encodeURIComponent(
          selectedSessionIds.join(",")
        )}&format=${encodeURIComponent(format)}&finalized_only=${finalizedOnly ? "true" : "false"}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload?.error || `Compare export failed with status ${response.status}`);
      }

      const blob = await response.blob();
      const fallback = `compare-${selectedSessionIds.join("-")}-${format}.${format === "csv" ? "csv" : "json"}`;
      const filename = parseFilename(response.headers.get("content-disposition"), fallback);
      const objectUrl = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(objectUrl);

      if (onStatus) {
        onStatus("success", `Exported compare ${format.toUpperCase()} package.`);
      }
    } catch (error) {
      if (onStatus) {
        onStatus("error", `Compare export failed: ${error.message}`);
      }
    } finally {
      setCompareExportLoading(false);
    }
  }

  return (
    <SectionCard
      title="Saved Sessions"
      subtitle="Filter by status, search across datasets, and reopen any previous analysis."
      actions={
        <Stack direction="row" spacing={1}>
          <Button
            variant="contained"
            onClick={handleCompare}
            disabled={compareLoading || loading || selectedSessionIds.length !== 2}
          >
            Compare 2 Sessions
          </Button>
          <Button variant="outlined" onClick={() => fetchSessions()} disabled={loading || !canLoad}>
            Refresh
          </Button>
        </Stack>
      }
    >
      <Stack direction={{ xs: "column", md: "row" }} spacing={1.25}>
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel id="session-status-filter-label">Status</InputLabel>
          <Select
            labelId="session-status-filter-label"
            label="Status"
            value={statusFilter}
            onChange={(event) => {
              const value = event.target.value;
              setStatusFilter(value);
              setPage(1);
              fetchSessions({ nextPage: 1, nextStatus: value });
            }}
          >
            <MenuItem value="all">All</MenuItem>
            <MenuItem value="saved">Saved</MenuItem>
            <MenuItem value="draft">Draft</MenuItem>
            <MenuItem value="stale">Stale</MenuItem>
          </Select>
        </FormControl>

        <TextField
          size="small"
          label="Search dataset"
          placeholder="e.g. Q3 pipeline"
          value={datasetQueryInput}
          onChange={(event) => setDatasetQueryInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              const nextQuery = datasetQueryInput.trim();
              setDatasetQuery(nextQuery);
              setPage(1);
              fetchSessions({ nextPage: 1, nextQuery });
            }
          }}
          sx={{ flex: 1, minWidth: 220 }}
        />

        <Button
          variant="contained"
          onClick={() => {
            const nextQuery = datasetQueryInput.trim();
            setDatasetQuery(nextQuery);
            setPage(1);
            fetchSessions({ nextPage: 1, nextQuery });
          }}
          disabled={loading || !canLoad}
        >
          Search
        </Button>
      </Stack>

      <Typography variant="caption" color="text.secondary">
        {summaryText}
      </Typography>

      {!sessions.length ? (
        <Typography variant="body2" color="text.secondary">
          No sessions yet for this filter.
        </Typography>
      ) : null}

      {sessions.length ? (
        <TableContainer sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2, overflow: "hidden" }}>
          <Table size="small" sx={{ tableLayout: "fixed" }}>
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox" sx={{ fontWeight: 600 }}>Compare</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Dataset</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Analysis</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Saved At</TableCell>
                <TableCell align="right" sx={{ fontWeight: 600 }}>Action</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {sessions.map((session) => (
                <TableRow key={session.session_id}>
                  <TableCell padding="checkbox">
                    <Checkbox
                      size="small"
                      checked={selectedSessionIds.includes(session.session_id)}
                      onChange={() => toggleSelection(session.session_id)}
                    />
                  </TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {session?.dataset?.name || "Unknown"}
                  </TableCell>
                  <TableCell>{session.calculation_type}</TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap">
                      <Chip size="small" label={session.status} color={statusColor(session.status)} />
                      <Chip size="small" label={session.stale_status} variant="outlined" />
                    </Stack>
                  </TableCell>
                  <TableCell>
                    {session.saved_at ? new Date(session.saved_at).toLocaleString() : "-"}
                  </TableCell>
                  <TableCell align="right">
                    <Stack direction="row" spacing={1} justifyContent="flex-end">
                      <Button
                        size="small"
                        variant="contained"
                        onClick={() => handleOpen(session.session_id, "workspace")}
                        disabled={loading || exportLoadingSessionId === session.session_id}
                      >
                        Open
                      </Button>
                      <Button
                        size="small"
                        variant="text"
                        onClick={(event) => {
                          setExportAnchorEl(event.currentTarget);
                          setExportSessionId(session.session_id);
                        }}
                        disabled={loading || exportLoadingSessionId === session.session_id}
                      >
                        {exportLoadingSessionId === session.session_id ? "Exporting..." : "Export"}
                      </Button>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : null}

      <Menu
        anchorEl={exportAnchorEl}
        open={Boolean(exportAnchorEl)}
        onClose={() => setExportAnchorEl(null)}
      >
        <MenuItem onClick={() => handleExport(exportSessionId, "json")}>Export JSON</MenuItem>
        <MenuItem onClick={() => handleExport(exportSessionId, "csv")}>Export CSV Evidence</MenuItem>
        <MenuItem onClick={() => handleExport(exportSessionId, "report")}>Export Report Payload</MenuItem>
        <MenuItem onClick={() => handleExport(exportSessionId, "report", true)}>
          Export Finalized Report
        </MenuItem>
      </Menu>

      {pagination.total_pages > 1 ? (
        <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1.25}>
          <Typography variant="caption" color="text.secondary">
            Page {pagination.page} of {pagination.total_pages}
          </Typography>
          <Pagination
            color="primary"
            shape="rounded"
            page={page}
            count={pagination.total_pages}
            onChange={(_event, value) => {
              setPage(value);
              fetchSessions({ nextPage: value });
            }}
          />
        </Stack>
      ) : null}

      <Dialog
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        fullWidth
        maxWidth="lg"
      >
        <DialogTitle>Session Comparison</DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2}>
            {compareItems.map((item) => (
              <Grid item xs={12} md={6} key={item?.session?.session_id}>
                <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
                  <Stack spacing={1}>
                    <Typography variant="subtitle1" fontWeight={700}>
                      {item?.session?.dataset?.name || "Unknown Dataset"}
                    </Typography>
                    <Stack direction="row" spacing={1} flexWrap="wrap">
                      <Chip size="small" label={`Status: ${item?.session?.status || "-"}`} />
                      <Chip size="small" label={`Stale: ${item?.session?.stale_status || "-"}`} variant="outlined" />
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      Analysis: {item?.session?.calculation_type || "-"}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Metric: {item.metric}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Evidence rows: {item.evidence_count}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Chart points: {item.chart_points}
                    </Typography>
                    <Box sx={{ pt: 0.5 }}>
                      <Typography variant="caption" color="text.secondary">
                        Interpretation Counts
                      </Typography>
                      <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mt: 0.75 }}>
                        <Chip size="small" label={`Obs ${item.interpretation_count.observations}`} />
                        <Chip size="small" label={`Corr ${item.interpretation_count.correlations}`} />
                        <Chip size="small" label={`Hyp ${item.interpretation_count.hypotheses}`} />
                        <Chip size="small" label={`Total ${item.interpretation_count.total}`} color="info" />
                      </Stack>
                    </Box>
                  </Stack>
                </Paper>
              </Grid>
            ))}
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button
            variant="outlined"
            onClick={() => handleCompareExport("report")}
            disabled={compareExportLoading}
          >
            {compareExportLoading ? "Exporting..." : "Export Compare Report"}
          </Button>
          <Button
            variant="outlined"
            onClick={() => handleCompareExport("report", true)}
            disabled={compareExportLoading}
          >
            Export Finalized Compare
          </Button>
          <Button
            variant="outlined"
            onClick={() => handleCompareExport("csv")}
            disabled={compareExportLoading}
          >
            Export Compare CSV
          </Button>
          <Button onClick={() => setCompareOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </SectionCard>
  );
}
