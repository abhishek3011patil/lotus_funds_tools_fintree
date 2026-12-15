import { Alert, Button, Stack } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import AdminPageShell from "../components/admin/AdminPageShell";

export default function SuperAdminBrokerManagement() {
  return <AdminPageShell title="Broker Governance" subtitle="Review brokers through the live administration workflows.">
    <Stack spacing={2}>
      <Alert severity="info">Broker records, verification, and account actions are available in the Admin workspace.</Alert>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
        <Button component={RouterLink} to="/admin/dashboard" variant="contained">Open broker directory</Button>
        <Button component={RouterLink} to="/admin/approval" variant="outlined">Review approvals</Button>
      </Stack>
    </Stack>
  </AdminPageShell>;
}
