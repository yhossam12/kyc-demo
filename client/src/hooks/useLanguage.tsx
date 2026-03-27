import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";

// Define available languages
export type LanguageCode = "en" | "ar";

// Language context type
interface LanguageContextType {
  currentLanguage: LanguageCode;
  changeLanguage: (code: LanguageCode) => void;
  translations: Record<string, string>;
  translate: (key: string, fallback?: string) => string;
  t: (key: string, fallback?: string) => string; // Short alias
  isRTL: boolean;
  isLoading: boolean;
}

// Create context
const LanguageContext = createContext<LanguageContextType | undefined>(
  undefined,
);

// Provider props
interface LanguageProviderProps {
  children: ReactNode;
}

// Translation cache to avoid repeated API calls
const translationCache: Record<LanguageCode, Record<string, string>> = {};
const cacheTimestamps: Record<LanguageCode, number> = {};
const prefetchPromises: Record<
  LanguageCode,
  Promise<Record<string, string>> | null
> = {};
const CACHE_DURATION = 300000; // 5 minutes

// Track missing translations
const missingTranslations = new Set<string>();

// Default fallback translations
const fallbackTranslations = {
  "nav.home": "Home",
  "nav.browse": "Products",
  "nav.blog": "Blog",
  "nav.contact": "Contact",
  "nav.my_account": "My Account",
  "nav.admin": "Admin",
  "nav.signin": "Sign In",
  "nav.signout": "Sign Out",
  "nav.browse_phones": "Browse Phones",
  "nav.about_us": "About Us",
  "nav.contact_us": "Contact Us",
  "home.hero.title": "Rent the Latest Tech Devices",
  "home.hero.subtitle":
    "Get access to the latest technology without the commitment. Flexible rental plans for your business needs.",
  "home.hero.cta.browse": "Browse Products",
  "home.hero.cta.learn": "Learn More",
  "home.plans.title": "Choose Your Rental Plan",
  "home.plans.3month.title": "3 Month Plan",
  "home.plans.3month.desc":
    "Perfect for short-term projects and temporary needs",
  "home.plans.6month.title": "6 Month Plan",
  "home.plans.6month.desc":
    "Ideal for medium-term business requirements with better rates",
  "home.plans.12month.title": "12 Month Plan",
  "home.plans.12month.desc":
    "Best value for long-term business operations and growth",
  "plans.cta": "Get Started",
  "home.products.title": "Featured Products",
  "home.products.viewAll": "View All Products",
  "home.products.from": "From",
  "home.products.rentNow": "Rent Now",
  "home.products.badge.popular": "Popular",
  "home.products.badge.new": "New",
  "home.products.badge.3month": "3 Months",
  "home.products.badge.6month": "6 Months",
  "home.products.badge.12month": "12 Months",
  "home.blog.title": "Latest News & Updates",
  "home.blog.viewAll": "View All Articles",
  "btn.readMore": "Read more →",
  "button.learn_more": "Learn More",
  "button.get_started": "Get Started",
  "footer.quick_links": "Quick Links",
  "footer.support": "Support",
  "footer.newsletter": "Newsletter",
  "footer.newsletter_description": "Subscribe to get updates and offers",
  "footer.your_email": "Your email",
  "footer.subscribe": "Subscribe",
  "footer.all_rights_reserved": "All rights reserved",
  "footer.rental_plans": "Rental Plans",
  "footer.faqs": "FAQs",
  "footer.shipping_policy": "Shipping Policy",
  "footer.return_policy": "Return Policy",
  "footer.privacy_policy": "Privacy Policy",
  "footer.copyright": "All rights reserved",
};

// Function to auto-register missing translations
const autoRegisterTranslation = async (key: string, fallback: string) => {
  if (missingTranslations.has(key)) return;

  missingTranslations.add(key);

  try {
    const token = localStorage.getItem("authToken");
    if (!token || token === "null" || token === "undefined") {
      // Skip auto-registration if no valid admin token
      return;
    }

    // First check if the translation already exists on the server
    const checkResponse = await fetch(`/api/languages/en`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
    });

    if (checkResponse.ok) {
      const existingTranslations = await checkResponse.json();
      if (existingTranslations[key] && existingTranslations[key] !== key) {
        // Translation already exists with proper value, don't override it
        console.log(
          `Translation for ${key} already exists, skipping auto-registration`,
        );
        return;
      }
    }

    // Only register if fallback is not the same as the key (avoid registering placeholder values)
    if (fallback === key) {
      console.log(
        `Skipping auto-registration for ${key} - fallback is same as key`,
      );
      return;
    }

    // Auto-register this missing translation for both languages
    const response1 = await fetch("/api/admin/languages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        languageCode: "en",
        stringKey: key,
        stringValue: fallback,
      }),
    });

    if (response1.ok) {
      // Also create empty entry for Arabic (admin can translate later)
      await fetch("/api/admin/languages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          languageCode: "ar",
          stringKey: key,
          stringValue: "", // Empty for admin to fill
        }),
      });

      console.log(`Auto-registered translation key: ${key}`);

      // Immediately update the local translations cache
      if (translationCache["en"]) {
        translationCache["en"][key] = fallback;
      }

      // Clear cache to force reload on next request
      delete cacheTimestamps["en"];
      if (prefetchPromises["en"]) {
        prefetchPromises["en"] = null;
      }
    }
  } catch (error) {
    // Silently fail if not admin or other error
    console.warn(
      "Could not auto-register translation (not admin or error):",
      key,
    );
  }
};

export const LanguageProvider = ({ children }: LanguageProviderProps) => {
  // Get initial language from localStorage or default to English
  const getInitialLanguage = (): LanguageCode => {
    const stored = localStorage.getItem("preferredLanguage") as LanguageCode;
    return stored && (stored === "en" || stored === "ar") ? stored : "en";
  };

  const [currentLanguage, setCurrentLanguage] =
    useState<LanguageCode>(getInitialLanguage);
  const [translations, setTranslations] =
    useState<Record<string, string>>(fallbackTranslations);
  const [isLoading, setIsLoading] = useState(false);

  const isRTL = currentLanguage === "ar";

  const loadTranslations = async (
    languageCode: LanguageCode,
    forceReload: boolean = false,
  ) => {
    try {
      const now = Date.now();

      // Check cache first with timestamp validation
      if (
        !forceReload &&
        translationCache[languageCode] &&
        cacheTimestamps[languageCode]
      ) {
        const cacheAge = now - cacheTimestamps[languageCode];
        if (cacheAge < CACHE_DURATION) {
          console.log(
            `Using fresh cached translations for ${languageCode} (${Math.round(cacheAge / 1000)}s old)`,
          );
          return translationCache[languageCode];
        }
      }

      // Check if request is already in progress
      if (!forceReload && prefetchPromises[languageCode]) {
        console.log(`Using in-progress request for ${languageCode}`);
        return await prefetchPromises[languageCode]!;
      }

      setIsLoading(true);

      // Load directly from server API for security and fresh data
      //console.log(`Loading translations for ${languageCode} from server API...`);

      const requestPromise = fetch(`/api/languages/${languageCode}`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": forceReload ? "no-cache" : "public, max-age=300",
        },
      }).then(async (response) => {
        if (response.ok) {
          const serverTranslations = await response.json();
          //console.log(`Loaded ${Object.keys(serverTranslations).length} translations for ${languageCode}`);

          // Merge with fallback translations to ensure all keys are available
          const mergedTranslations = {
            ...fallbackTranslations,
            ...serverTranslations,
          };

          // Cache the translations with timestamp
          translationCache[languageCode] = mergedTranslations;
          cacheTimestamps[languageCode] = Date.now();

          return mergedTranslations;
        } else {
          console.log(
            `Failed to load translations for ${languageCode}, using fallback`,
          );
          return fallbackTranslations;
        }
      });

      // Store the promise to avoid duplicate requests
      prefetchPromises[languageCode] = requestPromise;

      const result = await requestPromise;

      // Clear the promise when done
      prefetchPromises[languageCode] = null;

      return result;
    } catch (error) {
      console.log(`Error loading translations for ${languageCode}:`, error);
      prefetchPromises[languageCode] = null;
      return fallbackTranslations;
    } finally {
      setIsLoading(false);
    }
  };

  // Initialize translations on mount
  useEffect(() => {
    const initializeTranslations = async () => {
      const initialLanguage = getInitialLanguage();
      console.log(`Initializing translations for ${initialLanguage}`);

      const loadedTranslations = await loadTranslations(initialLanguage, true); // Force reload on init
      setTranslations(loadedTranslations);
      setCurrentLanguage(initialLanguage);

      // Update document direction
      if (initialLanguage === "ar") {
        document.documentElement.dir = "rtl";
        document.documentElement.lang = "ar";
      } else {
        document.documentElement.dir = "ltr";
        document.documentElement.lang = "en";
      }
    };

    initializeTranslations();
  }, []);

  // Function to change the language
  const changeLanguage = async (code: LanguageCode) => {
    if (code === currentLanguage) {
      return; // No change needed
    }

    console.log(`Changing language from ${currentLanguage} to ${code}`);
    setCurrentLanguage(code);

    // Store the user's preference
    localStorage.setItem("preferredLanguage", code);

    // Load fresh translations for the new language
    const loadedTranslations = await loadTranslations(code, true); // Force reload on language change
    setTranslations(loadedTranslations);

    // Update the document's direction based on language
    if (code === "ar") {
      document.documentElement.dir = "rtl";
      document.documentElement.lang = "ar";
    } else {
      document.documentElement.dir = "ltr";
      document.documentElement.lang = "en";
    }
  };

  // Function to get a translation by key with auto-registration
  const translate = (key: string, fallback?: string): string => {
    const translation = translations[key];
    if (translation && translation !== key) {
      return translation;
    }

    // Use provided fallback or check global fallbacks first
    const globalFallback =
      fallbackTranslations[key as keyof typeof fallbackTranslations];
    const fallbackText = fallback || globalFallback || key;

    // Only auto-register if translation is truly missing (not just equal to key) and we have a proper fallback
    const shouldAutoRegister =
      (!translation || translation === key) &&
      (fallback || globalFallback) &&
      fallback !== key &&
      globalFallback !== key;

    // Auto-register missing translation in development
    if (
      shouldAutoRegister &&
      (process.env.NODE_ENV === "development" ||
        window.location.hostname === "localhost")
    ) {
      // Use the proper fallback for registration
      const registrationFallback = fallback || globalFallback;
      if (registrationFallback && registrationFallback !== key) {
        autoRegisterTranslation(key, registrationFallback);
      }

      // Immediately return the proper fallback for this session
      if (fallback || globalFallback) {
        return fallback || globalFallback;
      }
    }

    // If translation exists but equals key, still show the fallback
    if (translation === key && (fallback || globalFallback)) {
      return fallback || globalFallback;
    }

    if (!translation || translation === key) {
      console.warn(`Missing translation for key: ${key}`);
    }
    return fallbackText;
  };

  // Short alias for translate
  const t = translate;

  const value = {
    currentLanguage,
    changeLanguage,
    translations,
    translate,
    t,
    isRTL,
    isLoading,
  };

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
};

// Custom hook to use the language context
export const useLanguage = (): LanguageContextType => {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
};
