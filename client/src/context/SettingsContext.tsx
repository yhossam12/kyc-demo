import { createContext, useContext, useState, useEffect, useCallback } from "react";

interface Settings {
  siteName: string;
  siteDescription: string;
  contactEmail: string;
  supportPhone: string;
  logo: string;
  darkLogo: string;
  favicon: string;
  chatbotEnabled: boolean;
  codPaymentEnabled: boolean;
}

interface SettingsContextType {
  settings: Settings;
  refreshSettings: () => Promise<void>;
}

const SettingsContext = createContext<SettingsContextType>({
  settings: {
    siteName: "Revent Business",
    siteDescription: "",
    contactEmail: "",
    supportPhone: "",
    logo: "",
    darkLogo: "",
    favicon: "",
    chatbotEnabled: true,
    codPaymentEnabled: true,
  },
  refreshSettings: async () => {}
});

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>({
    siteName: "Revent Business",
    siteDescription: "",
    contactEmail: "",
    supportPhone: "",
    logo: "",
    darkLogo: "",
    favicon: "",
    chatbotEnabled: false,
    codPaymentEnabled: false,
  });

  const fetchSettings = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/settings", {
        credentials: "include",
      });
      const data = await response.json();
      if (data.settings) {
        setSettings({
          siteName: data.settings.siteName || "Revent Business",
          siteDescription: data.settings.siteDescription || "",
          contactEmail: data.settings.contactEmail || "",
          supportPhone: data.settings.supportPhone || "",
          logo: data.settings.logo || "",
          darkLogo: data.settings.darkLogo || "",
          favicon: data.settings.favicon || "",
          chatbotEnabled: data.settings.chatbotEnabled ?? false,
          codPaymentEnabled: data.settings.codPaymentEnabled ?? false,
        });
      }
    } catch (error) {
      console.error("Error fetching settings:", error);
    }
  }, []);

  // Update favicon when settings change
  useEffect(() => {
    if (settings.favicon) {
      // Update or create rel="icon" link
      let faviconLink = document.querySelector("link[rel='icon']") as HTMLLinkElement;
      if (!faviconLink) {
        faviconLink = document.createElement('link');
        faviconLink.rel = 'icon';
        document.head.appendChild(faviconLink);
      }
      faviconLink.href = settings.favicon;
      faviconLink.type = 'image/png';
      
      // Also update shortcut icon for broader browser support
      let shortcutLink = document.querySelector("link[rel='shortcut icon']") as HTMLLinkElement;
      if (!shortcutLink) {
        shortcutLink = document.createElement('link');
        shortcutLink.rel = 'shortcut icon';
        document.head.appendChild(shortcutLink);
      }
      shortcutLink.href = settings.favicon;
      shortcutLink.type = 'image/png';
    }
  }, [settings.favicon]);

  useEffect(() => {
    fetchSettings();

    // Listen for settings update events
    const handleSettingsUpdate = () => {
      fetchSettings();
    };

    window.addEventListener('settingsUpdated', handleSettingsUpdate);

    return () => {
      window.removeEventListener('settingsUpdated', handleSettingsUpdate);
    };
  }, [fetchSettings]);

  return (
    <SettingsContext.Provider value={{ settings, refreshSettings: fetchSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}

export const useSettings = () => {
  const context = useContext(SettingsContext);
  return context.settings;
};

export const useRefreshSettings = () => {
  const context = useContext(SettingsContext);
  return context.refreshSettings;
};
