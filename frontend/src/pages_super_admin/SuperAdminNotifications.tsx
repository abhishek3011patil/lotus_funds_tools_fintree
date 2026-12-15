import { Alert, Button, Stack } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import AdminPageShell from "../components/admin/AdminPageShell";
const SuperAdminNotifications = () => <AdminPageShell title="Notifications" subtitle="Review company account notifications."><Stack spacing={2}><Alert severity="info">Notifications are available in the Admin workspace.</Alert><Button component={RouterLink} to="/admin/notifications" variant="contained" sx={{ alignSelf: "flex-start" }}>Open notifications</Button></Stack></AdminPageShell>;
export default SuperAdminNotifications;
