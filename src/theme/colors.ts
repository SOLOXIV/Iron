/**
 * Calm, minimalist, reverent palette.
 * Softer khaki for surfaces and banners.
 */
export const colors = {
  // Neutrals – softer khaki
  background: '#F5F0E8',
  surface: '#EDE9E0',
  surfaceSubtle: '#E5E0D6',

  // Borders
  border: '#D9D4CA',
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

  // Prayer card box (solid)
  prayerCardBg: '#E8E4DA',
  // Prayer card glass – semi-transparent to show background
  prayerCardBgGlass: 'rgba(232, 228, 218, 0.72)',
  prayerCardBorderGlass: 'rgba(255, 255, 255, 0.5)',
} as const;
