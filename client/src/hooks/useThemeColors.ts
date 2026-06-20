import { useState, useEffect, useMemo } from 'react';

function useCSSVar(name: string, fallback: string): string {
  const [value, setValue] = useState(fallback);
  useEffect(() => {
    const update = () => {
      const cs = getComputedStyle(document.documentElement);
      const v = cs.getPropertyValue(name).trim();
      setValue(v || fallback);
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, [name, fallback]);
  return value;
}

export function useThemeColors() {
  const bg = useCSSVar('--bg-main', '#f1f5f9');
  const surface = useCSSVar('--bg-surface', '#ffffff');
  const border = useCSSVar('--border-color', '#e2e8f0');
  const text = useCSSVar('--text-primary', '#0f172a');
  const textSec = useCSSVar('--text-secondary', '#64748b');
  const accent = useCSSVar('--accent', '#636df1');
  const accentGlow = useCSSVar('--accent-glow', 'rgba(99, 102, 241, 0.1)');
  const brandPrimary = useCSSVar('--brand-primary', '#636df1');
  const brandSecondary = useCSSVar('--brand-secondary', '#100a89');
  const shadowColor = useCSSVar('--shadow-color', 'rgba(0,0,0,0.05)');
  return useMemo(() => ({
    bg, surface, border, text, textSec, accent, accentGlow, brandPrimary, brandSecondary, shadowColor,
  }), [bg, surface, border, text, textSec, accent, accentGlow, brandPrimary, brandSecondary, shadowColor]);
}
