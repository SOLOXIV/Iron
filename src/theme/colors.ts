/**
 * Calm, minimalist, reverent palette.
 * No bright gamified colors.
 */
export const colors = {
  // Neutrals
  background: '#FAFAF9',
  surface: '#FFFFFF',
  surfaceSubtle: '#F5F5F4',

  // Borders
  border: '#E7E5E4',
  borderFocus: '#A8A29E',

  // Text
  text: '#1C1917',
  textSecondary: '#78716C',
  textMuted: '#A8A29E',

  // Primary CTA – warm, solid
  primary: '#57534E',
  primaryPressed: '#44403C',

  // Secondary / outline
  secondary: '#78716C',
  secondaryBorder: '#D6D3D1',

  // Status (subtle)
  success: '#4D7C0F',
  successBg: '#ECFCCB',
  error: '#B91C1C',
  errorBg: '#FEE2E2',
  warning: '#A16207',
  warningBg: '#FEF3C7',

  // Pills
  pillActive: '#E7E5E4',
  pillAnswered: '#DCFCE7',
  pillStillWaiting: '#FEF9C3',
  pillChanged: '#E0E7FF',

  // Prayer card box
  prayerCardBg: '#F5F3ED',
} as const;
