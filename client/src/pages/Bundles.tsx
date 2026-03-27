import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { useCart } from "@/context/CartContext";
import { useToast } from "@/hooks/use-toast";
import { useGlobalLoading } from "@/hooks/useGlobalLoading";
import MainLayout from "@/components/layout/MainLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import PriceDisplay from "@/components/PriceDisplay";
import { Package, ChevronRight, Plus, Minus, Check } from "lucide-react";

interface BundleItem {
  id: number;
  bundleId: number;
  productId: number;
  variantId?: number;
  quantity: number;
  originalQuantity?: number;
  product: {
    id: number;
    name: string;
    description: string;
    imageUrl: string;
    sku: string;
  };
}

interface Bundle {
  id: number;
  name: string;
  description: string;
  imageUrl: string;
  status: string;
  discountType: string;
  discountValue: number;
  price3Months: number;
  price6Months: number;
  price12Months: number;
  price3MonthsAED: number;
  price6MonthsAED: number;
  price12MonthsAED: number;
  price3MonthsSAR: number;
  price6MonthsSAR: number;
  price12MonthsSAR: number;
  isFeatured: boolean;
  items: BundleItem[];
}

interface Product {
  id: number;
  name: string;
  description: string;
  imageUrl: string;
  sku: string;
  variants: Array<{
    id: number;
    storage: string;
    condition: string;
    color: string;
    price3Months: number;
    price6Months: number;
    price12Months: number;
  }>;
}

const Bundles = () => {
  const [selectedBundle, setSelectedBundle] = useState<Bundle | null>(null);
  const [selectedDuration, setSelectedDuration] = useState("12");
  const [bundleItems, setBundleItems] = useState<BundleItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const { isAuthenticated } = useAuth();
  const { dispatch } = useCart();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const { showLoader, hideLoader } = useGlobalLoading();

  // Get category from URL params
  const urlParams = new URLSearchParams(window.location.search);
  const categoryParam = urlParams.get('category');

  const {
    data: bundles,
    isLoading: bundlesLoading,
    error: bundlesError,
  } = useQuery<Bundle[]>({
    queryKey: ["bundles", categoryParam],
    queryFn: async () => {
      showLoader("Loading bundles...");
      try {
        const response = await fetch("/api/bundles");
        if (!response.ok) {
          throw new Error("Failed to fetch bundles");
        }
        let data = await response.json();
        
        // Filter by category if specified
        if (categoryParam) {
          data = data.filter((bundle: Bundle) => 
            bundle.categoryId === parseInt(categoryParam) || 
            bundle.category?.id === parseInt(categoryParam)
          );
        }
        
        hideLoader();
        return data;
      } catch (error) {
        hideLoader();
        throw error;
      }
    },
  });

  // Get category name for display
  const getCategoryName = () => {
    if (!categoryParam || !bundles || bundles.length === 0) return null;
    
    // Find a bundle with the matching category and return the category name
    const bundleWithCategory = bundles.find(bundle => 
      bundle.category && bundle.category.id === parseInt(categoryParam)
    );
    
    return bundleWithCategory?.category?.name || null;
  };

  const categoryName = getCategoryName();

  const { data: products, isLoading: productsLoading } = useQuery<Product[]>({
    queryKey: ["products"],
    queryFn: async () => {
      showLoader("Loading products...");
      try {
        const response = await fetch("/api/products");
        if (!response.ok) {
          throw new Error("Failed to fetch products");
        }
        const data = await response.json();
        hideLoader();
        return data;
      } catch (error) {
        hideLoader();
        throw error;
      }
    },
  });

  const getBundlePrice = (bundle: Bundle) => {
    const duration = parseInt(selectedDuration);

    switch (duration) {
      case 3:
        return {
          priceInCents: bundle.price3Months,
          priceAED: bundle.price3MonthsAED,
          priceSAR: bundle.price3MonthsSAR,
        };
      case 6:
        return {
          priceInCents: bundle.price6Months,
          priceAED: bundle.price6MonthsAED,
          priceSAR: bundle.price6MonthsSAR,
        };
      default:
        return {
          priceInCents: bundle.price12Months,
          priceAED: bundle.price12MonthsAED,
          priceSAR: bundle.price12MonthsSAR,
        };
    }
  };

  const getTotalBundlePriceWithQuantity = (bundle: Bundle) => {
    const basePrice = getBundlePrice(bundle);
    // Only count items with quantity > 0
    const totalQuantity = bundleItems.reduce(
      (sum, item) => (item.quantity > 0 ? sum + item.quantity : sum),
      0,
    );

    return {
      priceInCents: basePrice.priceInCents * totalQuantity,
      priceAED: basePrice.priceAED * totalQuantity,
      priceSAR: basePrice.priceSAR * totalQuantity,
    };
  };

  // Initialize bundle items when bundle is selected
  const handleBundleSelection = (bundle: Bundle) => {
    setSelectedBundle(bundle);
    // Initialize with default quantity of 1, but keep original quantity as max limit
    const initializedItems = bundle.items.map((item) => ({
      ...item,
      originalQuantity: item.quantity, // Store original quantity as max limit
      quantity: 1, // Always start with 1
    }));
    setBundleItems(initializedItems);
  };

  const updateItemQuantity = (itemId: number, newQuantity: number) => {
    // Allow 0 quantity but filter out when calculating totals
    if (newQuantity < 0) {
      return;
    }

    const updatedItems = bundleItems.map((item) => {
      if (item.id === itemId) {
        const maxQuantity = item.originalQuantity || item.quantity;
        return {
          ...item,
          quantity: Math.max(0, Math.min(newQuantity, maxQuantity)),
        };
      }
      return item;
    });

    setBundleItems(updatedItems);

    // Update the selected bundle's items as well
    if (selectedBundle) {
      setSelectedBundle({
        ...selectedBundle,
        items: updatedItems,
      });
    }
  };

  const handleAddToOrderBook = () => {
    if (!isAuthenticated) {
      toast({
        title: "Authentication Required",
        description: "Please login to add items to order book",
        variant: "destructive",
      });
      setLocation("/login?redirect=/bundles");
      return;
    }

    const activeItems = bundleItems.filter((item) => item.quantity > 0);
    if (!selectedBundle || activeItems.length === 0) {
      toast({
        title: "No Bundle Selected",
        description: "Please select a bundle with at least one item",
        variant: "destructive",
      });
      return;
    }

    showLoader("Adding to order book...");

    // Get existing order book from localStorage
    const existingOrderBook = JSON.parse(
      localStorage.getItem("orderBook") || "[]",
    );

    // Calculate bundle pricing
    const bundlePrice = getTotalBundlePriceWithQuantity(selectedBundle);

    // Create order book entry
    const orderBookEntry = {
      id: Date.now(),
      type: "bundle",
      bundleId: selectedBundle.id,
      bundleName: selectedBundle.name,
      bundleDescription: selectedBundle.description,
      bundleImage: selectedBundle.imageUrl,
      items: activeItems.map((item) => ({
        productId: item.productId,
        productName: item.product.name,
        quantity: item.quantity,
        originalQuantity: item.originalQuantity,
      })),
      selectedDuration: parseInt(selectedDuration),
      pricing: bundlePrice,
      addedAt: new Date().toISOString(),
    };

    // Add to order book
    const updatedOrderBook = [...existingOrderBook, orderBookEntry];
    localStorage.setItem("orderBook", JSON.stringify(updatedOrderBook));

    hideLoader();
    toast({
      title: "Added to Order Book",
      description: `${selectedBundle.name} has been added to your order book`,
    });
  };

  const handleRentBundle = () => {
    if (!isAuthenticated) {

      toast({
        title: "Authentication Required",
        description: "Please login to rent this bundle",
        variant: "destructive",
      });
      setLocation("/login?redirect=/bundles");
      return;
    }

    const activeItems = bundleItems.filter((item) => item.quantity > 0);
    if (!selectedBundle || activeItems.length === 0) {
      toast({
        title: "No Bundle Selected",
        description: "Please select a bundle with at least one item",
        variant: "destructive",
      });
      return;
    }

    showLoader("Adding bundle to cart...");

    // Calculate bundle pricing
    const bundlePrice = getTotalBundlePriceWithQuantity(selectedBundle);
    const today = new Date();
    const daysInMonth = new Date(
      today.getFullYear(),
      today.getMonth() + 1,
      0,
    ).getDate();
    const remainingDays = daysInMonth - today.getDate();

    const proratedPrice = {
      priceInCents: Math.round(
        (bundlePrice.priceInCents * remainingDays) / daysInMonth,
      ),
      priceAED: Math.round(
        (bundlePrice.priceAED * remainingDays) / daysInMonth,
      ),
      priceSAR: Math.round(
        (bundlePrice.priceSAR * remainingDays) / daysInMonth,
      ),
    };

    // Create detailed bundle name with products and quantities
    const productDetails = activeItems
      .map((item) => `${item.product.name} x${item.quantity}`)
      .join(" - ");
    const bundleName = `Bundle: ${selectedBundle.name} - ${productDetails}`;

    // Calculate total device quantity in bundle
    const bundleItemQTY = activeItems.reduce(
      (sum, item) => sum + (item.quantity || 1),
      0,
    );

    // Create cart item
    const cartItem = {
      productId: selectedBundle.id,
      variantId: 0, // Special ID for bundles
      name: bundleName,
      price: {
        monthlyPrice: bundlePrice,
        proratedPrice: proratedPrice,
      },
      duration: parseInt(selectedDuration),
      quantity: 1,
      bundleItemQTY: bundleItemQTY, // Total devices in bundle
      variant: {
        storage: "Bundle",
        color: "Bundle",
        condition: "new",
      },
      isBundle: true,
      bundleId: selectedBundle.id,
      bundleItems: activeItems,
    };

    // Add bundle to cart
    dispatch({
      type: "ADD_ITEM",
      payload: cartItem,
    });

    hideLoader();
    toast({
      title: "Bundle Added to Cart",
      description: `${selectedBundle.name} has been added to your cart`,
    });

    setLocation("/cart");
  };

  if (bundlesError) {
    return (
      <MainLayout>
        <div className="container mx-auto px-4 py-8">
          <div className="text-center">
            <h2 className="text-2xl font-bold mb-4">Error Loading Bundles</h2>
            <p className="text-gray-600">Please try again later</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="text-center mb-8">
          {categoryParam && (
            <div className="mb-4">
              <Link href="/bundle-categories" className="text-purple-600 hover:underline">
                ← Back to Categories
              </Link>
            </div>
          )}
          <h1 className="text-4xl font-bold mb-4">
            {categoryParam ? (categoryName ? `${categoryName} Bundles` : "Category Bundles") : "Choose Your Bundle"}
          </h1>
          <p className="text-xl text-gray-600">
            {categoryParam 
              ? (categoryName ? `Bundles in ${categoryName} category` : "Bundles in the selected category")
              : "Select the perfect bundle for your business needs"
            }
          </p>
        </div>

        {/* Bundle Carousel */}
        <div className="mb-12">
          {bundlesLoading ? (
            <div className="flex gap-4 justify-center">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="w-80 h-96" />
              ))}
            </div>
          ) : bundles && bundles.length > 0 ? (
            <Carousel className="w-full max-w-6xl mx-auto">
              <CarouselContent className="-ml-2 md:-ml-4">
                {bundles.map((bundle, index) => {
                  const isSelected = selectedBundle?.id === bundle.id;
                  const bundlePrice = getBundlePrice(bundle);

                  return (
                    <CarouselItem
                      key={`${bundle.id}-${selectedDuration}`}
                      className="pl-2 md:pl-4 md:basis-1/2 lg:basis-1/3"
                    >
                      <Card
                        className={`relative cursor-pointer transition-all duration-200 ${
                          isSelected
                            ? "ring-2 ring-purple-500 border-purple-500 shadow-lg"
                            : "hover:shadow-md border-gray-200"
                        }`}
                        onClick={() => handleBundleSelection(bundle)}
                      >
                        <CardContent className="p-6">
                          {/* Tier Header */}
                          <div className="flex items-center justify-between mb-4">
                            <h3 className="text-lg font-semibold">
                              Tier {index + 1}
                            </h3>
                            {bundle.isFeatured && (
                              <Badge className="bg-gray-800 text-white text-xs">
                                Most popular
                              </Badge>
                            )}
                          </div>

                          {/* Bundle Image */}
                          <div className="mb-4 bg-gray-50 rounded-lg p-4 h-32 flex items-center justify-center">
                            {bundle.imageUrl ? (
                              <img
                                src={bundle.imageUrl}
                                alt={bundle.name}
                                className="max-h-full max-w-full object-contain"
                              />
                            ) : (
                              <Package className="h-16 w-16 text-gray-400" />
                            )}
                          </div>

                          {/* Selection Button */}
                          <Button
                            className={`w-full mb-4 ${
                              isSelected
                                ? "bg-purple-600 hover:bg-purple-700"
                                : "bg-purple-100 text-purple-600 hover:bg-purple-200"
                            }`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleBundleSelection(bundle);
                            }}
                          >
                            {isSelected ? "Selected at " : "Select plan at "}
                            <PriceDisplay
                              priceInCents={bundlePrice.priceInCents}
                              priceAED={bundlePrice.priceAED}
                              priceSAR={bundlePrice.priceSAR}
                              period="month"
                              size="sm"
                            />
                          </Button>

                          {/* Duration Selector */}
                          <div className="mb-3">
                            <label className="text-sm font-medium text-gray-700 mb-1 block">
                              Rental duration:
                            </label>
                            <Select
                              value={selectedDuration}
                              onValueChange={(value) => {
                                setSelectedDuration(value);
                                // Force component re-render
                                setBundleItems([...bundleItems]);
                              }}
                            >
                              <SelectTrigger className="w-full">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="3">3 month</SelectItem>
                                <SelectItem value="6">6 month</SelectItem>
                                <SelectItem value="12">12 month</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Bundle Details */}
                          <div className="space-y-2 text-sm text-gray-600">
                            <div className="flex justify-between">
                              <span className="font-medium">Items:</span>
                              <span>{bundle.items.length} products</span>
                            </div>

                            <div
 className="space-y-2 text-sm text-gray-600 bundlep"
                              dangerouslySetInnerHTML={{
                                __html: bundle.description,
                              }}
                            />

                            {bundle.items.slice(0, 2).map((item) => (
                              <div
                                className="border-t border-gray-300 text-xs"
                                key={item.id}
                              >
                                • {item.quantity}x {item.product.name}
                              </div>
                            ))}
                            {bundle.items.length > 2 && (
                              <div className="text-xs text-gray-500">
                                +{bundle.items.length - 2} more items
                              </div>
                            )}
                          </div>

                          {/* Discount Badge */}
                          {bundle.discountValue > 0 && (
                            <div className="mt-3">
                              <Badge variant="secondary" className="text-xs">
                                Save {bundle.discountValue}
                                {bundle.discountType === "percentage"
                                  ? "%"
                                  : " AED"}
                              </Badge>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    </CarouselItem>
                  );
                })}
              </CarouselContent>
              <CarouselPrevious />
              <CarouselNext />
            </Carousel>
          ) : (
            <div className="text-center py-12">
              <Package className="h-16 w-16 text-gray-400 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-gray-600 mb-2">
                No bundles available
              </h3>
              <p className="text-gray-500">
                Check back later for new bundle offers
              </p>
            </div>
          )}
        </div>

        {/* Device Selection Section */}
        {selectedBundle && (
          <div className="mb-12">
            <h2 className="text-2xl font-bold mb-6">Select a device</h2>

            {bundleItems.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {bundleItems.map((item, index) => (
                  <Card
                    key={item.id}
                    className="border border-gray-200 rounded-lg bg-white overflow-hidden"
                  >
                    <CardContent className="p-6">
                      {/* Product Image */}
                      <div className="mb-4 bg-gray-50 rounded-lg p-4 h-40 flex items-center justify-center">
                        <img
                          src={
                            item.product?.imageUrl ||
                            item.product?.imagePath ||
                            "/api/placeholder/160/120"
                          }
                          alt={item.product?.name || "Product"}
                          className="max-h-full max-w-full object-contain"
                          onError={(e) => {
                            e.currentTarget.src = "/api/placeholder/160/120";
                          }}
                        />
                      </div>

                      {/* Product Name */}
                      <h3 className="text-lg font-semibold mb-4 text-center">
                        {item.product.name || `Device ${index + 1}`}
                      </h3>

                      {/* Stock Information */}
                      <div className="mb-4 text-center">
                        <div className="inline-flex items-center gap-2 px-3 py-1 bg-gray-100 rounded-full text-sm">
                          <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                          <span className="text-gray-700 font-medium">
                            Stock: {item.originalQuantity} available
                          </span>
                        </div>
                      </div>

                      {/* Product Specifications */}
                      <div className="space-y-3 text-sm mb-6">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 bg-purple-500 rounded-full flex-shrink-0"></div>
                          <span className="text-gray-700">
                            Launch Date: 14 Sep 2023
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 bg-purple-500 rounded-full flex-shrink-0"></div>
                          <span className="text-gray-700">
                            Condition: Refurbished
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 bg-purple-500 rounded-full flex-shrink-0"></div>
                          <span className="text-gray-700">
                            Storage: 128GB, 256GB, 512GB, 1TB
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 bg-purple-500 rounded-full flex-shrink-0"></div>
                          <span className="text-gray-700">
                            Rental Duration: {selectedDuration}{" "}
                            {parseInt(selectedDuration) === 1
                              ? "month"
                              : "months"}
                          </span>
                        </div>
                      </div>

                      {/* Quantity Controls */}
                      <div className="flex items-center justify-center gap-3">
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-8 h-8 p-0 bg-purple-100 hover:bg-purple-200 border-purple-300 rounded-md"
                          onClick={() =>
                            updateItemQuantity(item.id, item.quantity - 1)
                          }
                          disabled={item.quantity <= 0}
                        >
                          <Minus className="h-3 w-3 text-purple-600" />
                        </Button>
                        <Input
                          type="number"
                          min="0"
                          max={item.originalQuantity || item.quantity}
                          value={item.quantity}
                          onChange={(e) => {
                            const newQuantity = parseInt(e.target.value) || 0;
                            const maxQuantity =
                              item.originalQuantity || item.quantity;
                            updateItemQuantity(
                              item.id,
                              Math.min(newQuantity, maxQuantity),
                            );
                          }}
                          className="w-16 h-8 text-center font-semibold border-gray-300"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-8 h-8 p-0 bg-purple-100 hover:bg-purple-200 border-purple-300 rounded-md"
                          onClick={() =>
                            updateItemQuantity(item.id, item.quantity + 1)
                          }
                          disabled={
                            item.quantity >=
                            (item.originalQuantity || item.quantity)
                          }
                        >
                          <Plus className="h-3 w-3 text-purple-600" />
                        </Button>
                      </div>

                      {/* Remove Item Notice */}
                      {item.quantity === 0 && (
                        <div className="mt-3 text-center">
                          <span className="text-xs text-red-500 bg-red-50 px-2 py-1 rounded">
                            Set to 0 to remove from bundle
                          </span>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <Package className="h-16 w-16 text-gray-400 mx-auto mb-4" />
                <h3 className="text-xl font-semibold text-gray-600 mb-2">
                  No devices in this bundle
                </h3>
                <p className="text-gray-500">
                  Add products to this bundle to get started
                </p>
              </div>
            )}

            {/* Bundle Price Summary */}
            {bundleItems.length > 0 && (
              <Card className="max-w-md mx-auto mt-8">
                <CardContent className="p-6">
                  <h3 className="text-lg font-semibold mb-4 text-center">
                    Bundle Total
                  </h3>
                  <div className="space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-gray-600">
                        Base Bundle Price:
                      </span>
                      <PriceDisplay
                        priceInCents={
                          getBundlePrice(selectedBundle!).priceInCents
                        }
                        priceAED={getBundlePrice(selectedBundle!).priceAED}
                        priceSAR={getBundlePrice(selectedBundle!).priceSAR}
                        period="month"
                        size="sm"
                      />
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-gray-600">
                        Total Quantity:
                      </span>
                      <span className="font-medium">
                        {bundleItems.reduce(
                          (sum, item) =>
                            item.quantity > 0 ? sum + item.quantity : sum,
                          0,
                        )}{" "}
                        items
                      </span>
                    </div>
                    <div className="border-t pt-3">
                      <div className="flex justify-between items-center">
                        <span className="font-semibold">
                          Total Monthly Price:
                        </span>
                        <PriceDisplay
                          priceInCents={
                            getTotalBundlePriceWithQuantity(selectedBundle!)
                              .priceInCents
                          }
                          priceAED={
                            getTotalBundlePriceWithQuantity(selectedBundle!)
                              .priceAED
                          }
                          priceSAR={
                            getTotalBundlePriceWithQuantity(selectedBundle!)
                              .priceSAR
                          }
                          period="month"
                          size="lg"
                        />
                      </div>
                      {selectedBundle?.discountValue &&
                        selectedBundle.discountValue > 0 && (
                          <div className="text-sm text-green-600 font-medium mt-2 text-center">
                            You save {selectedBundle.discountValue}
                            {selectedBundle.discountType === "percentage"
                              ? "%"
                              : " AED"}{" "}
                            with this bundle!
                          </div>
                        )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-4 justify-center mt-8">
              <Button
                className="bg-purple-600 hover:bg-purple-700 text-white px-8 py-3 rounded-lg font-medium"
                disabled={
                  bundleItems.filter((item) => item.quantity > 0).length === 0
                }
                onClick={handleAddToOrderBook}
              >
                <Check className="mr-2 h-4 w-4" />
                Add to Order Book
              </Button>
              <Button
                variant="outline"
                className="border-purple-300 text-purple-600 hover:bg-purple-50 px-8 py-3 rounded-lg font-medium"
                onClick={handleRentBundle}
                disabled={
                  bundleItems.filter((item) => item.quantity > 0).length === 0
                }
              >
                Move For CheckOut
              </Button>
            </div>
          </div>
        )}

        {/* Continue to Bundle Details */}
        {selectedBundle && (
          <div className="text-center">
            <Link href={`/bundles/${selectedBundle.id}`}>
              <Button size="lg" className="bg-purple-600 hover:bg-purple-700">
                Get Shareable link for {selectedBundle.name}
                <ChevronRight className="ml-2 h-5 w-5" />
              </Button>
            </Link>
          </div>
        )}

        {/* Get in Touch Section */}
        <div className="relative bg-gradient-to-r from-purple-600 to-indigo-600 text-white py-20 px-4 rounded-2xl mb-16 mt-16">
          <div className="absolute inset-0 bg-black bg-opacity-30 rounded-2xl"></div>
          <div className="relative z-10 text-center max-w-2xl mx-auto">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              Looking for something specific? Reach out to us here
            </h2>
            <Button className="bg-white text-purple-600 hover:bg-gray-100 px-8 py-3 rounded-full font-semibold">
              Get In Touch With Us
            </Button>
          </div>
        </div>

        {/* FAQ Section */}
        <div className="mb-16">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-3xl font-bold text-center mb-12">FAQs</h2>
            <Accordion type="single" collapsible className="space-y-4">
              <AccordionItem value="item-1" className="border border-gray-200 rounded-lg px-6">
                <AccordionTrigger className="text-lg font-semibold hover:no-underline">
                  What types of laptops are available for rent at Revent?
                </AccordionTrigger>
                <AccordionContent className="text-gray-600 leading-relaxed pb-6">
                  We offer a range of laptops tailored to different needs, including basic models for office use, high-performance laptops for developers, and lightweight models for sales teams on the go.
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="item-2" className="border border-gray-200 rounded-lg px-6">
                <AccordionTrigger className="text-lg font-semibold hover:no-underline">
                  What is the cost of renting a laptop from Revent?
                </AccordionTrigger>
                <AccordionContent className="text-gray-600 leading-relaxed pb-6">
                  Laptop rentals start as low as AED 59 per month, depending on the model and rental duration. Contact us for customized pricing based on your requirements.
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="item-3" className="border border-gray-200 rounded-lg px-6">
                <AccordionTrigger className="text-lg font-semibold hover:no-underline">
                  Are there any long-term benefits to renting with Revent?
                </AccordionTrigger>
                <AccordionContent className="text-gray-600 leading-relaxed pb-6">
                  Yes! Revent offers options to upgrade to a higher-tier processor after 12 months or the ability to own the device after 24 months, providing flexibility and value for long-term rentals.
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="item-4" className="border border-gray-200 rounded-lg px-6">
                <AccordionTrigger className="text-lg font-semibold hover:no-underline">
                  Does Revent offer any support for rented laptops?
                </AccordionTrigger>
                <AccordionContent className="text-gray-600 leading-relaxed pb-6">
                  "Absolutely. We provide:
                  •	AI-driven 24/7 virtual IT support for common issues.
                  •	In-person troubleshooting for hardware issues.
                  •	A repair warranty covering issues arising from daily use."
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="item-5" className="border border-gray-200 rounded-lg px-6">
                <AccordionTrigger className="text-lg font-semibold hover:no-underline">
                  Can I rent devices for short-term events?
                </AccordionTrigger>
                <AccordionContent className="text-gray-600 leading-relaxed pb-6">
                  Yes, Revent offers flexible rental options, including short-term rentals, to suit your needs for events, conferences, or temporary projects. Our rental period starts from 3 months so you can easily try the service before committing to a longer term rental.
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>
        </div>

        {/* Equipment and Services Section */}
        <div className="mb-16">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div className="relative">
              <div className="bg-gray-900 rounded-2xl p-6 h-96 flex items-center justify-center">
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-gray-800 rounded-lg p-4 w-32 h-24 flex items-center justify-center">
                    <div className="w-16 h-12 bg-gradient-to-br from-blue-400 to-purple-600 rounded"></div>
                  </div>
                  <div className="bg-white rounded-lg p-4 w-32 h-24 flex items-center justify-center">
                    <div className="w-16 h-12 bg-gray-200 rounded"></div>
                  </div>
                  <div className="bg-white rounded-lg p-4 w-32 h-24 flex items-center justify-center col-span-2">
                    <div className="w-24 h-16 bg-gradient-to-br from-orange-400 to-red-500 rounded"></div>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h2 className="text-3xl font-bold mb-6">
                Our range of event equipment and services.
              </h2>
              <p className="text-gray-600 mb-6 leading-relaxed">
                We take iPhone Rent seriously, and have solutions that may not have even occurred to you. For example, we rent a range of event equipment that may be useful when planning an event, whether it's a festival, fundraiser, corporate conference, product launch or trade show?
              </p>
              <p className="text-gray-600 leading-relaxed">
                Speak with our team about our 24/7 remote support and you'll realize the value of having skilled technicians who are just a phone call away throughout the duration of your rental. We offer onsite technical support, where a skilled crew will be with you at an event from start to finish.
              </p>
            </div>
          </div>
        </div>

        {/* Testimonials Section */}
        <div className="mb-16">
          <div className="max-w-6xl mx-auto">
            <h2 className="text-3xl font-bold text-center mb-12">What Our Customers Say</h2>
            <Carousel className="w-full" opts={{ align: "start", loop: true }}>
              <CarouselContent className="-ml-4">
                <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3">
                  <Card className="bg-white shadow-lg h-full">
                    <CardContent className="p-6">
                      <div className="mb-4">
                        <div className="text-2xl text-purple-600 mb-2">"</div>
                        <p className="text-sm text-gray-600 mb-4">
                          I just wanted to say a big thank you to the Revent team for the incredible support with our laptop procurement. You really went the extra mile (and then some!), and we truly appreciate it
                        </p>
                        <div className="flex text-yellow-400 mb-4">
                          {[...Array(5)].map((_, i) => (
                            <span key={i} className="text-sm">★</span>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center">
                        <div className="w-10 h-10 bg-gray-300 rounded-full mr-3"></div>
                        <div>
                          <p className="font-semibold text-sm">Akku George</p>
                          <p className="text-xs text-gray-500">Emerging Market Financial Training Limited</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </CarouselItem>

                <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3">
                  <Card className="bg-white shadow-lg h-full">
                    <CardContent className="p-6">
                      <div className="mb-4">
                        <div className="text-2xl text-purple-600 mb-2">"</div>
                        <p className="text-sm text-gray-600 mb-4">
                          We loved working with Revent! We've significantly eased our financial load. Any rare issues we've encountered were swiftly resolved by their amazing support team
                        </p>
                        <div className="flex text-yellow-400 mb-4">
                          {[...Array(5)].map((_, i) => (
                            <span key={i} className="text-sm">★</span>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center">
                        <div className="w-10 h-10 bg-gray-300 rounded-full mr-3"></div>
                        <div>
                          <p className="font-semibold text-sm"> 
                          Mahmoud Gao</p>
                          <p className="text-xs text-gray-500">Maraya</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </CarouselItem>

                <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3">
                  <Card className="bg-white shadow-lg h-full">
                    <CardContent className="p-6">
                      <div className="mb-4">
                        <div className="text-2xl text-purple-600 mb-2">"</div>
                        <p className="text-sm text-gray-600 mb-4">
                          We are Revent's partners for devices and tablets which are a great conversion tool for sensorial experiences.I look forward to working more with Revent as we expand across this region
                        </p>
                        <div className="flex text-yellow-400 mb-4">
                          {[...Array(5)].map((_, i) => (
                            <span key={i} className="text-sm">★</span>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center">
                        <div className="w-10 h-10 bg-gray-300 rounded-full mr-3"></div>
                        <div>
                          <p className="font-semibold text-sm">Anisha Oberoi</p>
                          <p className="text-xs text-gray-500">Secret Skin</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </CarouselItem>

                <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3">
                  <Card className="bg-white shadow-lg h-full">
                    <CardContent className="p-6">
                      <div className="mb-4">
                        <div className="text-2xl text-purple-600 mb-2">"</div>
                        <p className="text-sm text-gray-600 mb-4">
                          Amazing service! The rental process was seamless and the devices were in perfect condition. Highly recommend for any business needs.
                        </p>
                        <div className="flex text-yellow-400 mb-4">
                          {[...Array(5)].map((_, i) => (
                            <span key={i} className="text-sm">★</span>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center">
                        <div className="w-10 h-10 bg-gray-300 rounded-full mr-3"></div>
                        <div>
                          <p className="font-semibold text-sm">Sarah Johnson</p>
                          <p className="text-xs text-gray-500">Marketing Director</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </CarouselItem>

                <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3">
                  <Card className="bg-white shadow-lg h-full">
                    <CardContent className="p-6">
                      <div className="mb-4">
                        <div className="text-2xl text-purple-600 mb-2">"</div>
                        <p className="text-sm text-gray-600 mb-4">
                          Great experience with the team. Fast delivery, excellent customer support and competitive pricing. Will definitely use again.
                        </p>
                        <div className="flex text-yellow-400 mb-4">
                          {[...Array(4)].map((_, i) => (
                            <span key={i} className="text-sm">★</span>
                          ))}
                          <span className="text-sm text-gray-300">★</span>
                        </div>
                      </div>
                      <div className="flex items-center">
                        <div className="w-10 h-10 bg-gray-300 rounded-full mr-3"></div>
                        <div>
                          <p className="font-semibold text-sm">Michael Chen</p>
                          <p className="text-xs text-gray-500">Tech Startup CEO</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </CarouselItem>
              </CarouselContent>
              <CarouselPrevious className="absolute -left-12 top-1/2 -translate-y-1/2 bg-purple-600 hover:bg-purple-700 text-white border-none" />
              <CarouselNext className="absolute -right-12 top-1/2 -translate-y-1/2 bg-purple-600 hover:bg-purple-700 text-white border-none" />
            </Carousel>
          </div>
        </div>
      </div>
    </MainLayout>
  );
};

export default Bundles;