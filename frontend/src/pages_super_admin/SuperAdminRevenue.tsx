import { Alert, Button, Stack } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import AdminPageShell from "../components/admin/AdminPageShell";
const SuperAdminRevenue = () => <AdminPageShell title="Subscription & Revenue" subtitle="Review the platform's recorded payments and subscriptions."><Stack spacing={2}><Alert severity="info">The billing review shows stored records. Provider reconciliation and revenue reporting are not yet available.</Alert><Button component={RouterLink} to="/admin/billing" variant="contained" sx={{ alignSelf: "flex-start" }}>Open billing records</Button></Stack></AdminPageShell>;
export default SuperAdminRevenue;
