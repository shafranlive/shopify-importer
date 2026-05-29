/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      colors: {
        // CSS-variable-driven palette — works across light & dark
        background:      'var(--bg)',
        surface:         'var(--surface)',
        'surface-2':     'var(--surface-2)',
        'surface-3':     'var(--surface-3)',
        border:          'var(--border)',
        'border-light':  'var(--border-light)',
        foreground:      'var(--fg)',
        'foreground-2':  'var(--fg-2)',
        'foreground-3':  'var(--fg-3)',
        accent:          'var(--accent-bg)',
        'accent-fg':     'var(--accent-fg)',
        // Status colours — same in both themes
        success:         '#22c55e',
        'success-dim':   '#16a34a',
        error:           '#ef4444',
        'error-dim':     '#dc2626',
        warning:         '#f59e0b',
        info:            '#3b82f6',
      },
      animation: {
        'fade-in': 'fadeIn 0.2s ease-in-out',
        'slide-in': 'slideIn 0.2s ease-out',
      },
      keyframes: {
        fadeIn:  { from: { opacity: '0' }, to: { opacity: '1' } },
        slideIn: { from: { transform: 'translateY(-8px)', opacity: '0' }, to: { transform: 'translateY(0)', opacity: '1' } },
      },
    },
  },
  plugins: [],
};
