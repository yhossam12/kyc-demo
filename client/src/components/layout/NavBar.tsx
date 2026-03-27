import { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useSettings } from "@/context/SettingsContext";
import { useCart } from "@/context/CartContext";
import { Input } from "@/components/ui/input";
import CurrencySelector from "@/components/CurrencySelector";
import LanguageSelector from "@/components/LanguageSelector";
import { useLanguage } from "@/hooks/useLanguage";
import { useTheme } from "@/context/ThemeContext";
import { useCurrency } from "@/hooks/useCurrency";
import { Settings, Loader2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Search, Menu, X, FileCheck, User, ShoppingCart, Rss } from "lucide-react";
import { ThemeToggle } from '@/components/ThemeToggle';
  const NavBar = () => {
  const [location, navigate] = useLocation();
  const { isAuthenticated, user, logout } = useAuth();
  const { t } = useLanguage();
  const { theme } = useTheme();
  const { state: cart } = useCart();
  const settings = useSettings();
  const { currency } = useCurrency();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
    const [searchSuggestions, setSearchSuggestions] = useState<any[]>([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [isSearchLoading, setIsSearchLoading] = useState(false); // Loading state for search
    const searchRef = useRef<HTMLDivElement>(null);
    const suggestionsRef = useRef<HTMLDivElement>(null);
    const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      // Navigate to products page with search query
      const searchUrl = `/products?search=${encodeURIComponent(searchQuery.trim())}`;
      navigate(searchUrl);
      setIsSearchOpen(false);
      setSearchQuery("");
      setShowSuggestions(false);
    }
  };

  const handleSearchInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const query = e.target.value;
    setSearchQuery(query);

    // Clear existing timeout
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    if (query.trim().length > 0) {
      // Debounce the search
      setIsSearchLoading(true); // Set loading state to true
      searchTimeoutRef.current = setTimeout(() => {
        fetchSearchSuggestions(query);
      }, 300);
    } else {
      setSearchSuggestions([]);
      setShowSuggestions(false);
      setIsSearchLoading(false); // Reset loading state if query is empty
    }
  };

  const fetchSearchSuggestions = async (query: string) => {
    try {
      setIsSearchLoading(true);
      //console.log('Fetching search suggestions for:', query);
      const apiUrl = `/api/products?search=${encodeURIComponent(query)}&limit=5`;
      const response = await fetch(apiUrl, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      //console.log('Search suggestions response:', data);
     // console.log('Response type:', typeof data);
      //console.log('Is array:', Array.isArray(data));

      // Handle both direct array response and products property
      const products = Array.isArray(data) ? data : (data.products || []);
      //console.log('Processed products:', products);
      //console.log('Products length:', products.length);

      // Filter products that match the search query and ensure they have required fields
      const filteredProducts = products
        .filter((product: any) => {
          if (!product || !product.name) return false;
          const nameMatch = product.name.toLowerCase().includes(query.toLowerCase());
          const descMatch = product.description?.toLowerCase().includes(query.toLowerCase()) || false;
          return nameMatch || descMatch;
        })
        .slice(0, 5); // Limit to 5 suggestions

     // console.log('Filtered products:', filteredProducts);

      setSearchSuggestions(filteredProducts);
      setShowSuggestions(true);
    } catch (error) {
      console.error('Error fetching search suggestions:', error);
      console.error('Error details:', {
        message: error instanceof Error ? error.message : 'Unknown error',
        query: query,
        apiUrl: `/api/products?search=${encodeURIComponent(query)}&limit=5`
      });
      setSearchSuggestions([]);
      setShowSuggestions(false);
    }
    finally {
      setIsSearchLoading(false); // Clear loading state regardless of success or failure
    }
  };

  const handleSuggestionClick = (product: any) => {
    if (product && product.id) {
      navigate(`/products/${product.slug}`);
    }
    setIsSearchOpen(false);
    setSearchQuery("");
    setShowSuggestions(false);
  };

  const toggleSearch = () => {
    setIsSearchOpen(!isSearchOpen);
    if (!isSearchOpen) {
      setShowSuggestions(false);
      setSearchQuery("");
      setIsSearchLoading(false); // Clear loading state when closing search
    }
  };

  // Close suggestions when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchRef.current && 
        !searchRef.current.contains(event.target as Node) &&
        suggestionsRef.current &&
        !suggestionsRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
        setIsSearchLoading(false); // Clear loading state when clicking outside
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      // Clean up timeout
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, []);

  const defaultLogo = "/uploads/logos/logo-1755069726118-980710386.png";
  const [logoSrc, setLogoSrc] = useState(defaultLogo);

  useEffect(() => {
    const newLogo = theme === "dark" ? settings.darkLogo : settings.logo;
    if (newLogo) {
      const img = new Image();
      img.src = newLogo;
      img.onload = () => setLogoSrc(newLogo); // swap only when loaded
    }
  }, [theme, settings]);
  return (
    <header className="bg-background/40 border-b border-border shadow-sm sticky backdrop-blur-xl top-0 z-50">
      <div className="container mx-auto">
        <div className="flex items-center justify-between py-4">
          {/* Logo */}
          <div className="flex items-center">
            <Link href="/" className="text-xl font-bold text-primary">
              <img
                src={logoSrc}
                alt={settings.siteName}
                className="h-10 object-contain pl-2"
              />
            </Link>
          </div>

          {/* Desktop Navigation */}
          <div className={`hidden md:flex items-center space-x-4`}>
            {/* Products Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger className={`text-muted-foreground hover:text-primary transition-colors flex items-center gap-1 ${location === "/products" ? "text-primary" : ""}`}>
                {t("nav.browse", "Products")}
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem asChild>
                  <Link href="/products">All Products</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/products?category=laptops">Laptops</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/products?category=smartphones">Smartphones</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/products?category=tablets">Tablets</Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Bundles Dropdown */}
            {/* <DropdownMenu>
              <DropdownMenuTrigger className={`text-muted-foreground hover:text-primary transition-colors flex items-center gap-1 ${location === "/bundles" ? "text-primary" : ""}`}>
                Bundles
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem asChild>
                  <Link href="/bundles">All Bundles</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/bundle-categories">Bundle Categories</Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu> */}

            <Link
              href="/blog"
              className={`text-muted-foreground hover:text-primary transition-colors ${location === "/blog" ? "text-primary" : ""}`}
            >
              {t("nav.blog", "Blog")}
            </Link>
            {isAuthenticated && (
              <>
                <Link
                  href="/my-account"
                  className={`flex text-muted-foreground hover:text-primary transition-colors ${location === "/my-account" ? "text-primary" : ""}`}
                >
                  <User className="h-4 w-4 mr-1" />
                  {t("nav.my_account", "My Account")}
                </Link>
              </>
            )}
            <Link
              href="/contact"
              className={`text-muted-foreground hover:text-primary transition-colors ${location === "/contact" ? "text-primary" : ""}`}
            >
              {t("nav.contact", "Contact")}
            </Link>
            {/* <Link
              href="/order-book"
              className={`text-muted-foreground hover:text-primary transition-colors ${location === "/order-book" ? "text-primary" : ""}`}
            >
              OrderBook
            </Link> */}
          </div>

          {/* Search, Cart, Currency and Auth buttons */}
          <div className="flex items-center space-x-2">
              <Link href="/cart" className="relative hidden md:block">
              <ShoppingCart className="h-5 w-5" />
              {cart.items.length > 0 && (
                <span className="absolute -top-2 -right-2 bg-primary text-white rounded-full w-5 h-5 flex items-center justify-center text-xs">
                  {cart.items.length}
                </span>
              )}
            </Link>
            {isSearchOpen ? (
              <div className="relative" ref={searchRef}>
                <form onSubmit={handleSearch}>
                  <Input
                    type="text"
                    placeholder="Search products..."
                    value={searchQuery}
                    onChange={handleSearchInputChange}
                    className="w-[250px] pr-8"
                    autoFocus
                  />
                  {isSearchLoading && (
                    <Loader2 className="absolute right-8 top-1/2 transform -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
                  )}
                  <button
                    type="button"
                    onClick={toggleSearch}
                    className="absolute right-2 top-1/2 transform -translate-y-1/2"
                  >
                    <X className="h-4 w-4 text-muted-foreground" />
                  </button>
                </form>

                {/* Search Suggestions Dropdown */}
                {showSuggestions && !isSearchLoading && (
                  <div 
                    ref={suggestionsRef}
                    className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md shadow-xl z-[60] max-h-60 overflow-y-auto"
                  >
                    {searchSuggestions.length > 0 ? (
                      searchSuggestions.map((product: any, index: number) => (
                        <div
                          key={product.id || index}
                          onClick={() => handleSuggestionClick(product)}
                          className="flex items-center p-3 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer border-b border-gray-100 dark:border-gray-600 last:border-b-0 transition-colors"
                        >
                          {(product.imageUrl || (product.images && product.images.length > 0)) && (
                            <img
                              src={product.imageUrl || product.images[0]}
                              alt={product.name || 'Product'}
                              className="w-10 h-10 object-cover rounded mr-3 flex-shrink-0"
                              onError={(e) => {
                                (e.target as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium text-foreground dark:text-muted-foreground truncate">
                              {product.name}
                            </div>
                            <div className="text-xs text-muted-foreground dark:text-muted-foreground">
                              {currency === 'AED' 
                                ? `${product.price3MonthsAED || product.price3Months || '0'} AED/month`
                                : currency === 'SAR'
                                ? `${product.price3MonthsSAR || product.price3Months || '0'} SAR/month`
                                : `$${product.price3Months || '0'}/month`
                              }
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="p-4 text-center text-sm text-muted-foreground">
                        No products found matching "{searchQuery}"
                      </div>
                    )}
                    </div>
                      )}
        {showSuggestions && isSearchLoading && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md shadow-xl z-[60] p-4 text-center text-sm text-muted-foreground">
            Loading search results...
          </div>
                      )}
                </div>
            ) : (
              <button
                onClick={toggleSearch}
                className="p-2 text-muted-foreground hover:text-primary transition-colors"
              >
                <Search className="h-5 w-5" />
              </button>
            )}

            {/* Currency Selector */}
            <div className="hidden md:block">
              <CurrencySelector />
            </div>

            {/* Language Selector */}
            <div className="hidden md:block">
              <LanguageSelector />
            </div>
            <ThemeToggle />

            {isAuthenticated ? (
              <div className="flex items-center space-x-4">
                {user?.isAdmin && (
                  <Link href="/admin/dashboard">
                    <Button variant="outline" size="sm"> <Settings className="h-3 w-3 mr-1" />
                      {t("nav.admin", "Admin")}
                    </Button>
                  </Link>
                )}
                <Button variant="destructive" size="sm" onClick={logout}>
                  {t("nav.signout", "Sign Out")}
                </Button>
              </div>
            ) : (
              <Link href="/login">
                <Button className="hidden md:block">
                  {t("nav.signin", "Sign In")}
                </Button>
              </Link>
            )}

            {/* Mobile menu button */}
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="md:hidden">
                  <Menu className="h-6 w-6" />
                </Button>
              </SheetTrigger>
                <SheetContent className="overflow-y-auto max-h-screen">
                <SheetHeader>
                  <SheetTitle>Menu</SheetTitle>
                  <SheetDescription>
                    Navigate to different sections of our website.
                  </SheetDescription>
                </SheetHeader>
                  <div className={`flex flex-col gap-3 mt-4 pb-6`}>
                  <Link href="/" className="text-lg font-medium py-2">
                    {t("nav.home", "Home")}
                  </Link>
                  <Link href="/products" className="text-lg font-medium py-2">
                    {t("nav.browse", "Browse")}
                  </Link>
                  {/* <Link href="/bundle-categories" className="text-lg font-medium py-2">
                    Categories
                  </Link> */}
                  {/* <Link href="/bundles" className="text-lg font-medium py-2">
                    Bundles
                  </Link> */}
                  <Link href="/blog" className="text-lg font-medium py-2 flex items-center">
                    <Rss className="h-4 w-4 mx-2" />
                    {t("nav.blog", "Blog")}
                  </Link>
                    <Link href="/cart" className="text-lg font-medium py-2 flex items-center">
                      <ShoppingCart className="h-4 w-4 mx-2" />
                      {t("nav.cart", "Cart")}
                      {cart.items.length > 0 && (
                        <span className="ml-2 bg-primary text-white rounded-full w-5 h-5 flex items-center justify-center text-xs">
                          {cart.items.length}
                        </span>
                      )}
                    </Link>
                  {isAuthenticated && (
                    <>
                      <Link
                        href="/my-account"
                        className="text-lg font-medium py-2 flex items-center"
                      >
                        <User className={`h-4 w-4 mx-2`} />
                        {t("nav.my_account", "My Account")}
                      </Link>
                    </>
                  )}
                  <Link href="/contact" className="text-lg font-medium py-2">
                    {t("nav.contact", "Contact")}
                  </Link>
                  <div className="py-2">
                    <p className="text-sm text-muted-foreground mb-2">
                      Currency
                    </p>
                    <CurrencySelector className="w-full" />
                  </div>
                  <div className="py-2">
                    <p className="text-sm text-muted-foreground mb-2">
                      Language
                    </p>
                    <LanguageSelector className="w-full" />
                  </div>
                  {isAuthenticated ? (
                    <>
                      {user?.isAdmin && (
                        <Link
                          href="/admin/dashboard"
                          className="text-lg font-medium py-2"
                        >
                          {t("nav.admin", "Admin")}
                        </Link>
                      )}
                      <Button onClick={logout}>
                        {t("nav.signout", "Sign Out")}
                      </Button>
                    </>
                  ) : (
                    <Link href="/login">
                      <Button className="w-full">
                        {t("nav.signin", "Sign In")}
                      </Button>
                    </Link>
                  )}
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>
    </header>
  );
};

export default NavBar;