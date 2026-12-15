import { useEffect, useState } from "react";
import { Alert, Box, Button, Card, CardContent, CircularProgress, Grid, Stack, Typography } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import AdminPageShell from "../components/admin/AdminPageShell";
import { apiUrl } from "../utils/apiUrl";

type Summary = {
  activeAdmins: number; activeEmployees: number; openSupportRequests: number;
  failedBrokerDeliveries: number; paidOrders: number; auditEvents24h: number;
};
type Event = { id: string; createdAt: string; adminName: string; action: string; module: string; targetEntity: string };
const fmt = (value: string) => new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export default function SuperAdminDashboard() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(apiUrl("/api/super-admin/summary"), {
        headers: { Authorization: "Bearer " + (localStorage.getItem("token") || "") },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to load platform summary");
      setSummary(data.summary); setEvents(data.recentEvents || []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load platform summary"); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const metrics = summary ? [
    ["Active admins", summary.activeAdmins, "/super-admin/admins"],
    ["Active employees", summary.activeEmployees, "/super-admin/admins"],
    ["Open support requests", summary.openSupportRequests, "/admin/support-requests"],
    ["Failed broker deliveries", summary.failedBrokerDeliveries, "/admin/calls-log"],
    ["Paid orders", summary.paidOrders, "/admin/billing"],
    ["Audit events · 24h", summary.auditEvents24h, "/super-admin/audit-logs"],
  ] as const : [];
  return <AdminPageShell title="Platform Dashboard" subtitle="Live operational counts and recent activity across Tarkashh.">
    <Stack spacing={3}>
      <Box><Button variant="outlined" onClick={() => void load()} disabled={loading}>Refresh</Button></Box>
      {error && <Alert severity="error">{error}</Alert>}
      {loading && <CircularProgress size={28} />}
      {!loading && summary && <Grid container spacing={2}>{metrics.map(([label, value, href]) =>
        <Grid key={label} size={{ xs: 12, sm: 6, lg: 4 }}><Card variant="outlined" component={RouterLink} to={href}
          sx={{ display: "block", textDecoration: "none", color: "inherit", height: "100%", borderColor: "#e2e8f0", "&:hover": { borderColor: "#4f66f5", bgcolor: "#f8faff" } }}>
          <CardContent><Typography color="text.secondary" variant="body2">{label}</Typography><Typography variant="h4" fontWeight={750} sx={{ mt: 1, color: "#14213d" }}>{value}</Typography></CardContent>
        </Card></Grid>)}</Grid>}
      {!loading && <Card variant="outlined"><CardContent><Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
        <Typography variant="h6" fontWeight={700}>Recent admin activity</Typography>
        <Button component={RouterLink} to="/super-admin/audit-logs">View audit logs</Button></Stack>
        {events.length === 0 ? <Typography color="text.secondary">No recent activity.</Typography> :
          <Stack divider={<Box sx={{ borderBottom: "1px solid #e2e8f0" }} />}>{events.map((event) =>
            <Box key={event.id} sx={{ display: "flex", justifyContent: "space-between", gap: 2, py: 1.5 }}>
              <Box><Typography fontWeight={600}>{event.action.replaceAll("_", " ")}</Typography>
                <Typography variant="body2" color="text.secondary">{event.adminName || "System"} · {event.module} · {event.targetEntity || "—"}</Typography></Box>
              <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>{fmt(event.createdAt)}</Typography>
            </Box>)}</Stack>}
      </CardContent></Card>}
    </Stack>
  </AdminPageShell>;
}
