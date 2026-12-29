
import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import * as XLSX from "xlsx";
import {
  Alert,
  Box,
  Typography,
  Paper,
  TextField,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  IconButton,
  InputAdornment,
  Pagination,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  MenuItem,
  Stack,
  Divider,
  Tooltip,
  Snackbar,
  CircularProgress,
} from "@mui/material";

import SearchIcon from "@mui/icons-material/Search";
import FilterListIcon from "@mui/icons-material/FilterList";
import FileDownloadIcon from "@mui/icons-material/FileDownload";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import CloseIcon from "@mui/icons-material/Close";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";

interface SupportRequest {
  id: number | string;
  ticketId: string;
  userType: "RA" | "BROKER" | "CLIENT";
  senderName: string;
  complaint: string;
  category?: string;
  description: string;
  priority: "HIGH" | "MEDIUM" | "LOW";
  status: "OPEN" | "IN PROGRESS" | "RESOLVED" | "CLOSED";
  submittedAt: string;
  attachmentName?: string;
  attachmentUrl?: string;
  assignedTo?: string | null;
  dueDate?: string | null;
  daysLeft?: number | null;
  latestMessage?: string;
  latestMessageSenderType?: string;
  latestMessageSenderName?: string;
  latestMessageAt?: string;
  incomingReplyCount?: number;
}

const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

const AdminSupportRequests: React.FC = () => {
  const [requests, setRequests] = useState<SupportRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);

  const [userTypeFilter, setUserTypeFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [selectedRequest, setSelectedRequest] =
    useState<SupportRequest | null>(null);

  const [viewDialog, setViewDialog] = useState(false);
  const [editDialog, setEditDialog] = useState(false);

  const [editPriority, setEditPriority] =
    useState<SupportRequest["priority"]>("LOW");

  const [editStatus, setEditStatus] =
    useState<SupportRequest["status"]>("OPEN");

    // Assignment and due date
const [editAssignedTo, setEditAssignedTo] = useState("");
const [editDueDate, setEditDueDate] = useState("");

// Ticket conversation
const [messages, setMessages] = useState<any[]>([]);
const [newMessage, setNewMessage] = useState("");
const [messagesLoading, setMessagesLoading] = useState(false);
const [sendingMessage, setSendingMessage] = useState(false);

  const [attachmentPreviewUrl, setAttachmentPreviewUrl] = useState("");
  const [attachmentPreviewType, setAttachmentPreviewType] = useState<
    "image" | "pdf" | "unsupported" | ""
  >("");
  const [attachmentPreviewLoading, setAttachmentPreviewLoading] =
    useState(false);

  const [page, setPage] = useState(1);
  const rowsPerPage = 5;

  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success" as "success" | "error",
  });

  const showMessage = (
    message: string,
    severity: "success" | "error" = "success"
  ) => {
    setSnackbar({ open: true, message, severity });
  };

  // Get authentication headers
  const getHeaders = () => {
    const token = localStorage.getItem("token");

    return {
      Authorization: `Bearer ${token}`,
    };
  };

  // Clear attachment preview and release browser memory
  const clearAttachmentPreview = () => {
    if (attachmentPreviewUrl) {
      URL.revokeObjectURL(attachmentPreviewUrl);
    }

    setAttachmentPreviewUrl("");
    setAttachmentPreviewType("");
    setAttachmentPreviewLoading(false);
  };

  // Close View dialog
  const handleCloseView = () => {
    clearAttachmentPreview();
    setViewDialog(false);
  };

  // Convert backend response into frontend format
  const normalizeRequest = (item: any): SupportRequest => {
    const rawDate =
      item.submittedAt ||
      item.submitted_at ||
      item.created_at;

    return {
      id: item.id,
      ticketId:
        item.ticketId ||
        item.ticket_id ||
        `#${String(item.id).padStart(5, "0")}`,
      userType: item.userType || item.user_type,
      senderName: item.senderName || item.sender_name || "",
      complaint: item.complaint || "",
      category: item.category || "",
      description: item.description || "",
      priority: item.priority || "MEDIUM",
      status: item.status || "OPEN",
      submittedAt: rawDate
        ? new Date(rawDate).toLocaleString()
        : "",
      attachmentName:
        item.attachmentName ||
        item.attachment_name ||
        undefined,
      attachmentUrl:
        item.attachmentUrl ||
        item.attachment_url ||
        undefined,

      assignedTo:
  item.assignedTo ?? item.assigned_to ?? null,

dueDate:
  item.dueDate
    ? String(item.dueDate).slice(0, 10)
    : item.due_date
    ? String(item.due_date).slice(0, 10)
    : null,

daysLeft:
  item.daysLeft ?? item.days_left ?? null,

latestMessage:
  item.latestMessage ?? item.latest_message ?? "",

latestMessageSenderType:
  item.latestMessageSenderType ??
  item.latest_message_sender_type ??
  "",

latestMessageSenderName:
  item.latestMessageSenderName ??
  item.latest_message_sender_name ??
  "",

latestMessageAt:
  item.latestMessageAt ??
  item.latest_message_at ??
  "",

incomingReplyCount: Number(
  item.incomingReplyCount ??
  item.incoming_reply_count ??
  0
),
    };
  };

  // Fetch all support requests
  const fetchSupportRequests = async () => {
    try {
      setLoading(true);

      const response = await axios.get(
        `${API_URL}/admin/support/requests`,
        {
          headers: getHeaders(),
        }
      );

      const responseData = response.data?.data;

      const records = Array.isArray(responseData)
        ? responseData
        : Array.isArray(response.data?.requests)
        ? response.data.requests
        : [];

      setRequests(records.map(normalizeRequest));
    } catch (error: any) {
      console.error("Failed to fetch support requests:", error);

      setRequests([]);

      showMessage(
        error.response?.data?.message ||
          "Failed to load support requests.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

useEffect(() => {
  fetchSupportRequests();

  const interval = window.setInterval(() => {
    fetchSupportRequests();
  }, 10000);

  return () => window.clearInterval(interval);
}, []);

  // Search and filters
  const filteredRequests = useMemo(() => {
    return requests.filter((request) => {
      const searchMatch = [
        request.ticketId,
        request.senderName,
        request.complaint,
        request.userType,
        request.category || "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase());

      const userMatch =
        userTypeFilter === "ALL" ||
        request.userType === userTypeFilter;

      const priorityMatch =
        priorityFilter === "ALL" ||
        request.priority === priorityFilter;

      const statusMatch =
        statusFilter === "ALL" ||
        request.status === statusFilter;

      return (
        searchMatch &&
        userMatch &&
        priorityMatch &&
        statusMatch
      );
    });
  }, [
    requests,
    search,
    userTypeFilter,
    priorityFilter,
    statusFilter,
  ]);

  const paginatedRequests = filteredRequests.slice(
    (page - 1) * rowsPerPage,
    page * rowsPerPage
  );

  // Badge colors
  const getUserColor = (type: string) => {
    switch (type) {
      case "RA":
        return { bgcolor: "#C9F2D8", color: "#168447" };
      case "BROKER":
        return { bgcolor: "#C7E5FF", color: "#1769AA" };
      case "CLIENT":
        return { bgcolor: "#E8C9F5", color: "#8537A4" };
      default:
        return {};
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "HIGH":
        return { bgcolor: "#FDE0E0", color: "#D93636" };
      case "MEDIUM":
        return { bgcolor: "#FFE6BD", color: "#A45C00" };
      case "LOW":
        return { bgcolor: "#DCE4EB", color: "#526170" };
      default:
        return {};
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "OPEN":
        return { bgcolor: "#FFE6A3", color: "#8A5B00" };
      case "IN PROGRESS":
        return { bgcolor: "#C8E5FF", color: "#1769AA" };
      case "RESOLVED":
        return { bgcolor: "#C9F2D8", color: "#168447" };
      case "CLOSED":
        return { bgcolor: "#E0E0E0", color: "#555555" };
      default:
        return {};
    }
  };

  // Get due date label

const getDueLabel = (request: SupportRequest) => {
  if (
    request.status === "RESOLVED" ||
    request.status === "CLOSED"
  ) {
    return {
      label: "Completed",
      bgcolor: "#C9F2D8",
      color: "#168447",
    };
  }

  if (!request.dueDate) {
    return {
      label: "Not set",
      bgcolor: "#F1F5F9",
      color: "#64748B",
    };
  }

  // Parse the date without timezone conversion
  const [year, month, day] = request.dueDate
    .slice(0, 10)
    .split("-")
    .map(Number);

  const dueDate = new Date(year, month - 1, day);

  // Get today's date at midnight
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const days = Math.round(
    (dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );

  const formattedDate = dueDate.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  if (days < 0) {
    return {
      label: `${formattedDate} · ${Math.abs(days)} Days Overdue`,
      bgcolor: "#FDE0E0",
      color: "#D93636",
    };
  }

  if (days === 0) {
    return {
      label: `${formattedDate} · Due Today`,
      bgcolor: "#FFE6BD",
      color: "#A45C00",
    };
  }

  return {
    label: `${formattedDate} · ${days} ${days === 1 ? "Day" : "Days"} Left`,
    bgcolor: "#C8E5FF",
    color: "#1769AA",
  };
};


  // View complaint and fetch latest details
  const handleView = async (request: SupportRequest) => {
    clearAttachmentPreview();
    setSelectedRequest(request);
    setViewDialog(true);
    setMessages([]);
    setNewMessage("");
    fetchMessages(request.id);

    try {
      const response = await axios.get(
        `${API_URL}/admin/support/requests/${request.id}`,
        {
          headers: getHeaders(),
        }
      );

      const details = response.data?.data;

      if (details) {
        setSelectedRequest(normalizeRequest(details));
      }
    } catch (error) {
      console.error("Failed to fetch support request details:", error);
      showMessage("Could not load the latest request details.", "error");
    }
  };

  // Open edit dialog
const handleEdit = (request: SupportRequest) => {
  setSelectedRequest(request);
  setEditPriority(request.priority);
  setEditStatus(request.status);
  setEditAssignedTo(request.assignedTo || "");
  setEditDueDate(request.dueDate || "");
  setEditDialog(true);
  setMessages([]);
  setNewMessage("");
  fetchMessages(request.id);
};

// Fetch ticket conversation
const fetchMessages = async (requestId: number | string) => {
  try {
    setMessagesLoading(true);

    const response = await axios.get(
      `${API_URL}/admin/support/requests/${requestId}/messages`,
      {
        headers: getHeaders(),
      }
    );

    const data = response.data?.data;

    setMessages(Array.isArray(data) ? data : []);
  } catch (error: any) {
    console.error("Failed to fetch messages:", error);

    setMessages([]);

    showMessage(
      error.response?.data?.message ||
        "Failed to load conversation.",
      "error"
    );
  } finally {
    setMessagesLoading(false);
  }
};

// Send reply to support ticket
const handleSendMessage = async () => {
  if (!selectedRequest || !newMessage.trim()) return;

  try {
    setSendingMessage(true);

    await axios.post(
      `${API_URL}/admin/support/requests/${selectedRequest.id}/messages`,
      {
        message: newMessage.trim(),
      },
      {
        headers: getHeaders(),
      }
    );

    setNewMessage("");

    await fetchMessages(selectedRequest.id);

    showMessage("Reply sent successfully.");
  } catch (error: any) {
    console.error("Failed to send reply:", error);

    showMessage(
      error.response?.data?.message ||
        "Failed to send reply.",
      "error"
    );
  } finally {
    setSendingMessage(false);
  }
};

  // Update request in backend

// Update request and send admin note
const handleSave = async () => {
  if (!selectedRequest) return;

  try {
    setSaving(true);

    // 1. Send admin note if the textbox is not empty
    if (newMessage.trim()) {
      await axios.post(
        `${API_URL}/admin/support/requests/${selectedRequest.id}/messages`,
        {
          message: newMessage.trim(),
        },
        {
          headers: getHeaders(),
        }
      );
    }

    // 2. Update priority, status, assignment and due date
    await axios.put(
      `${API_URL}/admin/support/requests/${selectedRequest.id}`,
      {
        priority: editPriority,
        status: editStatus,
        assignedTo: editAssignedTo.trim() || null,
        dueDate: editDueDate || null,
      },
      {
        headers: getHeaders(),
      }
    );

    // 3. Update frontend table
    setRequests((prev) =>
      prev.map((request) =>
        String(request.id) === String(selectedRequest.id)
          ? {
              ...request,
              priority: editPriority,
              status: editStatus,
              assignedTo: editAssignedTo.trim() || null,
              dueDate: editDueDate || null,
            }
          : request
      )
    );

    setSelectedRequest((prev) =>
      prev
        ? {
            ...prev,
            priority: editPriority,
            status: editStatus,
            assignedTo: editAssignedTo.trim() || null,
            dueDate: editDueDate || null,
          }
        : prev
    );

    setNewMessage("");
    setEditDialog(false);
    setSelectedRequest(null);

    showMessage(
      newMessage.trim()
        ? "Admin note sent and support request updated successfully."
        : "Support request updated successfully."
    );

  } catch (error: any) {
    console.error("Failed to update support request:", error);

    showMessage(
      error.response?.data?.message ||
        "Failed to update support request.",
      "error"
    );
  } finally {
    setSaving(false);
  }
};


  // Resolve complaint through backend
  const handleResolve = async (request: SupportRequest) => {
    try {
      await axios.put(
        `${API_URL}/admin/support/requests/${request.id}`,
        {
          status: "RESOLVED",
        },
        {
          headers: getHeaders(),
        }
      );

      setRequests((prev) =>
        prev.map((item) =>
          String(item.id) === String(request.id)
            ? { ...item, status: "RESOLVED" }
            : item
        )
      );

      showMessage("Complaint marked as resolved.");
    } catch (error: any) {
      console.error("Failed to resolve complaint:", error);

      showMessage(
        error.response?.data?.message ||
          "Failed to resolve complaint.",
        "error"
      );
    }
  };

  // Export filtered records

// Export filtered records to Excel

const handleExport = () => {
  const headers = [
    "Ticket ID",
    "User Type",
    "Sender Name",
    "Complaint",
    "Category",
    "Description",
    "Assigned To",
    "Due Date",
    "Priority",
    "Status",
    "Submitted At",
  ];

  const rows = filteredRequests.map((request) => [
    request.ticketId,
    request.userType,
    request.senderName,
    request.complaint,
    request.category || "",
    request.description,
    request.assignedTo || "Unassigned",
    request.dueDate || "Not Set",
    request.priority,
    request.status,
    request.submittedAt,
  ]);

  const worksheet = XLSX.utils.aoa_to_sheet([
    headers,
    ...rows,
  ]);

  worksheet["!cols"] = [
    { wch: 15 },
    { wch: 15 },
    { wch: 22 },
    { wch: 30 },
    { wch: 20 },
    { wch: 40 },
    { wch: 22 },
    { wch: 18 },
    { wch: 15 },
    { wch: 18 },
    { wch: 22 },
  ];

  const workbook = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    workbook,
    worksheet,
    "Support Requests"
  );

  XLSX.writeFile(
    workbook,
    "Tarkashh_Support_Requests.xlsx"
  );
};
  const resetFilters = () => {
    setUserTypeFilter("ALL");
    setPriorityFilter("ALL");
    setStatusFilter("ALL");
    setSearch("");
    setPage(1);
  };

  // Get attachment as a protected Blob using authentication
  const getAttachmentBlob = async (): Promise<Blob | null> => {
    if (!selectedRequest?.attachmentUrl) return null;

    const attachmentUrl = selectedRequest.attachmentUrl.startsWith("http")
      ? selectedRequest.attachmentUrl
      : `${API_URL}${
          selectedRequest.attachmentUrl.startsWith("/")
            ? ""
            : "/"
        }${selectedRequest.attachmentUrl}`;

    const response = await axios.get(attachmentUrl, {
      headers: getHeaders(),
      responseType: "blob",
    });

    return response.data as Blob;
  };

  // Preview attachment inside the same dialog
  const handleAttachmentPreview = async () => {
    if (!selectedRequest?.attachmentUrl) return;

    try {
      setAttachmentPreviewLoading(true);
      clearAttachmentPreview();

      const blob = await getAttachmentBlob();

      if (!blob) return;

      const fileName = selectedRequest.attachmentName || "";
      const extension = fileName.split(".").pop()?.toLowerCase();

      let previewType: "image" | "pdf" | "unsupported" = "unsupported";

      if (
        blob.type.startsWith("image/") ||
        ["jpg", "jpeg", "png", "webp"].includes(extension || "")
      ) {
        previewType = "image";
      } else if (
        extension === "pdf" ||
        blob.type === "application/pdf"
      ) {
        previewType = "pdf";
      }

      const blobUrl = URL.createObjectURL(blob);

      setAttachmentPreviewType(previewType);
      setAttachmentPreviewUrl(blobUrl);
    } catch (error) {
      console.error("Attachment preview failed:", error);
      showMessage("Failed to open attachment.", "error");
    } finally {
      setAttachmentPreviewLoading(false);
    }
  };

  // Download attachment separately
  const handleAttachmentDownload = async () => {
    if (!selectedRequest?.attachmentUrl) return;

    try {
      const blob = await getAttachmentBlob();

      if (!blob) return;

      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = blobUrl;
      link.download =
        selectedRequest.attachmentName || "support-attachment";

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch (error) {
      console.error("Attachment download failed:", error);
      showMessage("Failed to download attachment.", "error");
    }
  };

  return (
    <Box sx={{ width: "100%", color: "#111827" }}>
      {/* Page Heading */}
      <Box sx={{ mb: 2.5 }}>
        <Typography
          sx={{
            fontSize: 22,
            fontWeight: 600,
            color: "#111827",
          }}
        >
          Support Requests
        </Typography>

        <Typography sx={{ color: "#7B8491", fontSize: 14 }}>
          View and manage support complaints and feedback from RAs,
          Brokers, and Clients.
        </Typography>
      </Box>

      {/* Search and Actions */}
      <Paper
        elevation={0}
        sx={{
          p: 1.75,
          mb: 2.5,
          border: "1px solid #E1E5EB",
          borderRadius: "12px",
          backgroundColor: "#FFFFFF",
        }}
      >
        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={1.5}
          alignItems="center"
        >
          <TextField
            fullWidth
            size="small"
            placeholder="Search by RA Name, Broker, Client, or Ticket ID..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ color: "#64748B" }} />
                </InputAdornment>
              ),
            }}
            sx={{
              "& .MuiOutlinedInput-root": {
                borderRadius: "10px",
                backgroundColor: "#FFFFFF",
                height: 44,
              },
            }}
          />

          <Button
            variant="outlined"
            startIcon={<FilterListIcon />}
            onClick={() => setFilterOpen(true)}
            sx={{
              height: 42,
              minWidth: 105,
              borderRadius: "25px",
              textTransform: "none",
              borderColor: "#3157FF",
              color: "#3157FF",
            }}
          >
            Filter
          </Button>

          <Button
            variant="outlined"
            startIcon={<FileDownloadIcon />}
            onClick={handleExport}
            disabled={filteredRequests.length === 0}
            sx={{
              height: 42,
              minWidth: 105,
              borderRadius: "10px",
              textTransform: "none",
              borderColor: "#3157FF",
              color: "#3157FF",
            }}
          >
            Export
          </Button>
        </Stack>

        {/* Filters */}

{/* Filter Dialog */}
<Dialog
  open={filterOpen}
  onClose={() => setFilterOpen(false)}
  fullWidth
  maxWidth="sm"
>
  <DialogTitle
    sx={{
      fontWeight: 600,
      borderBottom: "1px solid #E9E9EE",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
    }}
  >
    Filters

    <IconButton
      onClick={() => setFilterOpen(false)}
      size="small"
      sx={{
        color: "#64748B",
        "&:hover": {
          backgroundColor: "#F1F5F9",
          color: "#3157FF",
        },
      }}
    >
      <CloseIcon fontSize="small" />
    </IconButton>
  </DialogTitle>

  <DialogContent dividers>
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: {
          xs: "1fr",
          sm: "1fr 1fr",
        },
        gap: 2,
        pt: 1,
      }}
    >
      {/* User Type Filter */}
      <TextField
        select
        fullWidth
        size="small"
        label="User Type"
        value={userTypeFilter}
        onChange={(e) => {
          setUserTypeFilter(e.target.value);
          setPage(1);
        }}
      >
        <MenuItem value="ALL">All Users</MenuItem>
        <MenuItem value="RA">RA</MenuItem>
        <MenuItem value="BROKER">Broker</MenuItem>
        <MenuItem value="CLIENT">Client</MenuItem>
      </TextField>

      {/* Priority Filter */}
      <TextField
        select
        fullWidth
        size="small"
        label="Priority"
        value={priorityFilter}
        onChange={(e) => {
          setPriorityFilter(e.target.value);
          setPage(1);
        }}
      >
        <MenuItem value="ALL">All Priorities</MenuItem>
        <MenuItem value="HIGH">High</MenuItem>
        <MenuItem value="MEDIUM">Medium</MenuItem>
        <MenuItem value="LOW">Low</MenuItem>
      </TextField>

      {/* Status Filter */}
      <TextField
        select
        fullWidth
        size="small"
        label="Status"
        value={statusFilter}
        onChange={(e) => {
          setStatusFilter(e.target.value);
          setPage(1);
        }}
        sx={{ gridColumn: { sm: "span 2" } }}
      >
        <MenuItem value="ALL">All Status</MenuItem>
        <MenuItem value="OPEN">Open</MenuItem>
        <MenuItem value="IN PROGRESS">In Progress</MenuItem>
        <MenuItem value="RESOLVED">Resolved</MenuItem>
        <MenuItem value="CLOSED">Closed</MenuItem>
      </TextField>
    </Box>
  </DialogContent>

  <DialogActions sx={{ p: 2 }}>
    <Button
      color="inherit"
      onClick={resetFilters}
    >
      Clear
    </Button>

    <Button
      variant="outlined"
      onClick={() => setFilterOpen(false)}
      sx={{
        textTransform: "none",
      }}
    >
      Apply
    </Button>
  </DialogActions>
</Dialog>

      </Paper>

      {/* Table Heading */}
      <Box sx={{ mb: 1.5 }}>
        <Typography sx={{ fontSize: 18, fontWeight: 600 }}>
          All Complaints
        </Typography>

        <Typography sx={{ fontSize: 14, color: "#6B7280" }}>
          Showing {paginatedRequests.length} of {filteredRequests.length} entries
        </Typography>
      </Box>

      {/* Complaints Table */}
      <TableContainer
        component={Paper}
        elevation={0}
        sx={{
          border: "1px solid #E0E5EC",
          borderRadius: "20px",
          overflowX: "auto",
          backgroundColor: "#FFFFFF",
        }}
      >
        <Table sx={{ minWidth: 1550 }}>
          <TableHead>
            <TableRow sx={{ backgroundColor: "#EDF2F7" }}>
              {[
  "SR. NO.",
  "TICKET ID",
  "USER TYPE",
  "SENDER NAME",
  "COMPLAINT / ISSUE",
  "ATTACHMENT",
  "ASSIGNED TO",
  "DUE IN",
  "PRIORITY",
  "STATUS",
  "SUBMITTED AT",
  "DETAILS",
  "ACTION",
].map((heading) => (
                <TableCell
                  key={heading}
                  sx={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: "#111827",
                    whiteSpace: "nowrap",
                    py: 2,
                  }}
                >
                  {heading}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>

          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={12} align="center" sx={{ py: 5 }}>
                  <CircularProgress size={28} />
                  <Typography
                    sx={{ mt: 1, fontSize: 13, color: "#64748B" }}
                  >
                    Loading support requests...
                  </Typography>
                </TableCell>
              </TableRow>
            ) : paginatedRequests.length > 0 ? (
              paginatedRequests.map((request, index) => (
                <TableRow
                  key={request.id}
                  hover
                  sx={{
                    "&:last-child td": { borderBottom: 0 },
                  }}
                >
                  <TableCell sx={{ color: "#64748B", width: 60 }}>
                    {(page - 1) * rowsPerPage + index + 1}
                  </TableCell>

                  <TableCell sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>
                    {request.ticketId}
                  </TableCell>

                  <TableCell>
                    <Chip
                      label={request.userType}
                      size="small"
                      sx={{
                        ...getUserColor(request.userType),
                        fontWeight: 600,
                        fontSize: 12,
                        borderRadius: "20px",
                        minWidth: 65,
                      }}
                    />
                  </TableCell>

                  <TableCell sx={{ fontWeight: 500, minWidth: 125 }}>
                    {request.senderName}
                  </TableCell>

<TableCell
  sx={{
    minWidth: 250,
    maxWidth: 280,
    whiteSpace: "normal",
  }}
>
  <Stack spacing={0.7}>
    <Typography fontSize={13} fontWeight={600}>
      {request.complaint}
    </Typography>

    {Number(request.incomingReplyCount || 0) > 0 && (
      <>
        <Chip
          label="New Reply"
          size="small"
          sx={{
            width: "fit-content",
            height: 22,
            bgcolor: "#FFF0C2",
            color: "#A66A00",
            fontWeight: 700,
            fontSize: 10,
          }}
        />

        <Typography
          fontSize={11}
          color="#64748B"
          sx={{
            bgcolor: "#FFF8E5",
            p: 1,
            borderRadius: 1.5,
            overflow: "hidden",
            textOverflow: "ellipsis",
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
          }}
        >
          ↳ {request.latestMessageSenderType} replied:{" "}
          {request.latestMessage}
        </Typography>
      </>
    )}
  </Stack>
</TableCell>

                  <TableCell sx={{ minWidth: 150 }}>
                    {request.attachmentName ? (
                      <Stack direction="row" alignItems="center" spacing={0.5}>
                        <FileDownloadIcon
                          sx={{ fontSize: 17, color: "#526A9F" }}
                        />
                        <Typography
                          sx={{
                            fontSize: 12,
                            color: "#435F9D",
                            fontWeight: 500,
                            maxWidth: 140,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                          title={request.attachmentName}
                        >
                          {request.attachmentName}
                        </Typography>
                      </Stack>
                    ) : (
                      <Typography sx={{ fontSize: 12, color: "#9CA3AF" }}>
                        No attachment
                      </Typography>
                    )}
                  </TableCell>

                  {/* Assigned To */}
<TableCell sx={{ minWidth: 145 }}>
  <Chip
    label={request.assignedTo || "Unassigned"}
    size="small"
    sx={{
      bgcolor: request.assignedTo ? "#E8EFFF" : "#F1F5F9",
      color: request.assignedTo ? "#3157B7" : "#64748B",
      fontWeight: 600,
      fontSize: 11,
      borderRadius: "20px",
      maxWidth: 145,
    }}
  />
</TableCell>
{/* Due In */}
<TableCell sx={{ minWidth: 130 }}>
  {(() => {
    const due = getDueLabel(request);

    return (
      <Chip
        label={due.label}
        size="small"
        sx={{
          bgcolor: due.bgcolor,
          color: due.color,
          fontWeight: 600,
          fontSize: 11,
          borderRadius: "20px",
          whiteSpace: "nowrap",
        }}
      />
    );
  })()}
</TableCell>

                  <TableCell>
                    <Chip
                      label={request.priority}
                      size="small"
                      sx={{
                        ...getPriorityColor(request.priority),
                        fontWeight: 600,
                        fontSize: 12,
                        borderRadius: "20px",
                      }}
                    />
                  </TableCell>

                  <TableCell>
                    <Chip
                      label={request.status}
                      size="small"
                      sx={{
                        ...getStatusColor(request.status),
                        fontWeight: 600,
                        fontSize: 12,
                        borderRadius: "20px",
                        whiteSpace: "nowrap",
                      }}
                    />
                  </TableCell>

                  <TableCell
                    sx={{
                      whiteSpace: "nowrap",
                      fontSize: 13,
                    }}
                  >
                    {request.submittedAt}
                  </TableCell>

{/* Details Column */}
<TableCell sx={{ minWidth: 100 }}>
  <Button
    size="small"
    onClick={() => handleView(request)}
    startIcon={<VisibilityOutlinedIcon />}
    sx={{
      textTransform: "none",
      color: "#435F9D",
      fontWeight: 600,
    }}
  >
    View
  </Button>
</TableCell>

{/* Action Column */}
<TableCell sx={{ minWidth: 140 }}>
<Button
  size="small"
  variant="contained"
  onClick={() => handleEdit(request)}
  sx={{
    textTransform: "none",
    fontSize: 12,
    borderRadius: "8px",
    boxShadow: "none",
    whiteSpace: "nowrap",

    backgroundColor:
      Number(request.incomingReplyCount || 0) > 0
        ? "#E99500"
        : "#4F6CF8",

    color: "#FFFFFF",

    "&:hover": {
      backgroundColor:
        Number(request.incomingReplyCount || 0) > 0
          ? "#CC8000"
          : "#3D58DC",
      boxShadow: "none",
    },
  }}
>
  <Stack direction="row" spacing={1} alignItems="center">
    <EditOutlinedIcon sx={{ fontSize: 16 }} />

    Reply / Update

    {Number(request.incomingReplyCount || 0) > 0 && (
      <Box
        sx={{
          bgcolor: "#FFFFFF",
          color: "#A66A00",
          borderRadius: "50%",
          width: 20,
          height: 20,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 11,
          fontWeight: 700,
        }}
      >
        {request.incomingReplyCount}
      </Box>
    )}
  </Stack>
</Button>
</TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={12} align="center" sx={{ py: 5 }}>
                  <Typography color="text.secondary">
                    No support requests found.
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Pagination */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "flex-end",
          mt: 2.5,
          mb: 2,
        }}
      >
        <Pagination
          count={Math.max(
            1,
            Math.ceil(filteredRequests.length / rowsPerPage)
          )}
          page={page}
          onChange={(_, value) => setPage(value)}
          color="primary"
          shape="rounded"
        />
      </Box>

      {/* View Complaint Dialog */}
      <Dialog
        open={viewDialog}
        onClose={handleCloseView}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontWeight: 600,
          }}
        >
          Support Request Details

          <IconButton onClick={handleCloseView}>
            <CloseIcon />
          </IconButton>
        </DialogTitle>

        <Divider />

        <DialogContent>
          {selectedRequest && (
            <Stack spacing={2} sx={{ pt: 1 }}>
              <Box>
                <Typography color="text.secondary" fontSize={12}>
                  Ticket ID
                </Typography>
                <Typography fontWeight={600}>
                  {selectedRequest.ticketId}
                </Typography>
              </Box>

              <Box>
                <Typography color="text.secondary" fontSize={12}>
                  Sender Name
                </Typography>
                <Typography fontWeight={500}>
                  {selectedRequest.senderName}
                </Typography>
              </Box>

              <Box>
                <Typography color="text.secondary" fontSize={12}>
                  User Type
                </Typography>
                <Chip
                  label={selectedRequest.userType}
                  size="small"
                  sx={getUserColor(selectedRequest.userType)}
                />
              </Box>

              <Box>
                <Typography color="text.secondary" fontSize={12}>
                  Complaint / Issue
                </Typography>
                <Typography fontWeight={600}>
                  {selectedRequest.complaint}
                </Typography>
              </Box>

              {selectedRequest.category && (
                <Box>
                  <Typography color="text.secondary" fontSize={12}>
                    Category
                  </Typography>
                  <Typography fontWeight={500}>
                    {selectedRequest.category}
                  </Typography>
                </Box>
              )}

              <Box>
                <Typography color="text.secondary" fontSize={12}>
                  Description
                </Typography>
                <Typography
                  sx={{
                    mt: 0.5,
                    p: 2,
                    backgroundColor: "#F8FAFC",
                    borderRadius: 2,
                    lineHeight: 1.7,
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                  }}
                >
                  {selectedRequest.description}
                </Typography>
              </Box>

              {/* Attachment Preview Section */}
              <Box>
                <Typography color="text.secondary" fontSize={12}>
                  Attachment / Screenshot
                </Typography>

                {selectedRequest.attachmentName ? (
                  <Paper
                    elevation={0}
                    sx={{
                      mt: 1,
                      p: 1.5,
                      border: "1px solid #E2E8F0",
                      borderRadius: 2,
                      backgroundColor: "#F8FAFC",
                    }}
                  >
                    <Stack
                      direction="row"
                      alignItems="center"
                      justifyContent="space-between"
                      spacing={1}
                    >
                      <Stack
                        direction="row"
                        spacing={1}
                        alignItems="center"
                        sx={{ minWidth: 0, flex: 1 }}
                      >
                        <FileDownloadIcon sx={{ color: "#526A9F" }} />

                        <Box sx={{ minWidth: 0 }}>
                          <Typography
                            fontSize={13}
                            fontWeight={600}
                            sx={{
                              overflowWrap: "anywhere",
                            }}
                          >
                            {selectedRequest.attachmentName}
                          </Typography>

                          <Typography fontSize={11} color="text.secondary">
                            Attached file
                          </Typography>
                        </Box>
                      </Stack>

                      {selectedRequest.attachmentUrl && (
                        <Stack
                          direction="row"
                          spacing={0.5}
                          alignItems="center"
                          flexShrink={0}
                        >
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={
                              attachmentPreviewLoading ? (
                                <CircularProgress size={14} />
                              ) : (
                                <VisibilityOutlinedIcon />
                              )
                            }
                            onClick={handleAttachmentPreview}
                            disabled={attachmentPreviewLoading}
                            sx={{
                              textTransform: "none",
                              color: "#435F9D",
                              borderColor: "#8998BB",
                              borderRadius: "8px",
                            }}
                          >
                            View
                          </Button>

                          <Tooltip title="Download attachment">
                            <span>
                              <IconButton
                                size="small"
                                onClick={handleAttachmentDownload}
                                sx={{
                                  color: "#435F9D",
                                  border: "1px solid #D5DCE8",
                                  borderRadius: "8px",
                                }}
                              >
                                <FileDownloadOutlinedIcon fontSize="small" />
                              </IconButton>
                            </span>
                          </Tooltip>
                        </Stack>
                      )}
                    </Stack>

                    {/* Attachment Preview */}
                    {attachmentPreviewLoading && (
                      <Box
                        sx={{
                          display: "flex",
                          justifyContent: "center",
                          alignItems: "center",
                          py: 4,
                        }}
                      >
                        <CircularProgress size={26} />
                        <Typography
                          sx={{
                            ml: 1.5,
                            fontSize: 13,
                            color: "#64748B",
                          }}
                        >
                          Loading attachment...
                        </Typography>
                      </Box>
                    )}

                    {!attachmentPreviewLoading && attachmentPreviewUrl && (
                      <Box
                        sx={{
                          mt: 2,
                          border: "1px solid #DCE3ED",
                          borderRadius: 2,
                          backgroundColor: "#FFFFFF",
                          overflow: "hidden",
                        }}
                      >
                        <Box
                          sx={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            px: 1.5,
                            py: 1,
                            borderBottom: "1px solid #E2E8F0",
                          }}
                        >
                          <Typography
                            fontSize={12}
                            fontWeight={600}
                            color="#475569"
                          >
                            Attachment Preview
                          </Typography>

                          <Tooltip title="Close preview">
                            <IconButton
                              size="small"
                              onClick={clearAttachmentPreview}
                            >
                              <CloseIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </Box>

                        {attachmentPreviewType === "pdf" && (
                          <Box
                            component="iframe"
                            src={attachmentPreviewUrl}
                            title="Support attachment PDF preview"
                            sx={{
                              display: "block",
                              width: "100%",
                              height: 450,
                              border: 0,
                              backgroundColor: "#F8FAFC",
                            }}
                          />
                        )}

                        {attachmentPreviewType === "unsupported" && (
                          <Box sx={{ p: 2.5 }}>
                            <Typography
                              fontSize={13}
                              color="text.secondary"
                              textAlign="center"
                            >
                              Preview is not available for this file type.
                              Please use the download button to open it.
                            </Typography>
                          </Box>
                        )}
                      </Box>
                    )}
                  </Paper>
                ) : (
                  <Typography
                    sx={{ mt: 1, fontSize: 13, color: "#9CA3AF" }}
                  >
                    No attachment provided.
                  </Typography>
                )}
              </Box>

              <Stack direction="row" spacing={4}>
                <Box>
                  <Typography color="text.secondary" fontSize={12}>
                    Priority
                  </Typography>
                  <Chip
                    label={selectedRequest.priority}
                    size="small"
                    sx={getPriorityColor(selectedRequest.priority)}
                  />
                </Box>

                <Box>
                  <Typography color="text.secondary" fontSize={12}>
                    Status
                  </Typography>
                  <Chip
                    label={selectedRequest.status}
                    size="small"
                    sx={getStatusColor(selectedRequest.status)}
                  />
                </Box>
              </Stack>

              <Box>
                <Typography color="text.secondary" fontSize={12}>
                  Submitted At
                </Typography>
                <Typography>{selectedRequest.submittedAt}</Typography>
              </Box>
            </Stack>
          )}
        </DialogContent>

        <DialogActions sx={{ p: 2 }}>
          <Button
            onClick={handleCloseView}
            variant="outlined"
            sx={{ textTransform: "none" }}
          >
            Close
          </Button>
        </DialogActions>
      </Dialog>


{/* Full Screen Image Preview Dialog */}
<Dialog
  open={viewDialog && !!attachmentPreviewUrl && attachmentPreviewType === "image"}
  onClose={clearAttachmentPreview}
  maxWidth={false}
  PaperProps={{
    sx: {
      width: "90vw",
      height: "90vh",
      maxWidth: "1200px",
      m: 2,
      borderRadius: "12px",
      backgroundColor: "#111827",
      position: "relative",
      overflow: "hidden",
    },
  }}
>
  {/* Close Button */}
  <IconButton
    onClick={clearAttachmentPreview}
    sx={{
      position: "absolute",
      top: 12,
      right: 12,
      zIndex: 2,
      color: "#FFFFFF",
      backgroundColor: "rgba(0,0,0,0.6)",
      "&:hover": {
        backgroundColor: "rgba(0,0,0,0.85)",
      },
    }}
  >
    <CloseIcon />
  </IconButton>

  {/* Image in Center */}
  <Box
    sx={{
      width: "100%",
      height: "100%",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      p: 3,
    }}
  >
    <Box
      component="img"
      src={attachmentPreviewUrl}
      alt={selectedRequest?.attachmentName || "Support attachment"}
      sx={{
        maxWidth: "100%",
        maxHeight: "100%",
        objectFit: "contain",
      }}
    />
  </Box>
</Dialog>


      {/* Edit Complaint Dialog */}

{/* Reply / Update Dialog */}
<Dialog
  open={editDialog}
  onClose={() => !saving && setEditDialog(false)}
  fullWidth
  maxWidth="sm"
  fullScreen={false}
  sx={{
    "& .MuiDialog-container": {
      alignItems: { xs: "flex-end", sm: "center" },
    },
  }}
  PaperProps={{
    sx: {
      borderRadius: { xs: "20px 20px 0 0", sm: "20px" },
      m: 0,
      width: "100%",
      maxWidth: { xs: "100%", sm: "600px" },
      maxHeight: { xs: "92vh", sm: "92vh" },
      display: "flex",
      flexDirection: "column",
    },
  }}
>
  <DialogTitle
    sx={{
      display: "flex",
      justifyContent: "space-between",
      alignItems: "flex-start",
      borderBottom: "1px solid #E5E7EB",
      pb: 2,
    }}
  >
    <Box>
      <Typography fontSize={13} color="#64748B" fontWeight={600}>
        #{selectedRequest?.ticketId} · {selectedRequest?.userType}: {selectedRequest?.senderName}
      </Typography>
      <Typography fontSize={19} fontWeight={700} color="#111827" mt={0.5}>
        {selectedRequest?.complaint}
      </Typography>
    </Box>

    <IconButton
      onClick={() => setEditDialog(false)}
      disabled={saving}
      size="small"
    >
      <CloseIcon />
    </IconButton>
  </DialogTitle>

  <DialogContent dividers sx={{ p: 2.5 }}>
    {selectedRequest && (
      <Stack spacing={2.5}>

        {/* Conversation Thread */}
        <Box>
          <Stack direction="row" justifyContent="space-between" mb={1}>
            <Typography fontSize={12} fontWeight={700} color="#64748B">
              CONVERSATION THREAD ({messages.length})
            </Typography>
          </Stack>

          <Paper
            elevation={0}
            sx={{
              p: 1.5,
              bgcolor: "#F8FAFC",
              border: "1px solid #E2E8F0",
              borderRadius: 2,
              maxHeight: 190,
              overflowY: "auto",
            }}
          >
            {messagesLoading ? (
              <Box display="flex" justifyContent="center" py={2}>
                <CircularProgress size={22} />
              </Box>
            ) : messages.length > 0 ? (
              <Stack spacing={1.2}>
                {messages.map((message, index) => {
                  const sender =
                    message.senderName ||
                    message.sender_name ||
                    message.senderType ||
                    message.sender_type ||
                    "User";

                  const messageText =
                    message.message || message.content || "";

                  const date =
                    message.createdAt ||
                    message.created_at;

                  return (
                    <Box
                      key={message.id || index}
                      sx={{
                        p: 1.3,
                        bgcolor: "#FFFFFF",
                        border: "1px solid #D8F0E7",
                        borderRadius: 2,
                      }}
                    >
                      <Stack
                        direction="row"
                        justifyContent="space-between"
                        flexWrap="wrap"
                        gap={0.5}
                      >
                        <Typography
                          fontSize={11}
                          fontWeight={700}
                          color="#168447"
                        >
                          {sender}
                        </Typography>

                        <Typography fontSize={10} color="#94A3B8">
                          {date ? new Date(date).toLocaleString() : ""}
                        </Typography>
                      </Stack>

                      <Typography
                        fontSize={12}
                        color="#334155"
                        mt={0.7}
                        sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
                      >
                        {messageText}
                      </Typography>
                    </Box>
                  );
                })}
              </Stack>
            ) : (
              <Typography
                textAlign="center"
                fontSize={12}
                color="#94A3B8"
                py={2}
              >
                No conversation messages yet.
              </Typography>
            )}
          </Paper>
        </Box>

        {/* Assign To */}
        <Box>
          <Typography fontSize={12} fontWeight={700} color="#475569" mb={1}>
            1. ASSIGN TO
          </Typography>

          <TextField
            select
            fullWidth
            size="small"
            value={editAssignedTo}
            onChange={(e) => setEditAssignedTo(e.target.value)}
          >
            <MenuItem value="">Unassigned</MenuItem>
            <MenuItem value="Developer">Developer</MenuItem>
            <MenuItem value="Admin">Admin</MenuItem>
            <MenuItem value="Content Employee">Content Employee</MenuItem>
            <MenuItem value="Compliance Team">Compliance Team</MenuItem>
          </TextField>
        </Box>

        {/* Due Date */}
        <Box>
          <Typography fontSize={12} fontWeight={700} color="#475569" mb={1}>
            2. DUE DATE & DAYS TO COMPLETE
          </Typography>

          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap mb={1.2}>
            {[1, 2, 3, 5, 7].map((days) => {
              const date = new Date();
              date.setDate(date.getDate() + days);
              const dateValue = [
                date.getFullYear(),
                String(date.getMonth() + 1).padStart(2, "0"),
                String(date.getDate()).padStart(2, "0"),
              ].join("-");

              return (
                <Button
                  key={days}
                  size="small"
                  variant={editDueDate === dateValue ? "contained" : "outlined"}
                  onClick={() => setEditDueDate(dateValue)}
                  sx={{
                    flex: "1 1 65px",
                    minWidth: 65,
                    borderRadius: 2,
                    textTransform: "none",
                    color: editDueDate === dateValue ? "#FFFFFF" : "#475569",
                    borderColor: "#E2E8F0",
                    bgcolor: editDueDate === dateValue ? "#4F6CF8" : "#FFFFFF",
                    "&:hover": {
                      bgcolor: editDueDate === dateValue ? "#3D58DC" : "#F1F5F9",
                    },
                  }}
                >
                  {days} {days === 1 ? "Day" : "Days"}
                </Button>
              );
            })}
          </Stack>

          <TextField
            fullWidth
            size="small"
            type="date"
            value={editDueDate}
            onChange={(e) => setEditDueDate(e.target.value)}
            InputLabelProps={{ shrink: true }}
          />
        </Box>

        {/* Status */}
        <Box>
          <Typography fontSize={12} fontWeight={700} color="#475569" mb={1}>
            3. STATUS
          </Typography>

          <Stack direction="row" spacing={1}>
            {(["IN PROGRESS", "RESOLVED", "CLOSED"] as const).map((status) => (
              <Button
                key={status}
                fullWidth
                size="small"
                variant={editStatus === status ? "contained" : "outlined"}
                onClick={() => setEditStatus(status)}
                sx={{
                  borderRadius: 2,
                  fontSize: 10,
                  fontWeight: 700,
                  minWidth: 0,
                  px: 0.5,
                  color: editStatus === status ? "#FFFFFF" : "#475569",
                  bgcolor: editStatus === status ? "#405DE6" : "#FFFFFF",
                  borderColor: "#E2E8F0",
                  "&:hover": {
                    bgcolor: editStatus === status ? "#3049C5" : "#F1F5F9",
                  },
                }}
              >
                {status}
              </Button>
            ))}
          </Stack>
        </Box>

        {/* Reply */}
        <Box>
          <Typography fontSize={12} fontWeight={700} color="#475569" mb={1}>
            4. SEND RESOLUTION NOTE / REPLY
          </Typography>

          <Stack direction="row" spacing={1} mb={1}>
            <Chip
              size="small"
              label="Work Started"
              onClick={() => setNewMessage("We have started working on your issue. We will update you shortly.")}
              sx={{ bgcolor: "#EFF6FF", color: "#3157B7", fontSize: 10 }}
            />
            <Chip
              size="small"
              label="Issue Resolved"
              onClick={() => {
                setNewMessage("Your issue has been resolved. Please verify and let us know if you need further assistance.");
                setEditStatus("RESOLVED");
              }}
              sx={{ bgcolor: "#E7F8EF", color: "#168447", fontSize: 10 }}
            />
          </Stack>

          <TextField
            fullWidth
            multiline
            minRows={3}
            maxRows={5}
            placeholder={`Write a resolution note or reply to ${selectedRequest.senderName}...`}
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
          />
        </Box>
      </Stack>
    )}
  </DialogContent>

  <DialogActions sx={{ p: 2 }}>
    <Button
      onClick={() => setEditDialog(false)}
      disabled={saving}
      sx={{ textTransform: "none", color: "#64748B" }}
    >
      Cancel
    </Button>

    <Button
      variant="contained"
      onClick={handleSave}
      disabled={saving}
      startIcon={
        saving ? <CircularProgress size={15} color="inherit" /> : <CheckCircleOutlineIcon />
      }
      sx={{
        textTransform: "none",
        borderRadius: 2,
        bgcolor: "#16A765",
        "&:hover": { bgcolor: "#128653" },
      }}
    >
      {saving ? "Saving..." : "Save & Send Update"}
    </Button>
  </DialogActions>
</Dialog>


      {/* Snackbar */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() =>
          setSnackbar((prev) => ({ ...prev, open: false }))
        }
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          onClose={() =>
            setSnackbar((prev) => ({ ...prev, open: false }))
          }
          severity={snackbar.severity}
          variant="filled"
          sx={{ width: "100%" }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default AdminSupportRequests;
