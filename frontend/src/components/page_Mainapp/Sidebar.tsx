import {
  Avatar,
  Box,
  Drawer,
  List,
  ListItemButton,
  ListItemText,
  Typography,
  Divider,
  Stack,
  IconButton,
  useMediaQuery,
  useTheme,

} from "@mui/material";
// import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import CloseIcon from "@mui/icons-material/Close";
import { Link, useLocation, useNavigate } from "react-router-dom";
import type { SidebarItem } from "../../types/sidebar";
import { useState } from "react";
import axios from "axios";
import { getLoginRoute } from "../../utils/authRedirect";


export interface SidebarProps {
  open?: boolean;
  onClose?: () => void;
  items: SidebarItem[];
}

const drawerWidth = 220;
const HEADER_HEIGHT = 64;

const Sidebar = ({ open = false, onClose, items }: SidebarProps) => {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up("sm"));
  const location = useLocation();

  const isActive = (path: string) => location.pathname === path;

  const getNavItemStyles = (active: boolean) => ({
    borderRadius: 999,
    mx: 1.5,
    mb: 0.5,
    px: 2,
    color: active ? "#020617" : "#e5e7eb",
    backgroundColor: active ? "#D8D4F4" : "transparent",
    "&:hover": {
      backgroundColor: "#D8D4F4",
      color: "#020617",
    },
  });

  const [username] = useState(() => localStorage.getItem("username") ?? "");


  const navigate = useNavigate();

const handleLogout = async () => {
  try {
    const token = localStorage.getItem("token");

    const API_URL =
      import.meta.env.VITE_API_URL 

    await axios.post(
      `${API_URL}/api/auth/logout`,
      {},
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

  } catch (error) {
    console.error("Logout error:", error);
  } finally {

    const role = localStorage.getItem("role");

    // clear storage AFTER audit log is saved
    const viewedSupportTickets = localStorage.getItem(
  "support_ticket_last_viewed_v2"
);

localStorage.clear();

if (viewedSupportTickets) {
  localStorage.setItem(
    "support_ticket_last_viewed_v2",
    viewedSupportTickets
  );
}

    navigate(getLoginRoute(role), { replace: true });
  }
};


  const content = (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
      {/* Mobile header row: Tarkashh + Close */}
      <Box
        sx={{
          display: { xs: "flex", sm: "none" },
          alignItems: "center",
          justifyContent: "space-between",
          px: 2,
          pt: 2,
          pb: 1,
          minHeight: 56,
        }}
      >
        <Typography
          sx={{
            fontWeight: 600,
            fontSize: 18,
            color: "white",
            display: "block",
          }}
        >
          Tarkashh
        </Typography>
        <IconButton
          onClick={onClose}
          sx={{
            color: "white",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
          size="small"
        >
          <CloseIcon sx={{ fontSize: 24 }} />
        </IconButton>
      </Box>

      {/* Desktop Tarkashh header aligned with header bar */}
      <List
        sx={{
          display: { xs: "none", sm: "block" },
          mt: 0,
          mb: 0,
          p: 0, // remove default List padding so divider aligns pixel-perfect with header bottom
        }}
      >
        <ListItemButton
          component={Link}
          to="/dashboard"
          sx={{
            color: "inherit",
            height: HEADER_HEIGHT,
            minHeight: HEADER_HEIGHT,
            py: 0,
            px: 2,
            "&:hover": { backgroundColor: "transparent" },
          }}
          disableRipple
          onClick={onClose}
        >
          <Typography sx={{ fontWeight: 600, fontSize: 18, lineHeight: 1 }}>
            Tarkashh
          </Typography>
        </ListItemButton>
      </List>

      <Box>
        <Divider
          sx={{
            borderColor: "rgba(255,255,255,0.2)",
            mx: 1.5,
            mt: { xs: 1, sm: 0 },
            display: { xs: "block", sm: "block" },
          }}
        />

        <List sx={{ mt: 2 }}>
          {items.map((item) => (
            <ListItemButton
              key={item.path}
              component={Link}
              to={item.path}
              sx={getNavItemStyles(isActive(item.path))}
              onClick={onClose}
            >
              {item.icon}
              <ListItemText primary={item.label} />
            </ListItemButton>
          ))}
        </List>
      </Box>

      <Box sx={{ mt: "auto", pb: 2 }}>
        <Divider sx={{ borderColor: "rgba(255,255,255,0.2)", mx: 1.5 }} />
        <Box sx={{ px: 2, pt: 1.5 }}>
          <Stack direction="row" alignItems="center" spacing={1.5}>
            <Avatar
              sx={{
                width: 40,
                height: 40,
                bgcolor: "#D8D4F4",
                color: "#020617",
                fontSize: 18,
              }}
            >
              {username.charAt(0).toUpperCase()}
            </Avatar>
            <Box sx={{ minWidth: 0, overflow: 'hidden' }}>
              <Typography noWrap sx={{ fontSize: 14, fontWeight: 600 }}>
                {username}
              </Typography>
              <Typography
                onClick={handleLogout}
                sx={{
                  fontSize: 12,
                  opacity: 0.8,
                  cursor: "pointer",
                  "&:hover": { textDecoration: "underline" },
                }}
              >
                Log out
              </Typography>
            </Box>
          </Stack>
        </Box>
      </Box>
    </Box>
  );

  return (
    <>
      {/* Mobile temporary drawer */}
      <Drawer
        variant="temporary"
        open={!isDesktop && open}
        onClose={onClose}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: "block", sm: "none" },
          zIndex: (theme) => theme.zIndex.drawer + 2, // Ensure drawer is above header
          [`& .MuiDrawer-paper`]: {
            width: 280, // Wider on mobile for better touch targets
            backgroundColor: "#4F6CF8",
            color: "white",
            borderRight: "none",
            // Drawer slides from top of screen, covering the header
            top: 0,
            height: "100%", // Use 100% instead of 100vh to avoid mobile address bar issues
          },
        }}
      >
        {content}
      </Drawer>

      {/* Desktop permanent drawer */}
      <Drawer
        variant="permanent"
        sx={{
          display: { xs: "none", sm: "block" },
          width: drawerWidth,
          [`& .MuiDrawer-paper`]: {
            width: drawerWidth,
            backgroundColor: "#4F6CF8",
            color: "white",
            borderRight: "none",
            top: 0,
            height: "100%",
          },
        }}
        open
      >
        {content}
      </Drawer>
    </>
  );
};

export default Sidebar;


