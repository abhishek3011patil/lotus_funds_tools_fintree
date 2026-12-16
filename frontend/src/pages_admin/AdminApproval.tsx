import { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import InputAdornment from "@mui/material/InputAdornment";
import SearchIcon from "@mui/icons-material/Search";
import Pagination from "@mui/material/Pagination";
import PaginationItem from "@mui/material/PaginationItem";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogActions from "@mui/material/DialogActions";
import { useNavigate } from "react-router-dom";
import AccessTimeIcon from "@mui/icons-material/AccessTime";

import AdminFilter, { type AdminFilterValue } from "../assets/adminFilter";
import { openAuthenticatedUploads } from "../utils/authenticatedUpload.utils";

type AdminRow = {
  id: string;
   user_id?: string;
  name: string;
  phone: string;
  type: "RA" | "BROKER";

  profile?: string;
  pan?: string;
  address?: string;
  sebi?: string;
  sebi_receipt?: string;
  nism?: string;
  cheque?: string;

  sebi_certificate?: string;
  exchange_certificates?: string[]; // exchange_certificates text[]
  appointment_letter?: string;     // appointment_letter text
  networth_certificate?: string;   // networth_certificate text
  financial_statements?: string;   // financial_statements text
  ca_certificate?: string;

  status: "Pending" | "Approved" | "Rejected" | "Suspended"| string;
  rejectionReason?: string;
  applicationStatus?: string;
  subscriptionStatus?: string;
  subscriptionPlanName?: string;
  subscriptionCancelledAt?: string;
  subscriptionCancellationReason?: string;
  approvalReady?: boolean;

  created_at: string;
};

const ITEMS_PER_PAGE = 10;

const AdminApproval = () => {

  const [rows, setRows] = useState<AdminRow[]>([]);
  const [filter, setFilter] = useState<AdminFilterValue>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selectedRA, setSelectedRA] = useState<AdminRow | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [suspendReason, setSuspendReason] = useState("");

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmType, setConfirmType] = useState<"approve" | "reject" | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [brokerRows, setBrokerRows] = useState<AdminRow[]>([]);
  const [brokerSearch, setBrokerSearch] = useState("");
  const [raError, setRaError] = useState("");
const [brokerError, setBrokerError] = useState("");

const [raRetry, setRaRetry] = useState(0);
const [brokerRetry, setBrokerRetry] = useState(0);
  const [selectedBroker, setSelectedBroker] = useState<AdminRow | null>(null);
  const [brokerFilter, setBrokerFilter] = useState<AdminFilterValue>("All");
  const [brokerPage, setBrokerPage] = useState(1);

  const navigate = useNavigate();

  /* ================= LOAD RA DATA ================= */
  useEffect(() => {
    const load = async () => {
      setRaError("");
      try {
        const token = localStorage.getItem("token");

        const response = await fetch(
          `${import.meta.env.VITE_API_URL}/api/registration/all-registrations`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.message || "Failed to load RA approval list.");
      }


        const data = await response.json();
        console.log("RA Data fetched:", data);

        if (!Array.isArray(data)) {
        throw new Error("Invalid RA response received from the server.");
      }

        const formatted: AdminRow[] = data.map((item: any) => ({
  id: String(item.id),
user_id: item.user_id ? String(item.user_id) : "",
  type: "RA",

  name: `${item.first_name || ""} ${item.surname || ""}`.trim(),
  phone: item.mobile || "",
  created_at: item.created_at || "",

  profile: item.profile_image || null,
  pan: item.pan_card || null,
  address: item.address_proof_document || null,
  sebi: item.sebi_certificate || null,
  sebi_receipt: item.sebi_receipt || null,
  nism: item.nism_certificate || null,
  cheque: item.cancelled_cheque || null,

  status: item.status || "Pending",
  rejectionReason: item.rejection_reason || "",

  "age/time": "Just now",
}));

        setRows(formatted);
      } catch (error) {
      console.error("Failed to load RA data:", error);
      setRaError(
  error instanceof TypeError
    ? "Failed to fetch"
    : error instanceof Error
      ? error.message
      : "Unable to load RA approval list."
);
    }
    };

    load();
  }, [raRetry]);

  /* ================= LOAD BROKER DATA ================= */
  useEffect(() => {
    const load = async () => {
      setBrokerError("");
      try {
        const token = localStorage.getItem("token");

        const response = await fetch(
          `${import.meta.env.VITE_API_URL}/api/broker/all-brokers`, // ✅ correct broker endpoint
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.message || "Failed to load Broker approval list.");
      }

      const data = await response.json();

      if (!Array.isArray(data)) {
        throw new Error("Invalid Broker response received from the server.");
      }

        const formatted: AdminRow[] = data.map((item: any) => ({
  id: String(item.id),
 user_id: item.user_id ? String(item.user_id) : "",
  type: "BROKER", // ✅ MUST match type exactly

  name: item.legal_name || "N/A",
  phone: item.mobile || "",
  created_at: item.created_at || "",
  sebi_certificate: item.sebi_certificate || null,
  exchange_certificates: item.exchange_certificates || [],
  appointment_letter: item.appointment_letter || null,
  networth_certificate: item.networth_certificate || null,
  financial_statements: item.financial_statements || null,
  ca_certificate: item.ca_certificate || null,

  pan: item.pan || null,

  status: item.status || "Pending",
  rejectionReason: item.rejection_reason || "",
  applicationStatus: item.application_status || "",
  subscriptionStatus: item.subscription_status || "",
  subscriptionPlanName: item.subscription_plan_name || "",
  subscriptionCancelledAt: item.subscription_cancelled_at || "",
  subscriptionCancellationReason: item.subscription_cancellation_reason || "",
  approvalReady: item.approval_ready === true,

  "age/time": "Just now",
}));
        setBrokerRows(formatted); // ✅ correct state setter
      } catch (error) {
      console.error("Failed to load broker data:", error);
      setBrokerError(
        error instanceof TypeError
          ? "Failed to fetch"
          : error instanceof Error
            ? error.message
            : "Unable to load Broker approval list."
      );
    }
    };

    load();
  }, [brokerRetry]);

useEffect(() => {
  setPage(1);
  setSelectedRA(null);
  setSelectedBroker(null);
}, [searchQuery, filter, brokerSearch, brokerFilter]);

  /* ================= STATUS COLOR ================= */
const statusColor = (status: AdminRow["status"]) => {
  const s = status.toLowerCase();

  if (s === "approved") return "success";
  if (s === "rejected") return "error";
  if (s === "pending") return "warning";
  if (s === "suspended") return "secondary";

  return "default";
};

  /* ================= FILTER ================= */

  const filteredRows = rows.filter((row) => {

    const matchesFilter =
      filter === "All" ||
      row.status.toLowerCase() === filter.toLowerCase();

    const query = searchQuery.toLowerCase();

    const matchesSearch =
      row.name.toLowerCase().includes(query) ||
      row.phone.includes(query);

    return matchesFilter && matchesSearch;
  });

  const pageCount = Math.ceil(filteredRows.length / ITEMS_PER_PAGE);

  const paginatedRows = filteredRows.slice(
    (page - 1) * ITEMS_PER_PAGE,
    page * ITEMS_PER_PAGE
  );

  // BROKER FILTERING
const filteredBrokerRows = brokerRows.filter((b) => {
  const matchesFilter =
    brokerFilter === "All" ||
    b.status.toLowerCase() === brokerFilter.toLowerCase();

  const query = brokerSearch.toLowerCase();

  const matchesSearch =
    b.name.toLowerCase().includes(query) ||
    b.phone.includes(query);

  return matchesFilter && matchesSearch;
});

const openFile = async (file?: string | string[]) => {
  if (!file) {
    alert("File not uploaded");
    return;
  }

  const token = localStorage.getItem("token");

  if (!token) {
    alert("Please login to view this file.");
    return;
  }

  try {
    await openAuthenticatedUploads(file, {
      apiBaseUrl: import.meta.env.VITE_API_URL,
      token,
    });
  } catch (error) {
    console.error("Error opening file:", error);
    alert(error instanceof Error ? error.message : "Unable to open file.");
  }
};

  /* ================= APPROVE ================= */
  const handleApprove = async (id: string, type: "RA" | "BROKER") => {
    try {
      const token = localStorage.getItem("token");

      const res = await fetch(`${import.meta.env.VITE_API_URL}/admin/approve-user`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ userId: id, type }),
      });

      const data = await res.json();

      if (!res.ok || data.success === false) {
        alert(data.message || "Approval failed ❌");
        return;
      }

      alert("Approved & Email Sent ✅");

      if (type === "RA") {
        setRows(prev => prev.map(r => (r.id === id ? { ...r, status: "Approved" } : r)));
        setSelectedRA(null);
      } else {
        setBrokerRows(prev => prev.map(b => (b.id === id ? { ...b, status: "Approved" } : b)));
        setSelectedBroker(null);
      }
    } catch (error) {
      console.error(error);
      alert("Server error while approving ❌");
    }
  };

  /* ================= REJECT ================= */
  const handleReject = async (id: string, type: "RA" | "BROKER") => {
    if (!rejectReason || rejectReason.trim() === "") {
      alert("Please enter a rejection reason ❌");
      return;
    }

    try {
      const token = localStorage.getItem("token");

      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/registration/reject/${type.toLowerCase()}/${id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ reason: rejectReason }),
        }
      );

      let data;
      try {
        data = await res.json();
      } catch {
        throw new Error("Invalid JSON response");
      }

      console.log("Reject response:", data);

      if (!res.ok || data.success === false) {
        alert(data.message);
        return;
      }

      alert(data.message || "Rejected successfully ❌");

      if (type === "RA") {
        setRows(prev => prev.map(r => (r.id === id ? { ...r, status: "Rejected" } : r)));
        setSelectedRA(null);
      } else {
        setBrokerRows(prev => prev.map(b => (b.id === id ? { ...b, status: "Rejected" } : b)));
        setSelectedBroker(null);
      }

      setRejectReason("");
    } catch (error) {
      console.error("Reject Error:", error);
      alert("Server error while rejecting ❌");
    }
  };

  /* ================= SUSPEND ================= */
const handleSuspend = async (
  id: string,
  type: "RA" | "BROKER"
) => {

  // ✅ Validation
  if (!suspendReason.trim()) {
    alert("Please enter suspend reason");
    return;
  }

  try {
    const token = localStorage.getItem("token");

    const res = await fetch(
      `${import.meta.env.VITE_API_URL}/admin/suspend-user`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },

        // ✅ Send suspend reason
        body: JSON.stringify({
          userId: id,
          type,
          suspendReason,
        }),
      }
    );

    const data = await res.json();

    // ✅ API failed
    if (!res.ok || data.success === false) {
      alert(data.message || "Suspend failed ❌");
      return;
    }

    alert("User Suspended ✅");

    // ✅ Update RA table
    if (type === "RA") {
      setRows((prev) =>
        prev.map((r) =>
          r.id === id
            ? {
                ...r,
                status: "Suspended",
              }
            : r
        )
      );

      // ✅ Clear state
      setSuspendReason("");
      setSelectedRA(null);
    }

    // ✅ Update Broker table
    else {
      setBrokerRows((prev) =>
        prev.map((b) =>
          b.id === id
            ? {
                ...b,
                status: "Suspended",
              }
            : b
        )
      );

      // ✅ Clear state
      setSuspendReason("");
      setSelectedBroker(null);
    }

  } catch (error) {
    console.error("Suspend Error:", error);
    alert("Server error while suspending ❌");
  }
};


  /* ================= Edit ================= */
  const handleEdit = (id: string, type: "RA" | "BROKER") => {
    navigate(`/admin/edit/${type}/${id}`);
  };


  /* ================= UI ================= */

  return (

    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>

   
<Box
  sx={{
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 2,
    flexWrap: "wrap",
  }}
>
  <Typography variant="h5" fontWeight={600}>
    Admin Approval
  </Typography>

  <Chip
    label={`${rows.filter(
      (row) => row.status.toLowerCase() === "pending"
    ).length} requests awaiting review`}
    icon={<AccessTimeIcon />}
    variant="outlined"
    sx={{
      color: "#B45309",
      borderColor: "#FDE68A",
      backgroundColor: "#FFFBEB",
      fontWeight: 500,
      borderRadius: "20px",
      px: 0.5,
    }}
  />
</Box>

      {/* SEARCH */}

      <TextField
        placeholder="Search by name or mobile"
        fullWidth
        size="small"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon fontSize="small" />
            </InputAdornment>
          ),
        }}
      />

      
<Box sx={{ overflowX: "auto" }}>
  <AdminFilter
    value={filter}
    onChange={setFilter}
    counts={{
      All: rows.length,
      Pending: rows.filter((row) => row.status.toLowerCase() === "pending").length,
      Approved: rows.filter((row) => row.status.toLowerCase() === "approved").length,
      Rejected: rows.filter((row) => row.status.toLowerCase() === "rejected").length,
    }}
  />
</Box>


      {/* TABLE */}

      <TableContainer component={Paper} variant="outlined">

        <Table size="small">

          <TableHead sx={{ backgroundColor: "#f6f6f6" }}>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Phone</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Age / Time</TableCell>
              <TableCell align="right">Action</TableCell>
            </TableRow>
          </TableHead>

          <TableBody>

            {!raError && paginatedRows.map((row) => (

              <TableRow key={row.id || Math.random()}>

                <TableCell>{row.name}</TableCell>
                <TableCell>{row.phone}</TableCell>

                <TableCell>
                  <Chip
                    size="small"
                    label={row.status}
                    color={statusColor(row.status) as any}
                  />
                </TableCell>

                <TableCell>
                  {row.created_at
                    ? new Date(row.created_at).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: true,
                      })
                    : "-"}
                    </TableCell>

                <TableCell align="right">
                 <Button
  size="small"
  variant="outlined"
  onClick={() => {
    setRejectReason("");
    setSelectedRA(row);
    setSelectedBroker(null);
  }}
>
  View Details
</Button>
                </TableCell>

              </TableRow>
            ))}

           {raError ? (
  <TableRow>
    <TableCell colSpan={5} align="center">
      <Alert severity="error" sx={{ mb: 1 }}>
        {raError}
      </Alert>

      <Button
        variant="outlined"
        size="small"
        onClick={() => setRaRetry((prev) => prev + 1)}
      >
        Retry
      </Button>
    </TableCell>
  </TableRow>
) : filteredRows.length === 0 ? (
  <TableRow>
    <TableCell colSpan={5} align="center">
      No matching results
    </TableCell>
  </TableRow>
) : null}

          </TableBody>

        </Table>

      </TableContainer>

{/* Mobile backdrop for RA panel */}
{selectedRA && (
  <Box
    onClick={() => setSelectedRA(null)}
    sx={{
      display: { xs: "block", sm: "none" },
      position: "fixed",
      inset: 0,
      bgcolor: "rgba(0,0,0,0.4)",
      zIndex: 1199,
    }}
  />
)}

      {/* SIDE PANEL */}

      {selectedRA && (

        <Paper
          elevation={4}
          sx={{ 
  position: "fixed",
  zIndex: 1200,
  right: { xs: 0, sm: 20 },
  top: { xs: "auto", sm: 120 },
  bottom: { xs: 0, sm: "auto" },
  left: { xs: 0, sm: "auto" },
  width: { xs: "100%", sm: 330 },
  p: 3,
  borderRadius: { xs: "16px 16px 0 0", sm: 2 },
  maxHeight: { xs: "80vh", sm: "calc(100vh - 140px)" },
  overflowY: "auto",
          }}
        >

          <Button
            size="small"
            onClick={() => setSelectedRA(null)}
            sx={{ position: "absolute", right: 10, top: 10 }}
          >
            X
          </Button>

          <Typography fontWeight={600}>RA Verification</Typography>

          <Typography sx={{ mt: 1 }}>{selectedRA.name}</Typography>
          <Typography color="text.secondary">{selectedRA.phone}</Typography>

          <Box sx={{ mt: 2, display: "flex", flexDirection: "column", gap: 1 }}>
  <Button 
    variant="outlined" 
    onClick={() => handleEdit(selectedRA.id, "RA")}
  >
    View Profile
  </Button>
</Box>

{selectedRA.status.toLowerCase() !== "approved" && (
  <TextField
    fullWidth
    multiline
    minRows={2}
    label="Rejection reason"
    placeholder="Enter the reason for rejecting this registration"
    value={rejectReason}
    onChange={(event) => setRejectReason(event.target.value)}
    inputProps={{ maxLength: 1000 }}
    helperText={`${rejectReason.trim().length}/1000 characters`}
    error={
      rejectReason.length > 0 &&
      rejectReason.trim().length < 5
    }
    sx={{ mt: 2 }}
  />
)}
       <Box sx={{ display: "flex", gap: 1, mt: 2 }}>

            <Button
              variant="contained"
              color="success"
              fullWidth
              disabled={
  selectedRA.status.toLowerCase() === "approved" &&
  selectedRA.status.toLowerCase() !== "suspended"
}
              onClick={() => {
                setSelectedId(selectedRA.id);
                setConfirmType("approve");
                setConfirmOpen(true);
              }}
            >
              Approve
            </Button>

            {selectedRA.status.toLowerCase() !== "approved" && (
  <Button
    variant="contained"
    color="error"
    fullWidth
    onClick={() => {
      setSelectedId(selectedRA.id);
      setConfirmType("reject");
      setConfirmOpen(true);
    }}
  >
    Reject
  </Button>
)}

          </Box>

        </Paper>
      )}

      {/* CONFIRM DIALOG */}

      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)}>

        <DialogTitle>
          Are you sure you want to {confirmType === "approve" ? "approve" : "reject"} this registration?
        </DialogTitle>

        <DialogActions>

          <Button onClick={() => setConfirmOpen(false)}>
            No
          </Button>

          <Button
            variant="contained"
            color={confirmType === "approve" ? "success" : "error"}
            onClick={() => {

              if (!selectedId) return;

              if (confirmType === "approve") {
                if (selectedRA) {
                  handleApprove(selectedId, "RA");
                } else if (selectedBroker) {
                  handleApprove(selectedId, "BROKER");
                }
              } else {
                handleReject(selectedId, selectedRA ? "RA" : "BROKER");
              }

              setConfirmOpen(false);
            }}
          >
            Yes
          </Button>

        </DialogActions>

      </Dialog>

      {/* PAGINATION */}

      {pageCount > 1 && (

        <Pagination
          sx={{ alignSelf: "center", mt: 2 }}
          count={pageCount}
          page={page}
          onChange={(_, value) => setPage(value)}
          renderItem={(item) => (
            <PaginationItem
              slots={{ previous: ArrowBackIcon, next: ArrowForwardIcon }}
              {...item}
            />
          )}
        />

      )}

      {/* ================= BROKER TABLE ================= */}
      <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 6 }}>
        
<Box
  sx={{
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 2,
    flexWrap: "wrap",
  }}
>
  <Typography variant="h5" fontWeight={600}>
    Broker Approval
  </Typography>

  <Chip
    label={`${brokerRows.filter(
      (row) => row.status.toLowerCase() === "pending"
    ).length} requests awaiting review`}
    icon={<AccessTimeIcon />}
    variant="outlined"
    sx={{
      color: "#B45309",
      borderColor: "#FDE68A",
      backgroundColor: "#FFFBEB",
      fontWeight: 500,
      borderRadius: "20px",
      px: 0.5,
    }}
  />
</Box>

        <TextField
          placeholder="Search brokers by name or mobile"
          fullWidth
          size="small"
          value={brokerSearch}
          onChange={(e) => setBrokerSearch(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
          }}
        />

       
<Box sx={{ overflowX: "auto" }}>
  <AdminFilter
    value={brokerFilter}
    onChange={setBrokerFilter}
    counts={{
      All: brokerRows.length,
      Pending: brokerRows.filter((row) => row.status.toLowerCase() === "pending").length,
      Approved: brokerRows.filter((row) => row.status.toLowerCase() === "approved").length,
      Rejected: brokerRows.filter((row) => row.status.toLowerCase() === "rejected").length,
    }}
  />
</Box>


        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead sx={{ backgroundColor: "#f0f7ff" }}>
              <TableRow>
                <TableCell>Broker Name</TableCell>
                <TableCell>Phone</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Registration Stage</TableCell>
                <TableCell align="right">Action</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
{!brokerError && filteredBrokerRows.map((broker) => (
                  <TableRow key={broker.id}>
                    <TableCell>{broker.name}</TableCell>
                    <TableCell>{broker.phone}</TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={broker.status}
                        color={statusColor(broker.status) as any}
                      />
                    </TableCell>
                    <TableCell>
                      {broker.applicationStatus || "Legacy registration"}
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => {
                          setSelectedBroker(broker);
                          setSelectedRA(null); // ✅ avoid confusion
                        }}
                      >
                        View Details
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {brokerError ? (
  <TableRow>
    <TableCell colSpan={5} align="center">
      <Alert severity="error" sx={{ mb: 1 }}>
        {brokerError}
      </Alert>

      <Button
        variant="outlined"
        size="small"
        onClick={() => setBrokerRetry((prev) => prev + 1)}
      >
        Retry
      </Button>
    </TableCell>
  </TableRow>
) : filteredBrokerRows.length === 0 ? (
  <TableRow>
    <TableCell colSpan={5} align="center">
      No matching brokers found
    </TableCell>
  </TableRow>
) : null}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>


{/* Mobile backdrop for Broker panel */}
{selectedBroker && (
  <Box
    onClick={() => setSelectedBroker(null)}
    sx={{
      display: { xs: "block", sm: "none" }, // Shows only on mobile screen widths
      position: "fixed",
      inset: 0,
      backgroundColor: "rgba(0, 0, 0, 0.4)", // Restored back to a dim overlay background
      zIndex: 1199,                          // Sits right below the main panel card layer
    }}
  />
)}

{/* BROKER SIDE PANEL */}
{selectedBroker && (
  <Paper
    elevation={4}
    sx={{
      position: "fixed",
      zIndex: 1200,
      right: { xs: 0, sm: 24 },              // Clean right edge margin alignment
      top: { xs: "auto", sm: "15%" },         // Keeps panel pinned accurately relative to screen viewport height
      bottom: { xs: 0, sm: "auto" },
      left: { xs: 0, sm: "auto" },
      width: { xs: "100%", sm: 330 },
      p: 3,
      backgroundColor: "white",
      borderRadius: { xs: "16px 16px 0 0", sm: 2 },
      maxHeight: { xs: "80vh", sm: "calc(100vh - 140px)" },
      overflowY: "auto",
    }}
  >
    <Button
      size="small"
      onClick={() => setSelectedBroker(null)}
      sx={{ position: "absolute", right: 10, top: 10 }}
    >
      X
    </Button>

    <Typography fontWeight={600}>Broker Verification</Typography>
    <Typography sx={{ mt: 1 }}>{selectedBroker.name}</Typography>
    <Typography color="text.secondary" sx={{ mt: 0.5 }}>
      Application: {selectedBroker.applicationStatus || "Legacy registration"}
    </Typography>
    <Typography color="text.secondary">
      Subscription: {selectedBroker.subscriptionStatus || "Not created"}
    </Typography>
    {selectedBroker.subscriptionPlanName && (
      <Typography color="text.secondary">
        Plan: {selectedBroker.subscriptionPlanName}
      </Typography>
    )}
    {selectedBroker.subscriptionStatus === "CANCELLED" && (
      <Alert severity="warning" sx={{ mt: 1 }}>
        Cancelled
        {selectedBroker.subscriptionCancelledAt
          ? ` on ${new Date(selectedBroker.subscriptionCancelledAt).toLocaleDateString("en-IN")}`
          : ""}
        {selectedBroker.subscriptionCancellationReason
          ? `: ${selectedBroker.subscriptionCancellationReason}`
          : ""}
      </Alert>
    )}

    <Box sx={{ mt: 2, display: "flex", flexDirection: "column", gap: 1 }}>
      <Button 
        variant="outlined" 
        onClick={() => handleEdit(selectedBroker.id, "BROKER")}
      >
        View Profile
      </Button>
    </Box>

{!["approved", "rejected"].includes(
  selectedBroker.status.toLowerCase().trim()
) && (
  <TextField
    fullWidth
    multiline
    rows={2}
    placeholder="Rejection Reason"
    value={rejectReason}
    onChange={(e) => setRejectReason(e.target.value)}
    sx={{ mt: 2 }}
  />
)}

    <Box sx={{ display: "flex", gap: 1, mt: 2 }}>
      
      <Button
        variant="contained"
        color="success"
        fullWidth
        disabled={
          selectedBroker.status.toLowerCase() === "approved" ||
          !selectedBroker.approvalReady
        }
        onClick={() => {
          setSelectedId(selectedBroker.id);
          setConfirmType("approve");
          setConfirmOpen(true);
        }}
      >
        {selectedBroker.status.toLowerCase() === "approved"
          ? "Approved"
          : selectedBroker.approvalReady
            ? "Approve"
            : "Awaiting Payment"}
      </Button>
      
{!["approved", "rejected"].includes(
  selectedBroker.status.toLowerCase().trim()
) && (
  <Button
    variant="contained"
    color="error"
    fullWidth
    onClick={() => {
      setSelectedId(selectedBroker.id);
      setConfirmType("reject");
      setConfirmOpen(true);
    }}
  >
    Reject
  </Button>
)}

    </Box>
  </Paper>
)}
    </Box>
  );
};
export default AdminApproval;
