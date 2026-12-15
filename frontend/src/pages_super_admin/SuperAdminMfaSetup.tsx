import { useEffect, useState } from "react";
import { Alert, Box, Button, CircularProgress, Paper, Stack, TextField, Typography } from "@mui/material";
import { useNavigate } from "react-router-dom";
import { apiUrl } from "../utils/apiUrl";

export default function SuperAdminMfaSetup() {
  const navigate = useNavigate();
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const setupToken = sessionStorage.getItem("superAdminMfaSetupToken") || "";
  useEffect(() => {
    if (!setupToken) { navigate("/login-admin", { replace: true }); return; }
    fetch(apiUrl("/api/auth/super-admin/mfa/setup"), { headers: { Authorization: "Bearer " + setupToken } })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.message || "Unable to start authenticator setup");
        setSecret(body.secret);
      })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Unable to start authenticator setup"))
      .finally(() => setLoading(false));
  }, [navigate, setupToken]);
  const confirm = async () => {
    setSaving(true); setError("");
    try {
      const response = await fetch(apiUrl("/api/auth/super-admin/mfa/confirm"), {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + setupToken },
        body: JSON.stringify({ code: code.trim() }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "Unable to confirm authenticator");
      sessionStorage.removeItem("superAdminMfaSetupToken");
      localStorage.setItem("token", body.token);
      localStorage.setItem("role", body.role);
      localStorage.setItem("username", body.username);
      localStorage.setItem("tokenExpiry", String(Date.now() + 8 * 60 * 60 * 1000));
      navigate("/super-admin/dashboard", { replace: true });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to confirm authenticator"); }
    finally { setSaving(false); }
  };
  return <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center", p: 2, bgcolor: "#f8f9fd" }}>
    <Paper variant="outlined" sx={{ width: "100%", maxWidth: 480, p: { xs: 3, sm: 4 }, borderRadius: 4, borderColor: "#e7eaf2", boxShadow: "0 24px 65px rgba(27,42,82,0.12)" }}>
      <Stack spacing={2.5}>
        <Typography variant="h4" fontWeight={700} sx={{ color: "#4F6CF8" }}>Secure your Super Admin login</Typography>
        <Typography color="text.secondary">Add this setup key to an authenticator app, then enter its current six-digit code. This step is required before the Super Admin workspace opens.</Typography>
        {error && <Alert severity="error">{error}</Alert>}
        {loading ? <CircularProgress size={28} /> : <>
          <TextField fullWidth label="Authenticator setup key" value={secret} InputProps={{ readOnly: true }} />
          <TextField fullWidth label="Six-digit authenticator code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputProps={{ inputMode: "numeric", autoComplete: "one-time-code" }} />
          <Button variant="contained" size="large" disabled={saving || code.length !== 6} onClick={() => void confirm()} sx={{ bgcolor: "#4F6CF8", borderRadius: 2, textTransform: "none" }}>Enable authenticator and continue</Button>
        </>}
        <Button onClick={() => { sessionStorage.removeItem("superAdminMfaSetupToken"); navigate("/login-admin", { replace: true }); }}>Back to login</Button>
      </Stack>
    </Paper>
  </Box>;
}
