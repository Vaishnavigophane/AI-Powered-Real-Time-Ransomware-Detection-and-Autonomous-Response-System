import { createTheme } from "@mui/material/styles";

export const sentraTheme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#0D9488",
      light: "#2DD4BF",
      dark: "#0F766E",
      contrastText: "#FFFFFF",
    },
    secondary: {
      main: "#0A1628",
      light: "#16263B",
      contrastText: "#FFFFFF",
    },
    error: {
      main: "#E5484D",
      light: "#FDEAEA",
    },
    warning: {
      main: "#DB9B2A",
      light: "#FCF3E1",
    },
    info: {
      main: "#2F80ED",
      light: "#EAF2FE",
    },
    success: {
      main: "#1C9F6C",
      light: "#E5F7EF",
    },
    background: {
      default: "#F4F7F9",
      paper: "#FFFFFF",
    },
    text: {
      primary: "#12262F",
      secondary: "#5B7382",
    },
    divider: "#DCE6EA",
  },
  shape: {
    borderRadius: 8,
  },
  typography: {
    fontFamily: '"IBM Plex Sans", "Inter", system-ui, -apple-system, sans-serif',
    h5: { fontWeight: 600, letterSpacing: "-0.015em" },
    h6: { fontWeight: 600, fontSize: "1.02rem" },
    subtitle2: { fontWeight: 600, fontSize: "0.875rem" },
    button: { textTransform: "none", fontWeight: 500 },
  },
  components: {
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          border: "1px solid #DCE6EA",
          borderRadius: 10,
          boxShadow: "0 1px 3px rgba(10, 22, 40, 0.05)",
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        outlined: {
          borderColor: "#DCE6EA",
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        head: {
          fontWeight: 600,
          fontSize: "0.75rem",
          textTransform: "uppercase",
          letterSpacing: "0.04em",
          color: "#5B7382",
          backgroundColor: "#F8FAFB",
          borderBottom: "1px solid #DCE6EA",
        },
        body: {
          fontSize: "0.83rem",
          borderBottom: "1px solid #EEF4F6",
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { fontWeight: 500 },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: { borderRadius: 6, boxShadow: "none" },
      },
    },
  },
});
