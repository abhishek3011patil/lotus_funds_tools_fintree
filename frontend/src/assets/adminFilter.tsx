
import React from "react";
import Box from "@mui/material/Box";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";

export type AdminFilterValue = "All" | "Pending" | "Approved" | "Rejected";

type AdminFilterProps = {
  value: AdminFilterValue;
  onChange: (value: AdminFilterValue) => void;
  counts: Record<AdminFilterValue, number>;
};

const filterOptions = [
  { value: "All", color: "#1E293B", bg: "#1E293B", text: "#FFFFFF" },
  { value: "Pending", color: "#B45309", bg: "#FEF3C7", text: "#B45309" },
  { value: "Approved", color: "#047857", bg: "#D1FAE5", text: "#047857" },
  { value: "Rejected", color: "#E11D48", bg: "#FFE4E6", text: "#E11D48" },
] as const;

const AdminFilter = ({ value, onChange, counts }: AdminFilterProps) => {
  return (
    <ToggleButtonGroup
      size="small"
      exclusive
      value={value}
      onChange={(_, nextValue: AdminFilterValue | null) => {
        if (nextValue) onChange(nextValue);
      }}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.5,
        p: 0.5,
        borderRadius: "15px",
        backgroundColor: "#F1F5F9",
        border: "1px solid #E2E8F0",

        "& .MuiToggleButtonGroup-grouped": {
          border: "1px solid transparent !important",
          borderRadius: "11px !important",
          margin: 0,
        },
      }}
    >
      {filterOptions.map((option) => (
        <ToggleButton
          key={option.value}
          value={option.value}
          disableRipple
          sx={{
            px: 1.8,
            py: 0.8,
            gap: 1,
            fontSize: "13px",
            fontWeight: 500,
            color: "#334155",
            whiteSpace: "nowrap",
            textTransform: "uppercase",

            "&.Mui-selected": {
              backgroundColor: "#FFFFFF",
              color: "#0F172A",
              border: "1px solid #E2E8F0 !important",
              boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
            },

            "&.Mui-selected:hover": {
              backgroundColor: "#FFFFFF",
            },

            "&:hover": {
              backgroundColor: "#E8EDF5",
            },
          }}
        >
          {option.value}

          <Box
            component="span"
            sx={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 23,
              height: 23,
              px: 0.5,
              borderRadius: "50px",
              fontSize: "12px",
              fontWeight: 600,
              backgroundColor: option.bg,
              color: option.text,
            }}
          >
            {counts[option.value]}
          </Box>
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
};

export default AdminFilter;
