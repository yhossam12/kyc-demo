import { createContext, useContext, useState, useEffect } from "react";

// Utility function to convert hex to HSL
function hexToHsl(hex: string): string {
  // Remove the hash symbol
  const cleanHex = hex.replace('#', '');
  
  // Parse the hex values
  const r = parseInt(cleanHex.substr(0, 2), 16) / 255;
  const g = parseInt(cleanHex.substr(2, 2), 16) / 255;
  const b = parseInt(cleanHex.substr(4, 2), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }

  // Convert to degrees and percentages
  const hDeg = Math.round(h * 360);
  const sPercent = Math.round(s * 100);
  const lPercent = Math.round(l * 100);

  return `${hDeg} ${sPercent}% ${lPercent}%`;
}

interface ColorMode {
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  popover: string;
  popoverForeground: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  muted: string;
  mutedForeground: string;
  accent: string;
  accentForeground: string;
  destructive: string;
  destructiveForeground: string;
  border: string;
  input: string;
  ring: string;
}

interface ThemeSettings {
  lightMode: ColorMode;
  darkMode: ColorMode;
}

interface ThemeContextType {
  theme: "light" | "dark";
  toggleTheme: () => void;
  themeSettings: ThemeSettings | null;
  refreshTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: "light",
  toggleTheme: () => {},
  themeSettings: null,
  refreshTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const stored = localStorage.getItem("theme");
    return (stored as "light" | "dark") || "light";
  });

  const [themeSettings, setThemeSettings] = useState<ThemeSettings | null>(null);

  const fetchThemeSettings = async () => {
    try {
      const token = localStorage.getItem('authToken');
      if (!token) {
        console.log('No auth token found, skipping theme settings fetch');
        return;
      }

      // Check if user is admin first
      const userResponse = await fetch('/api/user/profile', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!userResponse.ok) {
        console.log('User not authenticated, skipping theme settings fetch');
        return;
      }

      const user = await userResponse.json();
      if (!user.isAdmin) {
        console.log('User is not admin, skipping theme settings fetch');
        return;
      }

      const response = await fetch("/api/admin/styles", {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.ok) {
        const data = await response.json();
        setThemeSettings(data);
        applyThemeColors(data, theme);
      }
    } catch (error) {
      console.error("Error fetching theme settings:", error);
    }
  };

  const applyThemeColors = (settings: ThemeSettings, currentTheme: "light" | "dark") => {
    if (!settings) return;

    const colors = currentTheme === "light" ? settings.lightMode : settings.darkMode;
    const root = document.documentElement;

    //console.log('Applying theme colors:', { currentTheme, colors });

    // Apply CSS custom properties with HSL conversion
    root.style.setProperty("--background", hexToHsl(colors.background));
    root.style.setProperty("--foreground", hexToHsl(colors.foreground));
    root.style.setProperty("--card", hexToHsl(colors.card));
    root.style.setProperty("--card-foreground", hexToHsl(colors.cardForeground));
    root.style.setProperty("--popover", hexToHsl(colors.popover));
    root.style.setProperty("--popover-foreground", hexToHsl(colors.popoverForeground));
    root.style.setProperty("--primary", hexToHsl(colors.primary));
    root.style.setProperty("--primary-foreground", hexToHsl(colors.primaryForeground));
    root.style.setProperty("--secondary", hexToHsl(colors.secondary));
    root.style.setProperty("--secondary-foreground", hexToHsl(colors.secondaryForeground));
    root.style.setProperty("--muted", hexToHsl(colors.muted));
    root.style.setProperty("--muted-foreground", hexToHsl(colors.mutedForeground));
    root.style.setProperty("--accent", hexToHsl(colors.accent));
    root.style.setProperty("--accent-foreground", hexToHsl(colors.accentForeground));
    root.style.setProperty("--destructive", hexToHsl(colors.destructive));
    root.style.setProperty("--destructive-foreground", hexToHsl(colors.destructiveForeground));
    root.style.setProperty("--border", hexToHsl(colors.border));
    root.style.setProperty("--input", hexToHsl(colors.input));
    root.style.setProperty("--ring", hexToHsl(colors.ring));

    //console.log('Theme colors applied successfully');
  };

  const toggleTheme = () => {
    const newTheme = theme === "light" ? "dark" : "light";
    setTheme(newTheme);
    localStorage.setItem("theme", newTheme);

    if (themeSettings) {
      applyThemeColors(themeSettings, newTheme);
    }
  };

  const refreshTheme = async () => {
    try {
      const token = localStorage.getItem('authToken');
      if (!token) {
        console.log('No auth token found, skipping theme refresh');
        return;
      }

      // Check if user is admin first
      const userResponse = await fetch('/api/user/profile', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!userResponse.ok) {
        console.log('User not authenticated, skipping theme refresh');
        return;
      }

      const user = await userResponse.json();
      if (!user.isAdmin) {
        console.log('User is not admin, skipping theme refresh');
        return;
      }

      const response = await fetch('/api/admin/styles', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        console.error('Failed to fetch theme settings');
        return;
      }

      const data = await response.json();
      setThemeSettings(data);
      applyThemeColors(data, theme);
    } catch (error) {
      console.error('Error refreshing theme:', error);
    }
  };

  useEffect(() => {
    fetchThemeSettings();
  }, []);

  useEffect(() => {
    if (themeSettings) {
      applyThemeColors(themeSettings, theme);
    }
  }, [theme, themeSettings]);

  useEffect(() => {
    // Apply theme class to document
    document.documentElement.classList.remove("light", "dark");
    document.documentElement.classList.add(theme);
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, themeSettings, refreshTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);