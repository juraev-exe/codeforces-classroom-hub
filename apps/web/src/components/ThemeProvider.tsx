'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

type Theme = 'glass' | 'minimal';
type Mode = 'dark' | 'light';
type NavPosition = 'top' | 'bottom';

interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  mode: Mode;
  setMode: (mode: Mode) => void;
  navPosition: NavPosition;
  setNavPosition: (position: NavPosition) => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'glass',
  setTheme: () => {},
  mode: 'dark',
  setMode: () => {},
  navPosition: 'top',
  setNavPosition: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('glass');
  const [mode, setModeState] = useState<Mode>('dark');
  const [navPosition, setNavState] = useState<NavPosition>('top');

  useEffect(() => {
    if (localStorage.getItem('ui-nav') === 'bottom') setNavState('bottom');

    const savedTheme = localStorage.getItem('ui-theme') as Theme;
    if (savedTheme) {
      setThemeState(savedTheme);
      document.body.className = `theme-${savedTheme} ` + document.body.className.replace(/theme-[a-z]+/, '');
    } else {
      document.body.classList.add('theme-glass');
    }

    const savedMode = localStorage.getItem('ui-mode') as Mode;
    if (savedMode === 'light') {
      setModeState('light');
      document.documentElement.classList.add('light');
      document.documentElement.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    }
  }, []);

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
    localStorage.setItem('ui-theme', newTheme);
    document.body.className = document.body.className.replace(/theme-[a-z]+/, '').trim();
    document.body.classList.add(`theme-${newTheme}`);
  };

  const setMode = (newMode: Mode) => {
    setModeState(newMode);
    localStorage.setItem('ui-mode', newMode);
    if (newMode === 'light') {
      document.documentElement.classList.add('light');
      document.documentElement.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    }
  };

  const setNavPosition = (position: NavPosition) => {
    setNavState(position);
    localStorage.setItem('ui-nav', position);
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, mode, setMode, navPosition, setNavPosition }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
