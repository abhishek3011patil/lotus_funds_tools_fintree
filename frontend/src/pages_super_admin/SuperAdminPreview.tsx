import { Alert, Box, Button, Card, CardContent, Chip, Grid, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import { Link, Navigate, useParams } from "react-router-dom";
import RoleLayout from "../components/layout/RoleLayout";
import { superAdminNavigation } from "../components/layout/roleNavigation";
import type { SidebarItem } from "../types/sidebar";

const sections = [
  ["dashboard", "Platform Dashboard"],
  ["research-analysts", "RA Governance"],
  ["brokers", "Broker Governance"],
  ["admins", "Admin Management"],
  ["audit-logs", "Audit Logs"],
  ["revenue", "Revenue"],
  ["disclaimers", "Disclaimers"],
  ["notifications", "Notifications"],
  ["settings", "Security Settings"],
] as const;

export const previewNavigation: SidebarItem[] = sections.map(([path, label], index) => ({
  label, path: `/super-admin-preview/${path}`, icon: superAdminNavigation[index].icon,
}));

export const SuperAdminPreviewLayout = () => <RoleLayout items={previewNavigation} />;

const examples: Record<string, { description: string; columns: string[]; rows: string[][] }> = {
  "research-analysts": {
    description: "Search analysts, inspect verification and subscription status, and review governance history.",
    columns: ["Research analyst", "Verification", "Subscription", "Action"],
    rows: [["Sample Research", "Verified", "Active", "View profile"], ["Example Advisory", "Pending", "Trial", "Review"], ["Demo Markets", "Suspended", "Expired", "View history"]],
  },
  brokers: {
    description: "Review broker accounts, document approvals, delivery failures, and account history.",
    columns: ["Broker", "Verification", "Delivery", "Action"],
    rows: [["Example Securities", "Verified", "Healthy", "View profile"], ["Sample Broking", "Pending", "2 failures", "Review"], ["Demo Exchange", "Suspended", "Paused", "View history"]],
  },
  admins: {
    description: "See company accounts and review suspension and reactivation workflows.",
    columns: ["Account", "Role", "Status", "Action"],
    rows: [["operations.admin", "Admin", "Active", "Suspend"], ["review.employee", "Employee", "Active", "Suspend"], ["superadmin", "Super Admin", "Active", "Operator managed"]],
  },
  "audit-logs": {
    description: "Filter activity by actor, module, action, outcome, and date. Export an audit trail.",
    columns: ["Time", "Actor", "Action", "Target"],
    rows: [["Today 10:30", "operations.admin", "Document verified", "Sample Research"], ["Today 09:15", "superadmin", "Account reactivated", "review.employee"]],
  },
  revenue: {
    description: "Review payments, subscriptions, renewals, refunds, and reconciliation status.",
    columns: ["Period", "Paid orders", "Active subscriptions", "Reconciliation"],
    rows: [["This month", "Example 24", "Example 18", "Pending integration"], ["Last month", "Example 20", "Example 16", "Pending integration"]],
  },
  disclaimers: {
    description: "Review disclaimer versions and prepare activation for future publications.",
    columns: ["Version", "Status", "Effective date", "Action"],
    rows: [["Draft v2", "Draft", "Not scheduled", "Review"], ["Sample v1", "Active", "Example date", "View history"]],
  },
  notifications: {
    description: "Review account, billing, support, and delivery events in one place.",
    columns: ["Event", "Source", "Status", "Action"],
    rows: [["Broker delivery failed", "Messaging", "Unread", "Review"], ["Support request opened", "Helpdesk", "Read", "Open"]],
  },
  settings: {
    description: "Review security settings and the planned controls for company access.",
    columns: ["Setting", "Current preview", "Purpose"],
    rows: [["Password", "Managed in account", "Protect Super Admin access"], ["Authenticator MFA", "Before production", "Second sign-in factor"], ["Session duration", "8 hours", "Limit access lifetime"]],
  },
};

export function SuperAdminPreviewPage() {
  const { section = "dashboard" } = useParams();
  const entry = sections.find(([path]) => path === section);
  if (!entry) return <Navigate to="/super-admin-preview/dashboard" replace />;
  const details = examples[section];
  return <Box>
    <Typography variant="h4" fontWeight={750} sx={{ mb: 1 }}>{entry[1]}</Typography>
    <Alert severity="info" sx={{ mb: 3 }}>Preview with sample data. Sign in to use live records and account actions.</Alert>
    {section === "dashboard" ? <Stack spacing={3}>
      <Typography color="text.secondary">Platform activity and shortcuts across all Super Admin modules.</Typography>
      <Grid container spacing={2}>{[
        ["Active admins", "4", "admins"], ["Active analysts", "82", "research-analysts"],
        ["Active brokers", "17", "brokers"], ["Open support requests", "12", "notifications"],
        ["Paid orders", "24", "revenue"], ["Audit events today", "36", "audit-logs"],
      ].map(([label, value, path]) => <Grid key={label} size={{ xs: 12, sm: 6, lg: 4 }}>
        <Card component={Link} to={`/super-admin-preview/${path}`} variant="outlined" sx={{ display: "block", textDecoration: "none", color: "inherit" }}>
          <CardContent><Typography color="text.secondary">{label}</Typography><Typography variant="h4" fontWeight={750}>{value}</Typography></CardContent>
        </Card>
      </Grid>)}</Grid>
      <Paper variant="outlined" sx={{ p: 2 }}><Typography variant="h6">Recent activity</Typography><Typography color="text.secondary">Example account review and broker delivery events appear here.</Typography></Paper>
    </Stack> : <Stack spacing={2}>
      <Typography color="text.secondary">{details.description}</Typography>
      <TableContainer component={Paper} variant="outlined"><Table size="small"><TableHead><TableRow>
        {details.columns.map((column) => <TableCell key={column} sx={{ fontWeight: 700 }}>{column}</TableCell>)}
      </TableRow></TableHead><TableBody>{details.rows.map((row) => <TableRow key={row.join("|")}>
        {row.map((value, index) => <TableCell key={`${index}-${value}`}>{index === row.length - 1 && section !== "settings" ? <Chip label={value} size="small" variant="outlined" /> : value}</TableCell>)}
      </TableRow>)}</TableBody></Table></TableContainer>
      <Box><Button component={Link} to="/login-admin" variant="outlined">Sign in for live workspace</Button></Box>
    </Stack>}
  </Box>;
}
