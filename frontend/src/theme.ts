export const lightTheme = {
  background: "#F2F4F7",
  surface: "#FFFFFF",
  primary: "#FF6B6B",
  primaryContent: "#FFFFFF",
  secondary: "#FFD166",
  secondaryContent: "#1E293B",
  success: "#06D6A0",
  warning: "#F77F00",
  danger: "#D90429",
  textMain: "#1E293B",
  textMuted: "#64748B",
  border: "#E2E8F0",
  routeLine: "#4361EE",
};

export const darkTheme = {
  background: "#0F172A",
  surface: "#1E293B",
  primary: "#FF6B6B",
  primaryContent: "#FFFFFF",
  secondary: "#FFD166",
  secondaryContent: "#0F172A",
  success: "#06D6A0",
  warning: "#F77F00",
  danger: "#EF233C",
  textMain: "#F8FAFC",
  textMuted: "#94A3B8",
  border: "#334155",
  routeLine: "#4CC9F0",
};

export type ThemeColors = typeof lightTheme;

export const INCIDENT_TYPES: {
  key: string;
  label: string;
  icon: string;
  color: string;
}[] = [
  { key: "traffic", label: "Traffic", icon: "car", color: "#D90429" },
  { key: "police", label: "Police", icon: "shield-halved", color: "#4361EE" },
  { key: "crash", label: "Crash", icon: "car-burst", color: "#F77F00" },
  { key: "hazard", label: "Hazard", icon: "triangle-exclamation", color: "#FFD166" },
  { key: "closure", label: "Closure", icon: "road-barrier", color: "#64748B" },
  { key: "map_issue", label: "Map Issue", icon: "map-location-dot", color: "#9D4EDD" },
];
