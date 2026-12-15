import { useEffect, useState } from "react";
import { Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from "@mui/material";
import AdminPageShell from "../components/admin/AdminPageShell";
import { apiUrl } from "../utils/apiUrl";

type Account = { id: string; username: string; email: string; role: string; status: string; createdAt: string };
type Pending = { account: Account; status: "ACTIVE" | "SUSPENDED" };
export default function SuperAdminManagement() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const load = async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(apiUrl("/api/super-admin/accounts"), { headers: { Authorization: "Bearer " + (localStorage.getItem("token") || "") } });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "Unable to load accounts");
      setAccounts(body.accounts || []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load accounts"); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const changeStatus = async () => {
    if (!pending || reason.trim().length < 8) return;
    setSaving(true); setError("");
    try {
      const response = await fetch(apiUrl("/api/super-admin/accounts/" + pending.account.id), {
        method: "PATCH", headers: { "Content-Type": "application/json", Authorization: "Bearer " + (localStorage.getItem("token") || "") },
        body: JSON.stringify({ status: pending.status, reason: reason.trim() }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "Unable to update account");
      setAccounts((current) => current.map((account) => account.id === body.account.id ? body.account : account));
      setNotice(pending.account.username + " is now " + pending.status.toLowerCase() + ".");
      setPending(null); setReason("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update account"); }
    finally { setSaving(false); }
  };
  return <AdminPageShell title="Admin Management" subtitle="Company accounts and access controls.">
    <Stack spacing={2}>
      <Alert severity="info">Super Admin accounts are created through the secure operator setup command. Account changes are recorded in Audit Logs.</Alert>
      {error && <Alert severity="error">{error}</Alert>}{notice && <Alert severity="success" onClose={() => setNotice("")}>{notice}</Alert>}
      <Box><Button variant="outlined" onClick={() => void load()} disabled={loading}>Refresh</Button></Box>
      {loading ? <CircularProgress size={28} /> : <TableContainer component={Paper} variant="outlined"><Table size="small">
        <TableHead><TableRow><TableCell>Account</TableCell><TableCell>Role</TableCell><TableCell>Status</TableCell><TableCell>Created</TableCell><TableCell align="right">Action</TableCell></TableRow></TableHead>
        <TableBody>{accounts.map((account) => <TableRow key={account.id} hover>
          <TableCell><Typography fontWeight={600}>{account.username}</Typography><Typography variant="caption" color="text.secondary">{account.email}</Typography></TableCell>
          <TableCell>{account.role}</TableCell><TableCell><Chip size="small" label={account.status} color={account.status.toUpperCase() === "ACTIVE" ? "success" : "default"} variant="outlined" /></TableCell>
          <TableCell>{new Date(account.createdAt).toLocaleDateString("en-IN")}</TableCell>
          <TableCell align="right">{account.role === "SUPERADMIN" ? <Typography variant="caption" color="text.secondary">Operator managed</Typography> :
            <Button size="small" color={account.status.toUpperCase() === "ACTIVE" ? "warning" : "primary"}
              onClick={() => { setPending({ account, status: account.status.toUpperCase() === "ACTIVE" ? "SUSPENDED" : "ACTIVE" }); setReason(""); }}>
              {account.status.toUpperCase() === "ACTIVE" ? "Suspend" : "Reactivate"}</Button>}</TableCell>
        </TableRow>)}{accounts.length === 0 && <TableRow><TableCell colSpan={5}>No company accounts found.</TableCell></TableRow>}</TableBody>
      </Table></TableContainer>}
    </Stack>
    <Dialog open={Boolean(pending)} onClose={() => !saving && setPending(null)} fullWidth maxWidth="sm"><DialogTitle>Confirm access change</DialogTitle>
      <DialogContent><Typography sx={{ mb: 2 }}>{pending?.status === "SUSPENDED" ? "Suspend" : "Reactivate"} {pending?.account.username}?</Typography>
        <TextField fullWidth multiline minRows={2} label="Reason" value={reason} onChange={(event) => setReason(event.target.value)} inputProps={{ maxLength: 500 }} helperText="Required for the audit record (8–500 characters)." /></DialogContent>
      <DialogActions><Button onClick={() => setPending(null)} disabled={saving}>Cancel</Button><Button variant="contained" onClick={() => void changeStatus()} disabled={saving || reason.trim().length < 8}>Confirm</Button></DialogActions>
    </Dialog>
  </AdminPageShell>;
}
