import { Alert, Button, Stack } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import AdminPageShell from "../components/admin/AdminPageShell";

export default function SuperAdminRAManagement() {
  return <AdminPageShell title="RA Governance" subtitle="Review research analysts through the live administration workflows.">
    <Stack spacing={2}>
      <Alert severity="info">RA records, verification, and account actions are available in the Admin workspace.</Alert>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
        <Button component={RouterLink} to="/admin/dashboard" variant="contained">Open RA directory</Button>
        <Button component={RouterLink} to="/admin/approval" variant="outlined">Review approvals</Button>
      </Stack>
    </Stack>
  </AdminPageShell>;
}
