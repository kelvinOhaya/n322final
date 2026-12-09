// src/theme/tokens.ts
export const tokens = {
  colors: {
    // Primary brand color
    primary: "#4f46e5",
    // Secondary accent used for chips, tertiary actions
    secondary: "#eeebff",
    // Background of the entire app
    background: "#faf9f6",
    // Surface / card background
    surface: "#ffffff",
    // On‑primary text color (white)
    onPrimary: "#ffffff",
    // Text colors
    textPrimary: "#141416",
    textSecondary: "#666570",
    // Border / divider color
    border: "#eceae4",
    // Status colors (approximated from the design)
    success: "#ddf3e8",
    // Solid high-contrast fill for active membership / RSVP buttons.
    buttonSuccess: "#196345",
    warning: "#fff0c9",
    error: "#f5e6e8",
    errorText: "#9c3340",
    searchBackground: "#f0efeb",
    artsChip: "#fff0c9",
    artsChipText: "#705315",
    sportsChip: "#ddf3e8",
    sportsChipText: "#196345",
    cultureChip: "#e3f1fa",
    cultureChipText: "#265f82",
  },
  spacing: {
    4: 4,
    8: 8,
    12: 12,
    16: 16,
    20: 20,
    24: 24,
    32: 32,
    40: 40,
    48: 48,
    56: 56,
    64: 64,
  },
  radius: {
    sm: 4,
    md: 8,
    lg: 12,
    xl: 16,
    card: 20,
    eventCard: 22,
    navigation: 28,
    pill: 999,
  },
  typography: {
    // Font families used in the Figma file
    fontFamily: {
      inter: "Inter",
      outfit: "Outfit",
    },
    // Size → {fontSize, lineHeight, fontWeight}
    size: {
      9: { fontSize: 9, lineHeight: 11, fontWeight: "400" as const },
      10: { fontSize: 10, lineHeight: 14, fontWeight: "400" as const },
      11: { fontSize: 11, lineHeight: 14, fontWeight: "600" as const },
      12: { fontSize: 12, lineHeight: 14, fontWeight: "600" as const }, // SemiBold used for chips/buttons
      13: { fontSize: 13, lineHeight: 16, fontWeight: "400" as const },
      14: { fontSize: 14, lineHeight: 18, fontWeight: "400" as const },
      16: { fontSize: 16, lineHeight: 20, fontWeight: "400" as const },
      18: { fontSize: 18, lineHeight: 22, fontWeight: "600" as const }, // headline
      21: { fontSize: 21, lineHeight: 26, fontWeight: "600" as const }, // section titles
      24: { fontSize: 24, lineHeight: 30, fontWeight: "600" as const }, // main headline
      29: { fontSize: 29, lineHeight: 39, fontWeight: "600" as const }, // Discover headline
    },
  },
  sizes: {
    touchTarget: 44,
    profileAvatar: 44,
    searchBar: 48,
    categoryChip: 30,
    clubCardWidth: 148,
    clubCardHeight: 208,
    clubEmblem: 52,
    clubHubAvatar: 76,
    profileClubAvatar: 40,
    eventCoverHeight: 112,
    attendeeAvatar: 24,
    navigationBar: 70,
  },
} as const;

export type Tokens = typeof tokens;
