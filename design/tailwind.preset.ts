import type { Config } from 'tailwindcss'
// Pakai sebagai presets: [require('../../design/tailwind.preset')] di tailwind.config
const preset: Partial<Config> = {
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: '#102A56', 2: '#183A75' },
        blue: { DEFAULT: '#2878F0', action: '#1F63D6', hover: '#1A56BC' },
        sky: '#8ECDF5',
        cloud: '#EAF4FF',
        muted: '#4A5B7A',
        line: { DEFAULT: '#D3E3F7', strong: '#B8CFEE' },
        ok: { DEFAULT: '#13795B', bg: '#DDF4EA' },
        warn: { DEFAULT: '#8A5A00', bg: '#FCEFD2' },
        danger: { DEFAULT: '#B3321F', bg: '#FBE3DE' },
      },
      fontFamily: {
        head: ['Sora', 'system-ui', 'sans-serif'],
        body: ['Public Sans', 'system-ui', 'sans-serif'],
        mono: ['IBM Plex Mono', 'ui-monospace', 'monospace'],
      },
      borderRadius: { sm: '10px', md: '14px', lg: '20px' },
      boxShadow: { card: '0 1px 2px rgba(16,42,86,.08),0 6px 16px rgba(16,42,86,.06)', float: '0 16px 32px rgba(16,42,86,.22)' },
    },
  },
}
export default preset
