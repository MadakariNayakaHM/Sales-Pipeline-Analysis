import { useMemo } from "react";
import {
  Alert,
  Button,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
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
import { CANONICAL_FIELDS } from "../../lib/csv";
import SectionCard from "../common/SectionCard";

export default function UploadPanel({
  selectedFile,
  onFileChange,
  datasetName,
  onDatasetNameChange,
  headers,
  previewRows,
  mapping,
  onMappingChange,
  onIngest,
  onReupload,
  canReupload,
  loading,
}) {
  const requiredFields = useMemo(
    () => ["deal_id", "deal_name", "amount", "stage", "created_at", "owner", "region"],
    []
  );

  const missingFields = requiredFields.filter((field) => !mapping[field]);
  const limitedPreviewRows = (previewRows || []).slice(0, 5);

  return (
    <SectionCard
      title="Upload and Mapping"
      subtitle="Import CSV data, review header mapping, and ingest into canonical schema."
      actions={
        <Stack direction="row" spacing={1}>
          <Button variant="contained" onClick={onIngest} disabled={loading || !selectedFile}>
            {loading ? "Ingesting..." : "Ingest Dataset"}
          </Button>
          <Button
            variant="outlined"
            onClick={onReupload}
            disabled={loading || !selectedFile || !canReupload}
          >
            {loading ? "Uploading..." : "Upload Updated Version"}
          </Button>
        </Stack>
      }
    >
      <Grid container spacing={2}>
        <Grid item xs={12} md={6}>
          <TextField
            label="Dataset Name"
            value={datasetName}
            onChange={(event) => onDatasetNameChange(event.target.value)}
            placeholder="Q3 Pipeline Export"
            fullWidth
          />
        </Grid>

        <Grid item xs={12} md={6}>
          <Stack spacing={1}>
            <Typography variant="body2" color="text.secondary">CSV File</Typography>
            <Button variant="outlined" component="label">
              Choose File
              <input
                hidden
                type="file"
                accept=".csv"
                onChange={(event) => onFileChange(event.target.files?.[0] || null)}
              />
            </Button>
            {selectedFile ? (
              <Typography variant="caption" color="text.secondary">Selected file: {selectedFile.name}</Typography>
            ) : null}
          </Stack>
        </Grid>
      </Grid>

      {headers.length > 0 ? (
        <Grid container spacing={1.5}>
          {CANONICAL_FIELDS.map((field) => (
            <Grid item xs={12} sm={6} md={3} key={field}>
              <FormControl fullWidth size="small">
                <InputLabel>{requiredFields.includes(field) ? `${field} *` : field}</InputLabel>
                <Select
                  label={requiredFields.includes(field) ? `${field} *` : field}
                  value={mapping[field] || ""}
                  onChange={(event) => onMappingChange(field, event.target.value)}
                >
                  <MenuItem value="">Unmapped</MenuItem>
                  {headers.map((header) => (
                    <MenuItem value={header} key={header}>
                      {header}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          ))}
        </Grid>
      ) : null}

      {missingFields.length ? (
        <Alert severity="warning">Missing required mappings: {missingFields.join(", ")}</Alert>
      ) : (
        <Alert severity="success">Required mappings are complete.</Alert>
      )}

      {limitedPreviewRows.length > 0 ? (
        <>
          <Typography variant="caption" color="text.secondary">
            Showing first 5 rows only.
          </Typography>
          <TableContainer sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2, overflow: "hidden" }}>
            <Table size="small" sx={{ tableLayout: "fixed" }}>
            <TableHead>
              <TableRow>
                {headers.map((header) => (
                  <TableCell key={header} sx={{ fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {header}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {limitedPreviewRows.map((row, index) => (
                <TableRow key={`row-${index}`}>
                  {headers.map((header) => (
                    <TableCell key={`${index}-${header}`} sx={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {String(row[header] ?? "")}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
            </Table>
          </TableContainer>
        </>
      ) : null}
    </SectionCard>
  );
}
