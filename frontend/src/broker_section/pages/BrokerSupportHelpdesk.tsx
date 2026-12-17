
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
   Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  CircularProgress,
  Alert,
} from "@mui/material";
import {
  initializeSupportTickets,
  getUnreadSupportTicketIds,
  markSupportTicketsViewed,
} from "../../utils/supportTicketUpdates";
import ReplyIcon from "@mui/icons-material/Reply";
import SendIcon from "@mui/icons-material/Send";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";

import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import CloseIcon from "@mui/icons-material/Close";
import SupportAgentIcon from "@mui/icons-material/SupportAgent";

interface SupportTicket {
  id: number;
  ticketId: string;
  issue: string;
  category: string;
  description: string;
  priority: "LOW" | "MEDIUM" | "HIGH";
  status: "OPEN" | "IN PROGRESS" | "RESOLVED" | "CLOSED";
  submittedAt: string;
  updatedAt: string;
  latestAdminNote?: string | null;
}
interface SupportMessage {
  id: number;
  supportRequestId: number;
  senderUserId: number | null;
  senderType: string;
  senderName: string;
  message: string;
  createdAt: string;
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
  const [conversationOpen, setConversationOpen] = useState(false);
const [selectedTicket, setSelectedTicket] =
  useState<SupportTicket | null>(null);

const [messages, setMessages] = useState<SupportMessage[]>([]);
const [messageText, setMessageText] = useState("");

const [loadingMessages, setLoadingMessages] = useState(false);
const [sendingMessage, setSendingMessage] = useState(false);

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
    category: ticket.category,
    description: ticket.description,
    priority: ticket.priority,
    status: ticket.status,
    submittedAt: ticket.submittedAt,
    updatedAt: ticket.updatedAt,
    latestAdminNote: ticket.latestAdminNote,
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
// --------------------------------------------------
// OPEN BROKER SUPPORT CONVERSATION
// --------------------------------------------------

const handleOpenConversation = async (ticket: SupportTicket) => {
  const token = localStorage.getItem("token");
  if (!token) return;

  setSelectedTicket(ticket);
  setConversationOpen(true);
  setMessages([]);
  setMessageText("");
  setLoadingMessages(true);

  if (unreadTicketIds.includes(ticket.ticketId)) {
    markSupportTicketsViewed([ticket]);

    setUnreadTicketIds((previous) =>
      previous.filter((id) => id !== ticket.ticketId)
    );
  }

  try {
    const response = await axios.get(
      `${API_URL}/api/support/${ticket.id}/messages`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (response.data.success) {
      setMessages(response.data.data || []);

      setTickets((previous) =>
        previous.map((item) =>
          item.id === ticket.id
            ? { ...item, latestAdminNote: null }
            : item
        )
      );

      await fetchMyTickets();
    }
  } catch (error) {
    console.error("Fetch conversation error:", error);
    showSnackbar("Unable to load conversation.", "error");
  } finally {
    setLoadingMessages(false);
  }
};

// --------------------------------------------------
// SEND BROKER REPLY
// --------------------------------------------------

const handleSendMessage = async () => {
  const token = localStorage.getItem("token");

  if (!selectedTicket || !messageText.trim() || !token) return;

  try {
    setSendingMessage(true);

    const response = await axios.post(
      `${API_URL}/api/support/${selectedTicket.id}/messages`,
      {
        message: messageText.trim(),
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (response.data.success) {
      setMessageText("");

      const messagesResponse = await axios.get(
        `${API_URL}/api/support/${selectedTicket.id}/messages`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setMessages(messagesResponse.data.data || []);

      await fetchMyTickets();
    }
  } catch (error: any) {
    showSnackbar(
      error.response?.data?.message || "Unable to send reply.",
      "error"
    );
  } finally {
    setSendingMessage(false);
  }
};

// --------------------------------------------------
// QUICK REPLIES
// --------------------------------------------------

const handleQuickReply = (message: string) => {
  setMessageText(message);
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

{/* RIGHT: RECENT SUPPORT TICKETS */}

<Paper
  elevation={0}
  sx={{
    p: { xs: 1.5, sm: 2 },
    border: "1px solid #E2E8F0",
    borderRadius: "12px",
    backgroundColor: "#FFFFFF",
    minWidth: 0,
  }}
>
  <Box
    sx={{
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      mb: 1.5,
    }}
  >
    <Typography sx={{ fontSize: 19, fontWeight: 700, color: "#111827" }}>
      Your Recent Support Tickets
    </Typography>

    {unreadTicketIds.length > 0 && (
      <Chip
        size="small"
        label={`${unreadTicketIds.length} Updated`}
        sx={{
          bgcolor: "#DBEAFE",
          color: "#1D4ED8",
          fontWeight: 700,
          fontSize: 10,
        }}
      />
    )}
  </Box>

  <Box
    sx={{
      border: "1px solid #E2E8F0",
      borderRadius: "12px",
      overflow: "hidden",
    }}
  >
    <Box
      sx={{
        display: { xs: "none", sm: "grid" },
        gridTemplateColumns: "1fr 2fr 0.8fr 1fr 0.9fr",
        gap: 1,
        p: 1.5,
        backgroundColor: "#F8FAFC",
      }}
    >
      {["TICKET ID", "ISSUE NAME", "PRIORITY", "STATUS", "ACTION"].map(
        (heading) => (
          <Typography
            key={heading}
            sx={{ fontSize: 10, fontWeight: 700, color: "#64748B" }}
          >
            {heading}
          </Typography>
        )
      )}
    </Box>

    {loadingTickets ? (
      <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
        <CircularProgress size={25} />
      </Box>
    ) : tickets.length === 0 ? (
      <Typography
        sx={{ textAlign: "center", py: 4, fontSize: 13, color: "#94A3B8" }}
      >
        No support tickets submitted yet.
      </Typography>
    ) : (
      tickets.map((ticket) => {
        const isUnread = unreadTicketIds.includes(ticket.ticketId);
        const canReply = !["RESOLVED", "CLOSED"].includes(ticket.status);

        return (
          <Box
            key={ticket.id}
            sx={{
              display: { xs: "flex", sm: "grid" },
              flexDirection: "column",
              gridTemplateColumns: "1fr 2fr 0.8fr 1fr 0.9fr",
              gap: { xs: 1.2, sm: 1 },
              alignItems: { sm: "center" },
              p: 1.5,
              borderTop: "1px solid #E2E8F0",
              backgroundColor: isUnread ? "#F0FDF9" : "#FFFFFF",
              borderLeft: isUnread
                ? "4px solid #22C55E"
                : "4px solid transparent",
            }}
          >
            <Box>
              <Box sx={{ display: "flex", alignItems: "center", gap: 0.7 }}>
                <Typography sx={{ fontSize: 13, fontWeight: 700 }}>
                  {ticket.ticketId}
                </Typography>

                {isUnread && (
                  <Chip
                    size="small"
                    label="NEW NOTE"
                    sx={{
                      height: 21,
                      backgroundColor: "#2563EB",
                      color: "#FFFFFF",
                      fontSize: 9,
                      fontWeight: 700,
                    }}
                  />
                )}
              </Box>

              {ticket.latestAdminNote && (
                <Typography sx={{ fontSize: 10, color: "#15803D", mt: 0.5 }}>
                  <CheckCircleOutlineIcon
                    sx={{ fontSize: 12, verticalAlign: "middle", mr: 0.3 }}
                  />
                  Admin Replied
                </Typography>
              )}
            </Box>

            <Box sx={{ minWidth: 0 }}>
              <Typography
                sx={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#1E293B",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {ticket.issue}
              </Typography>

              {ticket.latestAdminNote && (
                <Box
                  sx={{
                    mt: 0.5,
                    px: 1,
                    py: 0.5,
                    borderRadius: "7px",
                    backgroundColor: "#D1FAE5",
                    display: "flex",
                    alignItems: "center",
                    gap: 0.5,
                    minWidth: 0,
                  }}
                >
                  <Typography
                    sx={{
                      fontSize: 11,
                      color: "#065F46",
                      overflow: "hidden",
                      whiteSpace: "nowrap",
                      textOverflow: "ellipsis",
                    }}
                  >
                    <b>Admin:</b> {ticket.latestAdminNote}
                  </Typography>
                </Box>
              )}
            </Box>

            <Box>
              <Chip
                size="small"
                label={ticket.priority}
                sx={{
                  ...getPriorityColor(ticket.priority),
                  fontSize: 10,
                  height: 23,
                  fontWeight: 700,
                }}
              />
            </Box>

            <Box>
              <Chip
                size="small"
                label={ticket.status}
                sx={{
                  ...getStatusColor(ticket.status),
                  fontSize: 10,
                  height: 23,
                  fontWeight: 700,
                }}
              />
            </Box>

            <Box>
              <Button
                size="small"
                variant={canReply ? "contained" : "outlined"}
                startIcon={<ReplyIcon sx={{ fontSize: 15 }} />}
                onClick={() => handleOpenConversation(ticket)}
                sx={{
                  width: { xs: "100%", sm: "auto" },
                  minWidth: 80,
                  borderRadius: "8px",
                  textTransform: "none",
                  fontSize: 11,
                  fontWeight: 600,
                  backgroundColor: canReply ? "#4059D8" : "#F8FAFC",
                  color: canReply ? "#FFFFFF" : "#475569",
                  borderColor: "#CBD5E1",
                  "&:hover": {
                    backgroundColor: canReply ? "#3347B5" : "#F1F5F9",
                  },
                }}
              >
                {canReply ? "Reply" : "View"}
              </Button>
            </Box>
          </Box>
        );
      })
    )}
  </Box>

  <Typography sx={{ fontSize: 11, color: "#94A3B8", mt: 1.5 }}>
    Track the status of your previously submitted complaints here.
  </Typography>
</Paper>
      </Box>
{/* BROKER SUPPORT CONVERSATION */}

<Dialog
  open={conversationOpen}
  onClose={() => setConversationOpen(false)}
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
      borderRadius: {
        xs: "20px 20px 0 0",
        sm: "20px",
      },
      width: "100%",
      maxWidth: { xs: "100%", sm: "600px" },
      minHeight: { xs: "75vh", sm: 500 },
      maxHeight: { xs: "92vh", sm: "85vh" },
      m: 0,
      position: "relative",
    },
  }}
>
  <DialogTitle
    sx={{
      px: 2.5,
      py: 1.5,
      borderBottom: "1px solid #E2E8F0",
    }}
  >
    <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
      <Box>
        {selectedTicket && (
          <>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Typography sx={{ fontSize: 13, fontWeight: 700, color: "#4059D8" }}>
                #{selectedTicket.ticketId}
              </Typography>

              <Chip
                size="small"
                label={selectedTicket.status}
                sx={{
                  ...getStatusColor(selectedTicket.status),
                  height: 22,
                  fontSize: 10,
                  fontWeight: 700,
                }}
              />
            </Box>

            <Typography sx={{ fontSize: 17, fontWeight: 700, mt: 0.5 }}>
              {selectedTicket.issue}
            </Typography>
          </>
        )}
      </Box>

      <IconButton
        size="small"
        onClick={() => setConversationOpen(false)}
        sx={{ alignSelf: "flex-start" }}
      >
        <CloseIcon />
      </IconButton>
    </Box>
  </DialogTitle>

  <DialogContent
    sx={{
      px: 2.5,
      py: 1.5,
      backgroundColor: "#FFFFFF",
      minHeight: 300,
      maxHeight: 450,
      overflowY: "auto",
    }}
  >
    {loadingMessages ? (
      <Box sx={{ display: "flex", justifyContent: "center", py: 5 }}>
        <CircularProgress size={28} />
      </Box>
    ) : messages.length === 0 ? (
      <Typography
        sx={{ textAlign: "center", color: "#94A3B8", py: 5, fontSize: 13 }}
      >
        No messages yet. You can send a message to the admin team.
      </Typography>
    ) : (
      <Stack spacing={1.5}>
        {messages.map((msg) => {
          const isBroker = msg.senderType?.toUpperCase() === "BROKER";

          return (
            <Box
              key={msg.id}
              sx={{
                display: "flex",
                justifyContent: isBroker ? "flex-end" : "flex-start",
              }}
            >
              <Box
                sx={{
                  width: "fit-content",
                  maxWidth: "80%",
                  minWidth: "45%",
                  px: 1.5,
                  py: 1.2,
                  borderRadius: "15px",
                  backgroundColor: isBroker ? "#EFF6FF" : "#ECFDF5",
                  border: `1px solid ${isBroker ? "#BFDBFE" : "#A7F3D0"}`,
                }}
              >
                <Box
                  sx={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 2,
                    mb: 0.5,
                  }}
                >
                  <Typography
                    sx={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: isBroker ? "#3156A3" : "#047857",
                    }}
                  >
                    {isBroker ? "Your Reply" : "Admin"}
                  </Typography>

                  <Typography sx={{ fontSize: 9, color: "#94A3B8" }}>
                    {new Date(msg.createdAt).toLocaleString()}
                  </Typography>
                </Box>

                <Typography
                  sx={{
                    fontSize: 13,
                    color: "#334155",
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                  }}
                >
                  {msg.message}
                </Typography>
              </Box>
            </Box>
          );
        })}
      </Stack>
    )}
  </DialogContent>

  <DialogActions
    sx={{
      display: "block",
      px: 2.5,
      py: 1.5,
      borderTop: "1px solid #E2E8F0",
    }}
  >
    {selectedTicket &&
    ["RESOLVED", "CLOSED"].includes(selectedTicket.status) ? (
      <Typography sx={{ fontSize: 12, color: "#64748B" }}>
        This ticket is {selectedTicket.status}. Replies are disabled.
      </Typography>
    ) : (
      <>
        <Typography sx={{ fontSize: 13, fontWeight: 700, color: "#475569", mb: 1 }}>
          Reply to Admin
        </Typography>

        <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
          {["Thanks", "Resolved"].map((reply) => (
            <Button
              key={reply}
              size="small"
              variant="outlined"
              onClick={() => handleQuickReply(reply)}
              sx={{
                borderRadius: "20px",
                textTransform: "none",
                color: "#1E293B",
                borderColor: "#E2E8F0",
                fontSize: 11,
                fontWeight: 600,
              }}
            >
              {reply}
            </Button>
          ))}
        </Stack>

        <Stack direction="row" spacing={1} alignItems="center">
          <TextField
            fullWidth
            multiline
            maxRows={3}
            placeholder="Write your reply..."
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSendMessage();
              }
            }}
            sx={{
              "& .MuiOutlinedInput-root": {
                borderRadius: "12px",
                fontSize: 13,
              },
            }}
          />

          <Button
            variant="contained"
            disabled={!messageText.trim() || sendingMessage}
            onClick={() => void handleSendMessage()}
            sx={{
              minWidth: 90,
              height: 62,
              borderRadius: "12px",
              backgroundColor: "#4059D8",
              textTransform: "none",
              "&:hover": { backgroundColor: "#3347B5" },
            }}
          >
            {sendingMessage ? (
              <CircularProgress size={20} color="inherit" />
            ) : (
              <>
                Send
                <SendIcon sx={{ fontSize: 17, ml: 0.7 }} />
              </>
            )}
          </Button>
        </Stack>
      </>
    )}
  </DialogActions>
</Dialog>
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
