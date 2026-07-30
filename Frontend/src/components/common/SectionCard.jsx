import { Card, CardContent, Stack, Typography } from "@mui/material";

export default function SectionCard({ title, subtitle, children, actions }) {
  return (
    <Card elevation={0} sx={{ border: "1px solid", borderColor: "divider", borderRadius: 3 }}>
      <CardContent sx={{ p: { xs: 2, md: 2.5 }, "&:last-child": { pb: { xs: 2, md: 2.5 } } }}>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} justifyContent="space-between" alignItems={{ xs: "flex-start", sm: "center" }} mb={2}>
          <Stack spacing={0.5}>
            <Typography variant="h6">{title}</Typography>
            {subtitle ? (
              <Typography variant="body2" color="text.secondary">
                {subtitle}
              </Typography>
            ) : null}
          </Stack>
          {actions ? <Stack direction="row" spacing={1} flexWrap="wrap">{actions}</Stack> : null}
        </Stack>
        <Stack spacing={2}>{children}</Stack>
      </CardContent>
    </Card>
  );
}
