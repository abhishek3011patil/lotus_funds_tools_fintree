
import React, { useEffect, useState } from "react";
import axios from "axios";

import {
  Box,
  Paper,
  Typography,
  TextField,
  MenuItem,
  Button,
  Chip,
  Stack,
  Divider,
  IconButton,
  Snackbar,
  Alert,
} from "@mui/material";
import {
  initializeSupportTickets,
  getUnreadSupportTicketIds,
  markSupportTicketsViewed,
} from "../../utils/supportTicketUpdates";

import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import CloseIcon from "@mui/icons-material/Close";
import SupportAgentIcon from "@mui/icons-material/SupportAgent";

interface SupportTicket {
  id: number;
  ticketId: string;
  issue: string;
  priority: "LOW" | "MEDIUM" | "HIGH";
  status: "OPEN" | "IN PROGRESS" | "RESOLVED" | "CLOSED";
  submittedAt: string;
  updatedAt: string;
}

const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

const BrokerSupportHelpdesk: React.FC = () => {
  const username = localStorage.getItem("username") || "Broker";

  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("");
  const [priority, setPriority] = useState<"LOW" | "MEDIUM" | "HIGH">("LOW");
  const [description, setDescription] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [unreadTicketIds, setUnreadTicketIds] = useState<string[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [snackbar, setSnackbar] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState("");
  const [snackbarSeverity, setSnackbarSeverity] = useState<
    "success" | "error" | "info"
  >("success");

  const [dragActive, setDragActive] = useState(false);

  // --------------------------------------------------
  // AUTH HEADERS
  // --------------------------------------------------

  const getAuthHeaders = () => {
    const token = localStorage.getItem("token");

    return {
      Authorization: `Bearer ${token}`,
    };
  };

  // --------------------------------------------------
  // SHOW SNACKBAR
  // --------------------------------------------------

  const showSnackbar = (
    message: string,
    severity: "success" | "error" | "info" = "success"
  ) => {
    setSnackbarMessage(message);
    setSnackbarSeverity(severity);
    setSnackbar(true);
  };

  // --------------------------------------------------
  // FETCH MY SUPPORT TICKETS
  // --------------------------------------------------

  const fetchMyTickets = async () => {
    try {
      setLoadingTickets(true);

      const token = localStorage.getItem("token");

      if (!token) {
        showSnackbar("Please login again to view your support tickets.", "error");
        return;
      }

      const response = await axios.get(
        `${API_URL}/api/support/my-requests`,
        {
          headers: getAuthHeaders(),
        }
      );

const responseData = response.data?.data || [];

const formattedTickets: SupportTicket[] = responseData.map(
  (ticket: any) => ({
    id: ticket.id,
    ticketId: ticket.ticketId,
    issue: ticket.complaint,
    priority: ticket.priority,
    status: ticket.status,
    submittedAt: ticket.submittedAt,
    updatedAt: ticket.updatedAt,
  })
);

initializeSupportTickets(formattedTickets);

setTickets(formattedTickets);

setUnreadTicketIds(
  getUnreadSupportTicketIds(formattedTickets)
);
    } catch (error: any) {
      console.error("Fetch support tickets error:", error);

      showSnackbar(
        error.response?.data?.message ||
          "Unable to fetch your support tickets.",
        "error"
      );
    } finally {
      setLoadingTickets(false);
    }
  };

  // Fetch tickets when the page opens
// Fetch tickets when page opens and refresh every 10 seconds
useEffect(() => {
  void fetchMyTickets();

  const intervalId = window.setInterval(() => {
    void fetchMyTickets();
  }, 10000);

  const handleUpdate = () => {
    void fetchMyTickets();
  };

  window.addEventListener(
    "support-ticket-updates-changed",
    handleUpdate
  );

  return () => {
    window.clearInterval(intervalId);

    window.removeEventListener(
      "support-ticket-updates-changed",
      handleUpdate
    );
  };
}, []);

// Mark updated ticket as read when clicked
const handleTicketClick = (ticket: SupportTicket) => {
  if (!unreadTicketIds.includes(ticket.ticketId)) return;

  markSupportTicketsViewed([ticket]);

  setUnreadTicketIds((previous) =>
    previous.filter((id) => id !== ticket.ticketId)
  );
};

  // --------------------------------------------------
  // FILE VALIDATION
  // --------------------------------------------------

  const handleFile = (file?: File) => {
    if (!file) return;

    const allowedExtensions = [
      ".pdf",
      ".jpg",
      ".jpeg",
      ".png",
      ".webp",
      ".xls",
      ".xlsx",
    ];

    const extension = file.name
      .substring(file.name.lastIndexOf("."))
      .toLowerCase();

    if (!allowedExtensions.includes(extension)) {
      showSnackbar(
        "Only PDF, JPG, JPEG, PNG, WEBP, XLS and XLSX files are allowed.",
        "error"
      );
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showSnackbar("File size should not exceed 5 MB.", "error");
      return;
    }

    setAttachment(file);
  };

  // --------------------------------------------------
  // SUBMIT SUPPORT REQUEST
  // --------------------------------------------------

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!subject.trim() || !category || !description.trim()) {
      showSnackbar("Please fill in all required fields.", "error");
      return;
    }

    const token = localStorage.getItem("token");

    if (!token) {
      showSnackbar("Your session has expired. Please login again.", "error");
      return;
    }

    try {
      setSubmitting(true);

      const formData = new FormData();

      formData.append("complaint", subject.trim());
      formData.append("category", category);
      formData.append("description", description.trim());
      formData.append("priority", priority);

      if (attachment) {
        formData.append("attachment", attachment);
      }

      const response = await axios.post(
        `${API_URL}/api/support`,
        formData,
        {
          headers: getAuthHeaders(),
        }
      );

      if (response.data?.success) {
        setSubject("");
        setCategory("");
        setPriority("LOW");
        setDescription("");
        setAttachment(null);

        // Refresh the actual tickets from the database
        await fetchMyTickets();

        showSnackbar(
          `Support request ${response.data.data?.ticketId || ""} submitted successfully.`,
          "success"
        );

        // Clear file input
        const fileInput = document.getElementById(
          "broker-support-file"
        ) as HTMLInputElement | null;

        if (fileInput) {
          fileInput.value = "";
        }
      } else {
        showSnackbar(
          response.data?.message || "Unable to submit support request.",
          "error"
        );
      }
    } catch (error: any) {
      console.error("Submit support request error:", error);

      showSnackbar(
        error.response?.data?.message ||
          "Unable to submit your complaint. Please try again.",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  // --------------------------------------------------
  // PRIORITY COLORS
  // --------------------------------------------------

  const getPriorityColor = (value: string) => {
    switch (value) {
      case "HIGH":
        return {
          bgcolor: "#FEE2E2",
          color: "#DC2626",
        };
      case "MEDIUM":
        return {
          bgcolor: "#FEEDCF",
          color: "#B45309",
        };
      default:
        return {
          bgcolor: "#E2E8F0",
          color: "#475569",
        };
    }
  };

  // --------------------------------------------------
  // STATUS COLORS
  // --------------------------------------------------

  const getStatusColor = (value: string) => {
    switch (value) {
      case "OPEN":
        return {
          bgcolor: "#FDE68A",
          color: "#92400E",
        };
      case "IN PROGRESS":
        return {
          bgcolor: "#BFDBFE",
          color: "#1D4ED8",
        };
      case "RESOLVED":
        return {
          bgcolor: "#BBF7D0",
          color: "#15803D",
        };
      case "CLOSED":
        return {
          bgcolor: "#E2E8F0",
          color: "#475569",
        };
      default:
        return {};
    }
  };

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <Box
      sx={{
        width: "100%",
        maxWidth: "1500px",
        mx: "auto",
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
          mb: 2.5,
        }}
      >
        <SupportAgentIcon sx={{ color: "#5271FF", fontSize: 28 }} />

        <Box>
          <Typography
            sx={{
              fontSize: 22,
              fontWeight: 700,
              color: "#111827",
            }}
          >
            Support Helpdesk
          </Typography>

          <Typography sx={{ fontSize: 13, color: "#64748B" }}>
            Raise complaints and track your support requests.
          </Typography>
        </Box>
      </Box>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            lg: "1.8fr 0.95fr",
          },
          gap: 2,
          alignItems: "start",
        }}
      >
        {/* LEFT: RAISE SUPPORT TICKET */}

        <Paper
          elevation={0}
          sx={{
            p: { xs: 2, sm: 2.5 },
            border: "1px solid #E2E8F0",
            borderRadius: "12px",
            backgroundColor: "#FFFFFF",
          }}
        >
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: { xs: "flex-start", sm: "center" },
              flexWrap: "wrap",
              gap: 1,
            }}
          >
            <Box>
              <Typography
                sx={{
                  fontSize: 23,
                  fontWeight: 700,
                  color: "#111827",
                }}
              >
                Raise a Support Ticket
              </Typography>

              <Typography sx={{ fontSize: 13, color: "#64748B" }}>
                Submit your issue to the admin team. We will review and
                respond as soon as possible.
              </Typography>
            </Box>

            <Typography
              sx={{
                fontSize: 13,
                color: "#475569",
              }}
            >
              Logged in as:{" "}
              <Box
                component="span"
                sx={{ fontWeight: 700, color: "#111827" }}
              >
                {username} (Broker)
              </Box>
            </Typography>
          </Box>

          <Divider sx={{ my: 2 }} />

          <Box
            component="form"
            onSubmit={handleSubmit}
            sx={{
              display: "flex",
              flexDirection: "column",
              gap: 2,
            }}
          >
            {/* SUBJECT */}

            <Box>
              <Typography sx={labelStyle}>
                Subject / Issue Title
              </Typography>

              <TextField
                fullWidth
                size="small"
                placeholder="e.g., Broker portal login issue"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                required
              />
            </Box>

            {/* CATEGORY */}

            <Box>
              <Typography sx={labelStyle}>Category</Typography>

              <TextField
                select
                fullWidth
                size="small"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                required
                SelectProps={{
                  displayEmpty: true,
                  renderValue: (value) =>
                    value ? String(value) : "Select complaint category",
                }}
              >
                <MenuItem value="" disabled>
                  Select complaint category
                </MenuItem>

                <MenuItem value="Technical Issue">
                  Technical Issue
                </MenuItem>
                <MenuItem value="Login / Access Issue">
                  Login / Access Issue
                </MenuItem>
                <MenuItem value="Research Calls">
                  Research Calls
                </MenuItem>
                <MenuItem value="Client Management">
                  Client Management
                </MenuItem>
                <MenuItem value="Subscription / Payment">
                  Subscription / Payment
                </MenuItem>
                <MenuItem value="Notifications">
                  Notifications
                </MenuItem>
                <MenuItem value="Other">Other</MenuItem>
              </TextField>
            </Box>

            {/* PRIORITY */}

            <Box>
              <Typography sx={labelStyle}>Priority</Typography>

              <Stack direction="row" spacing={1}>
                {(["LOW", "MEDIUM", "HIGH"] as const).map((item) => {
                  const colors = getPriorityColor(item);
                  const selected = priority === item;

                  return (
                    <Button
                      key={item}
                      type="button"
                      onClick={() => setPriority(item)}
                      variant="outlined"
                      sx={{
                        minWidth: 90,
                        borderRadius: "25px",
                        textTransform: "none",
                        fontWeight: 600,
                        fontSize: 13,
                        color: selected ? colors.color : "#64748B",
                        backgroundColor: selected
                          ? colors.bgcolor
                          : "#FFFFFF",
                        borderColor: selected
                          ? colors.color
                          : "#CBD5E1",
                        "&:hover": {
                          backgroundColor: colors.bgcolor,
                          borderColor: colors.color,
                        },
                      }}
                    >
                      {item.charAt(0) + item.slice(1).toLowerCase()}
                    </Button>
                  );
                })}
              </Stack>
            </Box>

            {/* DESCRIPTION */}

            <Box>
              <Typography sx={labelStyle}>
                Describe Your Complaint
              </Typography>

              <TextField
                fullWidth
                multiline
                minRows={3}
                maxRows={6}
                placeholder="Provide as much detail as possible to help us troubleshoot and respond."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
              />
            </Box>

            {/* ATTACHMENT */}

            <Box>
              <Typography sx={labelStyle}>
                Attachment / Screenshot (optional)
              </Typography>

              <Box
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  handleFile(e.dataTransfer.files[0]);
                }}
                sx={{
                  border: "1.5px dashed",
                  borderColor: dragActive ? "#5271FF" : "#94A3B8",
                  borderRadius: "9px",
                  p: 2,
                  textAlign: "center",
                  backgroundColor: dragActive ? "#EEF2FF" : "#F8FAFC",
                  transition: "0.2s",
                }}
              >
                <input
                  type="file"
                  id="broker-support-file"
                  hidden
                  accept=".pdf,.jpg,.jpeg,.png,.webp,.xls,.xlsx"
                  onChange={(e) => handleFile(e.target.files?.[0])}
                />

                <label htmlFor="broker-support-file">
                  <Stack
                    alignItems="center"
                    spacing={0.5}
                    sx={{ cursor: "pointer" }}
                  >
                    <CloudUploadOutlinedIcon
                      sx={{ fontSize: 30, color: "#5271FF" }}
                    />

                    <Typography
                      sx={{ fontSize: 13, fontWeight: 500, color: "#334155" }}
                    >
                      Upload screenshot or drag here
                    </Typography>

                    <Typography sx={{ fontSize: 11, color: "#94A3B8" }}>
                      PDF, JPG, PNG, WEBP, XLS or XLSX (Max 5 MB)
                    </Typography>
                  </Stack>
                </label>
              </Box>

              {attachment && (
                <Box
                  sx={{
                    mt: 1,
                    p: 1,
                    border: "1px solid #E2E8F0",
                    borderRadius: 2,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1,
                  }}
                >
                  <Stack
                    direction="row"
                    alignItems="center"
                    spacing={1}
                    sx={{ minWidth: 0 }}
                  >
                    <AttachFileIcon sx={{ color: "#5271FF" }} />

                    <Typography
                      sx={{
                        fontSize: 12,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {attachment.name}
                    </Typography>
                  </Stack>

                  <IconButton
                    size="small"
                    type="button"
                    onClick={() => {
                      setAttachment(null);

                      const fileInput = document.getElementById(
                        "broker-support-file"
                      ) as HTMLInputElement | null;

                      if (fileInput) fileInput.value = "";
                    }}
                  >
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </Box>
              )}
            </Box>

            {/* SUBMIT */}

            <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
              <Button
                type="submit"
                variant="contained"
                disabled={submitting}
                sx={{
                  backgroundColor: "#22C55E",
                  color: "#FFFFFF",
                  px: 3,
                  py: 1,
                  borderRadius: "9px",
                  textTransform: "none",
                  fontWeight: 600,
                  "&:hover": {
                    backgroundColor: "#16A34A",
                  },
                  "&.Mui-disabled": {
                    backgroundColor: "#86EFAC",
                    color: "#FFFFFF",
                  },
                }}
              >
                {submitting ? "Submitting..." : "Submit Complaint"}
              </Button>
            </Box>
          </Box>
        </Paper>

        {/* RIGHT: RECENT SUPPORT TICKETS */}

        <Paper
          elevation={0}
          sx={{
            p: 2,
            border: "1px solid #E2E8F0",
            borderRadius: "12px",
            backgroundColor: "#FFFFFF",
          }}
        >
          <Typography
            sx={{
              fontSize: 19,
              fontWeight: 700,
              mb: 1.5,
              color: "#111827",
            }}
          >
            Your Recent Support Tickets
          </Typography>

          <Box
            sx={{
              border: "1px solid #E2E8F0",
              borderRadius: "12px",
              overflow: "hidden",
            }}
          >
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "0.8fr 1.8fr 0.9fr 1.1fr",
                gap: 0.5,
                p: 1.2,
                backgroundColor: "#F1F5F9",
                alignItems: "center",
              }}
            >
              {["TICKET ID", "ISSUE NAME", "PRIORITY", "STATUS"].map(
                (heading) => (
                  <Typography
                    key={heading}
                    sx={{
                      fontSize: 10,
                      fontWeight: 700,
                      color: "#334155",
                    }}
                  >
                    {heading}
                  </Typography>
                )
              )}
            </Box>

            {loadingTickets ? (
              <Typography
                sx={{
                  textAlign: "center",
                  py: 4,
                  fontSize: 13,
                  color: "#64748B",
                }}
              >
                Loading your support tickets...
              </Typography>
            ) : tickets.length === 0 ? (
              <Typography
                sx={{
                  textAlign: "center",
                  py: 4,
                  fontSize: 13,
                  color: "#94A3B8",
                }}
              >
                No support tickets submitted yet.
              </Typography>
            ) : (
tickets.map((ticket) => {
  const isUnread = unreadTicketIds.includes(ticket.ticketId);

  return (
    <Box
      key={ticket.id}
      onClick={() => handleTicketClick(ticket)}
      sx={{
        display: "grid",
        gridTemplateColumns: "0.8fr 1.8fr 0.9fr 1.1fr",
        gap: 0.5,
        alignItems: "center",
        p: 1.2,
        borderTop: "1px solid #E2E8F0",
        backgroundColor: isUnread ? "#EFF6FF" : "#FFFFFF",
        borderLeft: isUnread
          ? "4px solid #3B82F6"
          : "4px solid transparent",
        cursor: isUnread ? "pointer" : "default",
        transition: "background-color 0.2s",
        "&:hover": {
          backgroundColor: isUnread ? "#DBEAFE" : "#F8FAFC",
        },
      }}
    >
      {/* TICKET ID + UPDATED LABEL */}
      <Box>
        <Typography sx={{ fontSize: 12, fontWeight: 600 }}>
          {ticket.ticketId}
        </Typography>

        {isUnread && (
          <Typography
            sx={{
              fontSize: 9,
              fontWeight: 700,
              color: "#2563EB",
              mt: 0.3,
            }}
          >
            UPDATED
          </Typography>
        )}
      </Box>

      {/* ISSUE NAME */}
      <Typography
        title={ticket.issue}
        sx={{
          fontSize: 11.5,
          overflow: "hidden",
          whiteSpace: "nowrap",
          textOverflow: "ellipsis",
        }}
      >
        {ticket.issue}
      </Typography>

      {/* PRIORITY */}
      <Chip
        size="small"
        label={ticket.priority}
        sx={{
          ...getPriorityColor(ticket.priority),
          fontSize: 10,
          height: 23,
          fontWeight: 600,
        }}
      />

      {/* STATUS */}
      <Chip
        size="small"
        label={ticket.status}
        sx={{
          ...getStatusColor(ticket.status),
          fontSize: 9,
          height: 23,
          fontWeight: 600,
        }}
      />
    </Box>
  );
})
                  )}
          </Box>

          <Typography
            sx={{
              fontSize: 11,
              color: "#94A3B8",
              mt: 1.5,
            }}
          >
            Track the status of your previously submitted complaints here.
          </Typography>
        </Paper>
      </Box>

      {/* SNACKBAR */}

      <Snackbar
        open={snackbar}
        autoHideDuration={4000}
        onClose={() => setSnackbar(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          severity={snackbarSeverity}
          onClose={() => setSnackbar(false)}
          sx={{ width: "100%" }}
        >
          {snackbarMessage}
        </Alert>
      </Snackbar>
    </Box>
  );
};

const labelStyle = {
  fontSize: 14,
  fontWeight: 600,
  color: "#1E293B",
  mb: 0.8,
};

export default BrokerSupportHelpdesk;
