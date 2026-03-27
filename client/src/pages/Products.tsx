import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'wouter';
import SEO from "@/components/SEO";
import MainLayout from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Checkbox } from '@/components/ui/checkbox';
import PriceDisplay from '@/components/PriceDisplay';
import { useCurrency } from '@/hooks/useCurrency';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Search, Filter, X, SlidersHorizontal, ChevronDown } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';

interface ProductVariant {
  id: number;
  storage: string;
  condition: string;
  color: string;
  price3Months: number;
  price6Months: number;
  price12Months: number;
  price3MonthsAED?: number;
  price6MonthsAED?: number;
  price12MonthsAED?: number;
  price3MonthsSAR?: number;
  price6MonthsSAR?: number;
  price12MonthsSAR?: number;
  stock: number;
}

interface Product {
  id: number;
  name: string;
  description: string;
  imageUrl: string;
  price3Months: number;
  price6Months: number;
  price12Months: number;
  status: string;
  stock: number;
  slug: string;
  isPopular: boolean;
  isNew: boolean;
  variants?: ProductVariant[];
  categoryId?: number;
}

// Mobile Filter Component
const MobileFilterContent = ({
  searchQuery, setSearchQuery, priceRange, setPriceRange, formatPrice, currency,
  showOnlyInStock, setShowOnlyInStock, showOnlyPopular, setShowOnlyPopular,
  showOnlyNew, setShowOnlyNew, availableConditions, selectedConditions, handleConditionChange,
  availableStorages, selectedStorages, handleStorageChange, availableColors, selectedColors, handleColorChange,
  categories, selectedCategories, setSelectedCategories, setCurrentPage,
    expandedSections, setExpandedSections
}: any) => {
  // const [expandedSections, setExpandedSections] = useState<string[]>(['search', 'price', 'quick']); // Moved state up

  const toggleSection = (section: string) => {
    setExpandedSections(prev =>
      prev.includes(section)
        ? prev.filter(s => s !== section)
        : [...prev, section]
    );
  };

  return (
    <>
      {/* Search */}
      <div className="space-y-3">
        <button
          onClick={() => toggleSection('search')}
          className="flex items-center justify-between w-full p-3 bg-gray-50 rounded-lg"
        >
          <span className="font-medium">Search</span>
          <ChevronDown className={`h-4 w-4 transition-transform ${expandedSections.includes('search') ? 'rotate-180' : ''}`} />
        </button>
        {expandedSections.includes('search') && (
          <div className="px-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
              <Input
                type="text"
                placeholder="Search phones..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 h-12 text-base"
              />
            </div>
          </div>
        )}
      </div>

      {/* Price Range */}
      <div className="space-y-3">
        <button
          onClick={() => toggleSection('price')}
          className="flex items-center justify-between w-full p-3 bg-gray-50 rounded-lg"
        >
          <span className="font-medium">
            Price Range ({currency === 'USD' ? '$' : currency === 'AED' ? 'AED' : 'SAR'} /month)
          </span>
          <ChevronDown className={`h-4 w-4 transition-transform ${expandedSections.includes('price') ? 'rotate-180' : ''}`} />
        </button>
        {expandedSections.includes('price') && (
          <div className="px-4 py-2">
            <Slider
              value={priceRange}
              onValueChange={setPriceRange}
              min={0}
              max={200}
              step={10}
              className="mb-4"
            />
            <div className="flex justify-between text-sm text-gray-600">
              <span className="font-medium">{formatPrice(priceRange[0])}</span>
              <span className="font-medium">{formatPrice(priceRange[1])}</span>
            </div>
          </div>
        )}
      </div>

      {/* Quick Filters */}
      <div className="space-y-3">
        <button
          onClick={() => toggleSection('quick')}
          className="flex items-center justify-between w-full p-3 bg-gray-50 rounded-lg"
        >
          <span className="font-medium">Quick Filters</span>
          <ChevronDown className={`h-4 w-4 transition-transform ${expandedSections.includes('quick') ? 'rotate-180' : ''}`} />
        </button>
        {expandedSections.includes('quick') && (
          <div className="space-y-4 px-1">
            <div className="flex items-center justify-between p-3 bg-white rounded-lg border">
              <label htmlFor="mobile-in-stock" className="text-sm font-medium">In Stock Only</label>
              <Checkbox
                id="mobile-in-stock"
                checked={showOnlyInStock}
                onCheckedChange={setShowOnlyInStock}
                className="h-5 w-5"
              />
            </div>
            <div className="flex items-center justify-between p-3 bg-white rounded-lg border">
              <label htmlFor="mobile-popular" className="text-sm font-medium">Popular Items</label>
              <Checkbox
                id="mobile-popular"
                checked={showOnlyPopular}
                onCheckedChange={setShowOnlyPopular}
                className="h-5 w-5"
              />
            </div>
            <div className="flex items-center justify-between p-3 bg-white rounded-lg border">
              <label htmlFor="mobile-new" className="text-sm font-medium">New Arrivals</label>
              <Checkbox
                id="mobile-new"
                checked={showOnlyNew}
                onCheckedChange={setShowOnlyNew}
                className="h-5 w-5"
              />
            </div>
          </div>
        )}
      </div>

      {/* Condition Filter */}
      {availableConditions.length > 0 && (
        <div className="space-y-3">
          <button
            onClick={() => toggleSection('condition')}
            className="flex items-center justify-between w-full p-3 bg-gray-50 rounded-lg"
          >
            <span className="font-medium">Condition</span>
            <ChevronDown className={`h-4 w-4 transition-transform ${expandedSections.includes('condition') ? 'rotate-180' : ''}`} />
          </button>
          {expandedSections.includes('condition') && (
            <div className="space-y-2 px-1">
              {availableConditions.map((condition) => (
                <div key={condition} className="flex items-center justify-between p-3 bg-white rounded-lg border">
                  <label htmlFor={`mobile-condition-${condition}`} className="text-sm font-medium capitalize">
                    {condition.replace('-', ' ')}
                  </label>
                  <Checkbox
                    id={`mobile-condition-${condition}`}
                    checked={selectedConditions.includes(condition)}
                    onCheckedChange={(checked) => handleConditionChange(condition, checked as boolean)}
                    className="h-5 w-5"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Storage Filter */}
      {availableStorages.length > 0 && (
        <div className="space-y-3">
          <button
            onClick={() => toggleSection('storage')}
            className="flex items-center justify-between w-full p-3 bg-gray-50 rounded-lg"
          >
            <span className="font-medium">Storage</span>
            <ChevronDown className={`h-4 w-4 transition-transform ${expandedSections.includes('storage') ? 'rotate-180' : ''}`} />
          </button>
          {expandedSections.includes('storage') && (
            <div className="space-y-2 px-1">
              {availableStorages.map((storage) => (
                <div key={storage} className="flex items-center justify-between p-3 bg-white rounded-lg border">
                  <label htmlFor={`mobile-storage-${storage}`} className="text-sm font-medium">
                    {storage}
                  </label>
                  <Checkbox
                    id={`mobile-storage-${storage}`}
                    checked={selectedStorages.includes(storage)}
                    onCheckedChange={(checked) => handleStorageChange(storage, checked as boolean)}
                    className="h-5 w-5"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {/* Category Filter */}
      {categories && Array.isArray(categories) && categories.length > 0 && (
        <div className="space-y-3">
          <button
            onClick={() => toggleSection('category')}
            className="flex items-center justify-between w-full p-3 bg-gray-50 rounded-lg"
          >
            <span className="font-medium">Category</span>
            <ChevronDown className={`h-4 w-4 transition-transform ${expandedSections.includes('category') ? 'rotate-180' : ''}`} />
          </button>
          {expandedSections.includes('category') && (
            <div className="space-y-2 px-1">
              {categories.map((category: any) => (
                <div key={category.id} className="flex items-center justify-between p-3 bg-white rounded-lg border">
                  <label htmlFor={`mobile-category-${category.id}`} className="text-sm font-medium">
                    {category.name}
                  </label>
                  <Checkbox
                    id={`mobile-category-${category.id}`}
                    checked={selectedCategories.includes(category.id)}
                    onCheckedChange={(checked) => {
                      if (checked) {
                        setSelectedCategories([...selectedCategories, category.id]);
                      } else {
                        setSelectedCategories(selectedCategories.filter(c => c !== category.id));
                      }
                      setCurrentPage(1);
                    }}
                    className="h-5 w-5"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {/* Color Filter */}
      {availableColors.length > 0 && (
        <div className="space-y-3">
          <button
            onClick={() => toggleSection('color')}
            className="flex items-center justify-between w-full p-3 bg-gray-50 rounded-lg"
          >
            <span className="font-medium">Color</span>
            <ChevronDown className={`h-4 w-4 transition-transform ${expandedSections.includes('color') ? 'rotate-180' : ''}`} />
          </button>
          {expandedSections.includes('color') && (
            <div className="space-y-2 px-1">
              {availableColors.map((color) => (
                <div key={color} className="flex items-center justify-between p-3 bg-white rounded-lg border">
                  <label htmlFor={`mobile-color-${color}`} className="text-sm font-medium capitalize">
                    {color}
                  </label>
                  <Checkbox
                    id={`mobile-color-${color}`}
                    checked={selectedColors.includes(color)}
                    onCheckedChange={(checked) => handleColorChange(color, checked as boolean)}
                    className="h-5 w-5"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
};

const Products = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [priceRange, setPriceRange] = useState([0, 200]);
  const [sortBy, setSortBy] = useState('name');
  const [selectedConditions, setSelectedConditions] = useState<string[]>([]);
  const [selectedStorages, setSelectedStorages] = useState<string[]>([]);
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [showOnlyInStock, setShowOnlyInStock] = useState(false);
  const [showOnlyPopular, setShowOnlyPopular] = useState(false);
  const [showOnlyNew, setShowOnlyNew] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<number[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1); // State for current page
  const [expandedSections, setExpandedSections] = useState<string[]>(['search', 'price', 'quick']); // State for collapsible sections
  const { currency, formatPrice } = useCurrency();

  // Fetch products data
  const { data: products, isLoading } = useQuery<Product[]>({
    queryKey: ['/api/products'],
    queryFn: async () => {
      const response = await fetch('/api/products');
      if (!response.ok) {
        throw new Error('Failed to fetch products');
      }
      return response.json();
    }
  });
  // Fetch categories
  const { data: allCategories } = useQuery({
    queryKey: ["/api/bundle-categories"],
    queryFn: async () => {
      const response = await fetch("/api/bundle-categories");
      if (!response.ok) throw new Error("Failed to fetch categories");
      return response.json();
    },
  });
  // Filter categories to only show those with products
  const categories = allCategories?.filter(category => 
    products?.some(product => product.categoryId === category.id)
  );
  // Handle URL search parameters
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const searchParam = urlParams.get('search');
    const categoryParam = urlParams.get('category');
    if (searchParam) {
      setSearchQuery(searchParam);
      // Auto-expand search section when there's a search query
    setExpandedSections(prev => prev.includes('search') ? prev : [...prev, 'search']);
    }

    if (categoryParam) {
      // Check if categoryParam is a number (ID) or string (name/slug)
      if (!isNaN(Number(categoryParam))) {
        // It's a category ID
        setSelectedCategories([parseInt(categoryParam)]);
      } else if (categories) {
        // It's a category name/slug - find matching category
        const matchingCategory = categories.find(
          cat => cat.name.toLowerCase() === categoryParam.toLowerCase() ||
                 cat.name.toLowerCase().replace(/\s+/g, '-') === categoryParam.toLowerCase()
        );
        if (matchingCategory) {
          setSelectedCategories([matchingCategory.id]);
        }
      }

      setExpandedSections(prev => prev.includes('category') ? prev : [...prev, 'category']);
    }
  }, [categories]);

  // Extract unique filter options from products
  const getUniqueValues = (key: keyof ProductVariant) => {
    if (!products) return [];
    const values = new Set<string>();
    products.forEach(product => {
      if (product.variants && product.variants.length > 0) {
        product.variants.forEach(variant => {
          const value = variant[key];
          if (value && value !== null && value !== undefined && value.toString().trim() !== '') {
            values.add(value.toString());
          }
        });
      }
    });
    return Array.from(values).sort();
  };

  // Get actual filter options from products
  const availableConditions = getUniqueValues('condition');
  const availableStorages = getUniqueValues('storage');
  const availableColors = getUniqueValues('color');

  // Get brands from product names (simplified extraction)
  const availableBrands = products ?
    Array.from(new Set(products.map(p => p.name.split(' ')[0]))).sort() : [];

  // Filter and sort products
  const filteredProducts = products?.filter(product => {
    // Filter by search query
    if (searchQuery && !product.name.toLowerCase().includes(searchQuery.toLowerCase())) {
      return false;
    }

    // Get the lowest price from all variants or use base product price
    let lowestPrice = product.price12Months;
    if (product.variants && product.variants.length > 0) {
      lowestPrice = Math.min(...product.variants.map(v => v.price12Months));
    }
    // Filter by price range - convert both values to same scale for comparison
    const monthlyPriceInDollars = lowestPrice / 100; // Convert cents to dollars
    const minPriceInDollars = priceRange[0]; // Already in dollars
    const maxPriceInDollars = priceRange[1]; // Already in dollars

    if (monthlyPriceInDollars < minPriceInDollars || monthlyPriceInDollars > maxPriceInDollars) {
      return false;
    }

    // Filter by stock status - check variants if they exist
    if (showOnlyInStock) {
      if (product.variants && product.variants.length > 0) {
        const hasStock = product.variants.some(variant => variant.stock > 0);
        if (!hasStock) return false;
      } else {
        if (product.stock <= 0) return false;
      }
    }

    // Filter by popular
    if (showOnlyPopular && !product.isPopular) {
      return false;
    }

    // Filter by new
    if (showOnlyNew && !product.isNew) {
      return false;
    }

    // Filter by conditions (only if variants exist and conditions are selected)
    if (selectedConditions.length > 0 && product.variants && product.variants.length > 0) {
      const hasMatchingCondition = product.variants.some(variant =>
        selectedConditions.includes(variant.condition)
      );
      if (!hasMatchingCondition) return false;
    }

    // Filter by storage (only if variants exist and storages are selected)
    if (selectedStorages.length > 0 && product.variants && product.variants.length > 0) {
      const hasMatchingStorage = product.variants.some(variant =>
        selectedStorages.includes(variant.storage)
      );
      if (!hasMatchingStorage) return false;
    }

    // Filter by colors (only if variants exist and colors are selected)
    if (selectedColors.length > 0 && product.variants && product.variants.length > 0) {
      const hasMatchingColor = product.variants.some(variant =>
        selectedColors.includes(variant.color)
      );
      if (!hasMatchingColor) return false;
    }
    // Filter by categories
    if (selectedCategories.length > 0) {
      if (!product.categoryId || !selectedCategories.includes(product.categoryId)) {
        return false;
      }
    }
    return true;
  }) || [];

  // Sort products
  const sortedProducts = [...filteredProducts].sort((a, b) => {
    switch (sortBy) {
      case 'price-low':
        return a.price12Months - b.price12Months;
      case 'price-high':
        return b.price12Months - a.price12Months;
      case 'popular':
        return (b.isPopular ? 1 : 0) - (a.isPopular ? 1 : 0);
      case 'newest':
        return (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0);
      case 'name':
      default:
        return a.name.localeCompare(b.name);
    }
  });

  // Pagination logic
  const productsPerPage = 9;
  const totalPages = Math.ceil(sortedProducts.length / productsPerPage);
  const startIndex = (currentPage - 1) * productsPerPage;
  const endIndex = startIndex + productsPerPage;
  const currentProducts = sortedProducts.slice(startIndex, endIndex);

  // Clear all filters
  const clearAllFilters = () => {
    setSearchQuery('');
    setPriceRange([0, 200]);
    setSortBy('name');
    setSelectedConditions([]);
    setSelectedStorages([]);
    setSelectedColors([]);
    setSelectedCategories([]);
    setShowOnlyInStock(false);
    setShowOnlyPopular(false);
    setShowOnlyNew(false);
    setCurrentPage(1); // Reset to first page on clear all
    // Also clear search param from URL if clearing all filters
    const url = new URL(window.location.href);
    url.searchParams.delete('search');
    url.searchParams.delete('category');
    window.history.pushState({}, '', url.toString());
  };

  // Handle checkbox changes
  const handleConditionChange = (condition: string, checked: boolean) => {
    if (checked) {
      setSelectedConditions([...selectedConditions, condition]);
    } else {
      setSelectedConditions(selectedConditions.filter(c => c !== condition));
    }
    setCurrentPage(1); // Reset to first page on filter change
  };

  const handleStorageChange = (storage: string, checked: boolean) => {
    if (checked) {
      setSelectedStorages([...selectedStorages, storage]);
    } else {
      setSelectedStorages(selectedStorages.filter(s => s !== storage));
    }
    setCurrentPage(1); // Reset to first page on filter change
  };

  const handleColorChange = (color: string, checked: boolean) => {
    if (checked) {
      setSelectedColors([...selectedColors, color]);
    } else {
      setSelectedColors(selectedColors.filter(c => c !== color));
    }
    setCurrentPage(1); // Reset to first page on filter change
  };

  const activeFiltersCount = selectedConditions.length + selectedStorages.length + selectedColors.length + selectedCategories.length +
    (showOnlyInStock ? 1 : 0) + (showOnlyPopular ? 1 : 0) + (showOnlyNew ? 1 : 0) +
    (searchQuery ? 1 : 0) + (priceRange[0] > 0 || priceRange[1] < 200 ? 1 : 0);
  // Schema.org markup for the product list
  const productsListSchema = products && products.length > 0 ? {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "name": "Available Rental Devices",
    "numberOfItems": products.length,
    "itemListElement": products.map((product: any, index: number) => ({
      "@type": "ListItem",
      "position": index + 1,
      "item": {
        "@type": "Product",
        "name": product.name,
        "description": product.description,
        "image": product.imageUrl,
        "offers": {
          "@type": "Offer",
          "priceCurrency": currency,
          "price": currency === "AED" ? product.price3MonthsAED : 
                  currency === "SAR" ? product.price3MonthsSAR : 
                  product.price3Months,
          "availability": "https://schema.org/InStock"
        }
      }
    }))
  } : null;
  return (
    <MainLayout>
      <SEO
        title="Rent Latest Tech Devices - Laptops, Phones, Tablets | Revent Business"
        description="Browse our wide selection of business devices for rent. From MacBooks to iPhones, get the latest technology with flexible rental plans in UAE."
        canonical="/products"
        keywords="device rental, laptop rental, phone rental, tablet rental, MacBook rental, iPhone rental"
        schema={productsListSchema || undefined}
      />
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-4">Browse Products</h1>
          <p className="text-gray-600">
            Discover our wide range of smartphones and Laptops are available for rent with flexible plans.
          </p>
        </div>

        <div className="flex flex-col lg:flex-row gap-6">
          {/* Mobile Filter Button */}
          <div className="lg:hidden">
            <div className="flex items-center justify-between mb-4">
              <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
                <SheetTrigger asChild>
                  <Button variant="outline" className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4" />
                    Filters
                    {activeFiltersCount > 0 && (
                      <Badge variant="secondary" className="ml-1">
                        {activeFiltersCount}
                      </Badge>
                    )}
                  </Button>
                </SheetTrigger>
                <SheetContent side="bottom" className="h-[85vh] overflow-y-auto">
                  <SheetHeader>
                    <SheetTitle className="flex items-center justify-between">
                      <span className="flex items-center gap-2">
                        <SlidersHorizontal className="h-5 w-5" />
                        Filters
                      </span>
                      {activeFiltersCount > 0 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={clearAllFilters}
                          className="text-red-600 hover:text-red-700"
                        >
                          <X className="h-4 w-4 mr-1" />
                          Clear All
                        </Button>
                      )}
                    </SheetTitle>
                  </SheetHeader>
                  <div className="space-y-6 mt-6 pb-6">
                    {/* Mobile Filter Content */}
                    <MobileFilterContent
                      searchQuery={searchQuery}
                      setSearchQuery={(query) => { setSearchQuery(query); setCurrentPage(1); }}
                      priceRange={priceRange}
                      setPriceRange={(range) => { setPriceRange(range); setCurrentPage(1); }}
                      formatPrice={formatPrice}
                      currency={currency}
                      showOnlyInStock={showOnlyInStock}
                      setShowOnlyInStock={(checked) => { setShowOnlyInStock(checked); setCurrentPage(1); }}
                      showOnlyPopular={showOnlyPopular}
                      setShowOnlyPopular={(checked) => { setShowOnlyPopular(checked); setCurrentPage(1); }}
                      showOnlyNew={showOnlyNew}
                      setShowOnlyNew={(checked) => { setShowOnlyNew(checked); setCurrentPage(1); }}
                      availableConditions={availableConditions}
                      selectedConditions={selectedConditions}
                      handleConditionChange={(condition, checked) => { handleConditionChange(condition, checked); }}
                      availableStorages={availableStorages}
                      selectedStorages={selectedStorages}
                      handleStorageChange={(storage, checked) => { handleStorageChange(storage, checked); }}
                      availableColors={availableColors}
                      selectedColors={selectedColors}
                      handleColorChange={(color, checked) => { handleColorChange(color, checked); }}
                      categories={categories}
                      selectedCategories={selectedCategories}
                      setSelectedCategories={setSelectedCategories}
                      setCurrentPage={setCurrentPage}
                      expandedSections={expandedSections}
                      setExpandedSections={setExpandedSections}
                    />
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>

          {/* Desktop Filters Sidebar */}
          <div className="hidden lg:block lg:w-1/4">
            <Card className="sticky top-4">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <SlidersHorizontal className="h-5 w-5" />
                    Filters
                    {activeFiltersCount > 0 && (
                      <Badge variant="secondary" className="ml-2">
                        {activeFiltersCount}
                      </Badge>
                    )}
                  </CardTitle>
                  {activeFiltersCount > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={clearAllFilters}
                      className="text-red-600 hover:text-red-700"
                    >
                      <X className="h-4 w-4 mr-1" />
                      Clear All
                    </Button>
                  )}
                </div>
              </CardHeader>

              <CardContent className="space-y-6">
                {/* Search */}
                <div>
                  <label className="text-sm font-medium mb-2 block">Search</label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                    <Input
                      type="text"
                      placeholder="Search phones..."
                      value={searchQuery}
                      onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                      className="pl-10"
                    />
                  </div>
                </div>

                {/* Price Range */}
                <div>
                  <label className="text-sm font-medium mb-3 block">
                    Price Range ({currency === 'USD' ? '$' : currency === 'AED' ? 'AED' : 'SAR'} /month)
                  </label>
                  <div className="px-2">
                    <Slider
                      value={priceRange}
                      onValueChange={(range) => { setPriceRange(range); setCurrentPage(1); }}
                      min={0}
                      max={200}
                      step={10}
                      className="mb-3"
                    />
                    <div className="flex justify-between text-sm text-gray-500">
                      <span>{formatPrice(priceRange[0])}</span>
                      <span>{formatPrice(priceRange[1])}</span>
                    </div>
                  </div>
                </div>

                {/* Quick Filters */}
                <div>
                  <label className="text-sm font-medium mb-3 block">Quick Filters</label>
                  <div className="space-y-3">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="in-stock"
                        checked={showOnlyInStock}
                        onCheckedChange={(checked) => { setShowOnlyInStock(checked as boolean); setCurrentPage(1); }}
                      />
                      <label htmlFor="in-stock" className="text-sm">In Stock Only</label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="popular"
                        checked={showOnlyPopular}
                        onCheckedChange={(checked) => { setShowOnlyPopular(checked as boolean); setCurrentPage(1); }}
                      />
                      <label htmlFor="popular" className="text-sm">Popular Items</label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="new"
                        checked={showOnlyNew}
                        onCheckedChange={(checked) => { setShowOnlyNew(checked as boolean); setCurrentPage(1); }}
                      />
                      <label htmlFor="new" className="text-sm">New Arrivals</label>
                    </div>
                  </div>
                </div>
                {/* Category Filter */}
                {categories && categories.length > 0 && (
                  <div>
                    <label className="text-sm font-medium mb-3 block">Category</label>
                    <div className="space-y-2">
                      {categories.map((category: any) => (
                        <div key={category.id} className="flex items-center space-x-2">
                          <Checkbox
                            id={`category-${category.id}`}
                            checked={selectedCategories.includes(category.id)}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedCategories([...selectedCategories, category.id]);
                              } else {
                                setSelectedCategories(selectedCategories.filter(c => c !== category.id));
                              }
                              setCurrentPage(1);
                            }}
                          />
                          <label htmlFor={`category-${category.id}`} className="text-sm">
                            {category.name}
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {/* Condition Filter */}
                {availableConditions.length > 0 && (
                  <div>
                    <label className="text-sm font-medium mb-3 block">Condition</label>
                    <div className="space-y-2">
                      {availableConditions.map((condition) => (
                        <div key={condition} className="flex items-center space-x-2">
                          <Checkbox
                            id={`condition-${condition}`}
                            checked={selectedConditions.includes(condition)}
                            onCheckedChange={(checked) => handleConditionChange(condition, checked as boolean)}
                          />
                          <label htmlFor={`condition-${condition}`} className="text-sm capitalize">
                            {condition.replace('-', ' ')}
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Storage Filter */}
                {availableStorages.length > 0 && (
                  <div>
                    <label className="text-sm font-medium mb-3 block">Storage</label>
                    <div className="space-y-2">
                      {availableStorages.map((storage) => (
                        <div key={storage} className="flex items-center space-x-2">
                          <Checkbox
                            id={`storage-${storage}`}
                            checked={selectedStorages.includes(storage)}
                            onCheckedChange={(checked) => handleStorageChange(storage, checked as boolean)}
                          />
                          <label htmlFor={`storage-${storage}`} className="text-sm">
                            {storage}
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Color Filter */}
                {availableColors.length > 0 && (
                  <div>
                    <label className="text-sm font-medium mb-3 block">Color</label>
                    <div className="space-y-2">
                      {availableColors.map((color) => (
                        <div key={color} className="flex items-center space-x-2">
                          <Checkbox
                            id={`color-${color}`}
                            checked={selectedColors.includes(color)}
                            onCheckedChange={(checked) => handleColorChange(color, checked as boolean)}
                          />
                          <label htmlFor={`color-${color}`} className="text-sm capitalize">
                            {color}
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Products Content */}
          <div className="w-full lg:w-3/4">
            {/* Sort and Results Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
              <div>
                <p className="text-gray-600">
                  Showing {currentProducts.length} of {sortedProducts.length} products
                </p>
                {activeFiltersCount > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {searchQuery && (
                      <Badge variant="outline" className="gap-1 text-xs">
                        Search: {searchQuery}
                        <X className="h-3 w-3 cursor-pointer" onClick={() => { setSearchQuery(''); setCurrentPage(1); }} />
                      </Badge>
                    )}
                    {selectedConditions.map(condition => (
                      <Badge key={condition} variant="outline" className="gap-1 text-xs">
                        {condition}
                        <X className="h-3 w-3 cursor-pointer" onClick={() => handleConditionChange(condition, false)} />
                      </Badge>
                    ))}
                    {selectedStorages.map(storage => (
                      <Badge key={storage} variant="outline" className="gap-1 text-xs">
                        {storage}
                        <X className="h-3 w-3 cursor-pointer" onClick={() => handleStorageChange(storage, false)} />
                      </Badge>
                    ))}
                    {selectedColors.map(color => (
                      <Badge key={color} variant="outline" className="gap-1 text-xs">
                        {color}
                        <X className="h-3 w-3 cursor-pointer" onClick={() => handleColorChange(color, false)} />
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-600 hidden sm:block">Sort by:</span>
                <Select value={sortBy} onValueChange={(value) => { setSortBy(value); setCurrentPage(1); }}>
                  <SelectTrigger className="w-full sm:w-48">
                    <SelectValue placeholder="Sort by" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="name">Name (A-Z)</SelectItem>
                      <SelectItem value="price-low">Price (Low to High)</SelectItem>
                      <SelectItem value="price-high">Price (High to Low)</SelectItem>
                      <SelectItem value="popular">Most Popular</SelectItem>
                      <SelectItem value="newest">Newest First</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Products Grid */}
            {isLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                {Array(9).fill(0).map((_, index) => ( // Changed to 9 for better visualization of a full page
                  <Card key={index} className="overflow-hidden">
                    <Skeleton className="h-56 w-full" />
                    <CardContent className="p-4">
                      <Skeleton className="h-6 w-3/4 mb-2" />
                      <div className="flex flex-wrap gap-2 mb-3">
                        <Skeleton className="h-5 w-16" />
                        <Skeleton className="h-5 w-16" />
                        <Skeleton className="h-5 w-16" />
                      </div>
                      <div className="flex justify-between items-center">
                        <Skeleton className="h-5 w-20" />
                        <Skeleton className="h-8 w-24" />
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <>
                {currentProducts.length === 0 ? (
                  <Card className="p-8 text-center">
                    <h3 className="text-xl font-semibold mb-2">No products found</h3>
                    <p className="text-gray-600 mb-4">
                      Try adjusting your filters to see more results.
                    </p>
                    <Button onClick={clearAllFilters}>
                      Clear All Filters
                    </Button>
                  </Card>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                      {currentProducts.map((product) => (
                        <Card key={product.id} className="bg-white rounded-lg overflow-hidden shadow-sm hover:shadow-md transition border border-gray-100">
                          <div className="relative h-56">
                            {product.isPopular && (
                              <Badge className="absolute top-2 right-2 bg-amber-500 hover:bg-amber-600">
                                Popular
                              </Badge>
                            )}
                            {product.isNew && (
                              <Badge className="absolute top-2 left-2 bg-green-500 hover:bg-green-600">
                                New
                              </Badge>
                            )}
                            {(product.variants && product.variants.length > 0
                              ? !product.variants.some(variant => variant.stock > 0)
                              : product.stock <= 0) && (
                              <div className="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center">
                                <Badge variant="destructive" className="text-lg">Out of Stock</Badge>
                              </div>
                            )}
                            <img
                              src={product.imageUrl}
                              alt={product.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <CardContent className="p-5">
                            <h3 className="text-lg font-semibold mb-2">{product.name}</h3>

                            {/* Show variant info if available */}
                            {product.variants && product.variants.length > 0 ? (
                              <div className="mb-3">
                                <div className="flex flex-wrap gap-1 mb-2">
                                  {Array.from(new Set(product.variants.map(v => v.storage))).slice(0, 3).map(storage => (
                                    <Badge key={storage} variant="outline" className="text-xs">{storage}</Badge>
                                  ))}
                                  {Array.from(new Set(product.variants.map(v => v.storage))).length > 3 && (
                                    <Badge variant="outline" className="text-xs">+{Array.from(new Set(product.variants.map(v => v.storage))).length - 3} more</Badge>
                                  )}
                                </div>
                                <div className="flex flex-wrap gap-1 mb-2">
                                  {Array.from(new Set(product.variants.map(v => v.color))).slice(0, 4).map(color => (
                                    <Badge key={color} variant="secondary" className="text-xs">{color}</Badge>
                                  ))}
                                  {Array.from(new Set(product.variants.map(v => v.color))).length > 4 && (
                                    <Badge variant="secondary" className="text-xs">+{Array.from(new Set(product.variants.map(v => v.color))).length - 4} more</Badge>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-wrap gap-2 mb-3">
                                <Badge className="bg-blue-100 text-primary hover:bg-blue-100 hover:text-primary">
                                  3M: <PriceDisplay
                                    priceInCents={product.price3Months}
                                    priceAED={product.price3MonthsAED}
                                    priceSAR={product.price3MonthsSAR}
                                    period="month"
                                    size="sm"
                                  />
                                </Badge>
                                <Badge className="bg-green-100 text-green-700 hover:bg-green-100 hover:text-green-700">
                                  6M: <PriceDisplay
                                    priceInCents={product.price6Months}
                                    priceAED={product.price6MonthsAED}
                                    priceSAR={product.price6MonthsSAR}
                                    period="month"
                                    size="sm"
                                  />
                                </Badge>
                                <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 hover:text-amber-700">
                                  12M: <PriceDisplay
                                    priceInCents={product.price12Months}
                                    priceAED={product.price12MonthsAED}
                                    priceSAR={product.price12MonthsSAR}
                                    period="month"
                                    size="sm"
                                  />
                                </Badge>
                              </div>
                            )}

                            <div className="flex justify-between items-center">
                              <span className="text-gray-800 font-bold">
                                From <PriceDisplay
                                  priceInCents={
                                    product.variants && product.variants.length > 0
                                      ? Math.min(...product.variants.map(v => v.price3Months))
                                      : product.price3Months
                                  }
                                  priceAED={
                                    product.variants && product.variants.length > 0
                                      ? Math.min(...product.variants.map(v => v.price3MonthsAED || 0))
                                      : product.price3MonthsAED
                                  }
                                  priceSAR={
                                    product.variants && product.variants.length > 0
                                      ? Math.min(...product.variants.map(v => v.price3MonthsSAR || 0))
                                      : product.price3MonthsSAR
                                  }
                                  period="month"
                                />
                              </span>
                              <Link href={`/products/${product.slug}`}>
                                <Button
                                  className="py-1.5 px-4 text-sm"
                                  disabled={
                                    product.variants && product.variants.length > 0
                                      ? !product.variants.some(variant => variant.stock > 0)
                                      : product.stock <= 0
                                  }
                                >
                                  {
                                    product.variants && product.variants.length > 0
                                      ? (!product.variants.some(variant => variant.stock > 0) ? 'Out of Stock' : 'Rent Now')
                                      : (product.stock <= 0 ? 'Out of Stock' : 'Rent Now')
                                  }
                                </Button>
                              </Link>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>

                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                      <div className="flex justify-center mt-8">
                        <Button
                          variant="outline"
                          onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                          disabled={currentPage === 1}
                        >
                          Previous
                        </Button>
                        <span className="mx-4 self-center">
                          Page {currentPage} of {totalPages}
                        </span>
                        <Button
                          variant="outline"
                          onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                          disabled={currentPage === totalPages}
                        >
                          Next
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </MainLayout>
  );
};

export default Products;