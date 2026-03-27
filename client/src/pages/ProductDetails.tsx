import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useLocation } from "wouter";
import MainLayout from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import mixpanel from "mixpanel-browser";
import SEO from "@/components/SEO";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useCart, calculateProratedPrice } from "@/context/CartContext";
import PriceDisplay from "@/components/PriceDisplay";
import ProductImage from "@/components/ProductImages";
import {
  Check,
  ShoppingCart,
  ArrowLeft,
  AlertTriangle,
  Loader2,
  Shield,
  Truck,
  RotateCcw,
  Headphones,
  ChevronDown,
  Search,
  Heart,
  Share2,
} from "lucide-react";

interface ProductVariant {
  id: number;
  productId: number;
  storage: string;
  color: string;
  condition: string;
  price3Months: number;
  price6Months: number;
  price12Months: number;
  price3MonthsSAR: number;
  price6MonthsSAR: number;
  price12MonthsSAR: number;
  price3MonthsAED: number;
  price6MonthsAED: number;
  price12MonthsAED: number;
  stock: number;
}

interface Product {
  id: number;
  name: string;
  description: string;
  imageUrl: string;
  status: string;
  sku: string;
  isPopular: boolean;
  isNew: boolean;
  variants: ProductVariant[];
  slug: string;
}

const ProductDetails = () => {
  const { slug } = useParams();
  const { isAuthenticated } = useAuth();
  const { toast } = useToast();
  const [selectedDuration, setSelectedDuration] = useState("3");
  const [quantity, setQuantity] = useState(1);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(
    null,
  );
  const [selectedStorage, setSelectedStorage] = useState<string>("");
  const [selectedColor, setSelectedColor] = useState<string>("");
  const [selectedCondition, setSelectedCondition] = useState<string>("");
  const [includeSecurityDeposit, setIncludeSecurityDeposit] = useState(true);
  const [showPromotionWarning, setShowPromotionWarning] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [pendingDuration, setPendingDuration] = useState<string | null>(null);
  // Get product details
  const {
    data: product,
    isLoading,
    error,
  } = useQuery<Product>({
    queryKey: ["product", slug],
    queryFn: async () => {
      const response = await fetch(`/api/products/${slug}`);
      if (!response.ok) {
        throw new Error("Product not found");
      }
      return response.json();
    },
  });
  // Check for active promotion
  const promotionCode = localStorage.getItem("promotionCode");
  const { data: promotion } = useQuery({
    queryKey: [`/api/promotions/${promotionCode}`],
    queryFn: async () => {
      if (!promotionCode) return null;
      const response = await fetch(`/api/promotions/${promotionCode}`);
      if (!response.ok) return null;
      return response.json();
    },
    enabled: !!promotionCode,
  });
  // Auto-select 12 months when promotion is active
  useEffect(() => {
    if (promotion && promotion.isActive) {
      setSelectedDuration("12");
    }
  }, [promotion]);
  // Update selected variant when options change
  useEffect(() => {
    if (product?.variants) {
      const variant = product.variants.find(
        (v) =>
          v.storage === selectedStorage &&
          v.color === selectedColor &&
          v.condition === selectedCondition,
      );
      setSelectedVariant(variant || null);
    }
  }, [product, selectedStorage, selectedColor, selectedCondition]);

  // Set initial variant options when product loads
  useEffect(() => {
    if (product?.variants && product.variants.length > 0) {
      const firstVariant = product.variants[0];
      if (firstVariant) {
        setSelectedStorage(firstVariant.storage);
        setSelectedColor(firstVariant.color);
        setSelectedCondition(firstVariant.condition);
      }
    }
  }, [product]);
  // Track page view when product loads
  useEffect(() => {
    if (product) {
      mixpanel.track("Product Details Page View", {
        product_id: product.id,
        product_name: product.name,
        product_slug: slug,
        is_popular: product.isPopular,
        is_new: product.isNew,
        status: product.status,
        promotion_active: !!promotion,
      });
    }
  }, [product, slug, promotion]);
  // Auto-select first available storage and condition when color changes
  useEffect(() => {
    if (product?.variants && selectedColor) {
      const availableVariants = product.variants.filter(
        (v) => v.color === selectedColor,
      );

      if (availableVariants.length > 0) {
        setSelectedStorage(availableVariants[0].storage);
        setSelectedCondition(availableVariants[0].condition);
      }
    }
  }, [selectedColor, product]);

  // Update condition when storage changes
  useEffect(() => {
    if (product?.variants && selectedColor && selectedStorage) {
      const availableVariants = product.variants.filter(
        (v) => v.color === selectedColor && v.storage === selectedStorage,
      );

      if (availableVariants.length > 0) {
        setSelectedCondition(availableVariants[0].condition);
      }
    }
  }, [selectedStorage, selectedColor, product]);

  // Calculate pricing
  const getMonthlyPrice = () => {
    if (!selectedVariant)
      return {
        monthlyPrice: { priceInCents: 0, priceAED: 0, priceSAR: 0 },
        proratedPrice: { priceInCents: 0, priceAED: 0, priceSAR: 0 },
        securityDeposit: { priceInCents: 0, priceAED: 0, priceSAR: 0 },
      };

    const duration = parseInt(selectedDuration);
    let baseMonthlyPrice;

    switch (duration) {
      case 3:
        baseMonthlyPrice = {
          priceInCents: selectedVariant.price3Months,
          priceAED: selectedVariant.price3MonthsAED,
          priceSAR: selectedVariant.price3MonthsSAR,
        };
        break;
      case 6:
        baseMonthlyPrice = {
          priceInCents: selectedVariant.price6Months,
          priceAED: selectedVariant.price6MonthsAED,
          priceSAR: selectedVariant.price6MonthsSAR,
        };
        break;
      case 12:
        baseMonthlyPrice = {
          priceInCents: selectedVariant.price12Months,
          priceAED: selectedVariant.price12MonthsAED,
          priceSAR: selectedVariant.price12MonthsSAR,
        };
        break;
      default:
        baseMonthlyPrice = {
          priceInCents: selectedVariant.price3Months,
          priceAED: selectedVariant.price3MonthsAED,
          priceSAR: selectedVariant.price3MonthsSAR,
        };
    }

    const monthlyPrice = {
      priceInCents: baseMonthlyPrice.priceInCents * quantity,
      priceAED: baseMonthlyPrice.priceAED * quantity,
      priceSAR: baseMonthlyPrice.priceSAR * quantity,
    };

    // Security deposit is equal to one month's rent
    const securityDeposit = {
      priceInCents: monthlyPrice.priceInCents,
      priceAED: monthlyPrice.priceAED,
      priceSAR: monthlyPrice.priceSAR,
    };

    const today = new Date();
    const daysInMonth = new Date(
      today.getFullYear(),
      today.getMonth() + 1,
      0,
    ).getDate();
    const remainingDays = daysInMonth - today.getDate();

    const proratedPrice = {
      priceInCents: Math.round(
        (monthlyPrice.priceInCents * remainingDays) / daysInMonth,
      ),
      priceAED: Math.round(
        (monthlyPrice.priceAED * remainingDays) / daysInMonth,
      ),
      priceSAR: Math.round(
        (monthlyPrice.priceSAR * remainingDays) / daysInMonth,
      ),
    };

    return {
      monthlyPrice,
      proratedPrice,
      securityDeposit,
    };
  };
  // Get related products (excluding current product)
  const { data: relatedProducts, isLoading: isLoadingRelated } = useQuery<
    Product[]
  >({
    queryKey: ["relatedProducts", slug, product?.id],
    queryFn: async () => {
      const response = await fetch("/api/products");
      if (!response.ok) {
        throw new Error("Failed to fetch related products");
      }
      const allProducts = await response.json();
      // Filter out current product and limit to 4 products
      return allProducts
        .filter((p: Product) => {
          // Exclude current product by slug
          return p.slug !== slug;
        })
        .slice(0, 4);
    },
    enabled: !!slug,
    refetchOnMount: true,
  });
  // Handle rent now button
  const { dispatch } = useCart();
  const [, setLocation] = useLocation();

  const handleRentNow = () => {
    if (!selectedVariant) {
      toast({
        title: "Selection Required",
        description: "Please select all product options",
        variant: "destructive",
      });
      return;
    }

    if (product) {
      const pricing = getMonthlyPrice();
      // Track Rent Now button click
      mixpanel.track("Rent Now Click", {
        product_id: product.id,
        product_name: product.name,
        product_slug: slug,
        variant_storage: selectedStorage,
        variant_color: selectedColor,
        variant_condition: selectedCondition,
        rental_duration: selectedDuration,
        quantity: quantity,
        monthly_price: pricing.monthlyPrice.priceInCents,
        prorated_price: pricing.proratedPrice.priceInCents,
        security_deposit_included: includeSecurityDeposit,
        promotion_active: !!promotion,
        promotion_code: promotionCode,
      });
      dispatch({
        type: "ADD_ITEM",
        payload: {
          productId: product.id,
          variantId: selectedVariant.id,
          name: product.name,
          imageUrl: product.imageUrl,
          price: pricing,
          duration: parseInt(selectedDuration),
          quantity: quantity,
          includeSecurityDeposit: includeSecurityDeposit,
          securityDepositAmount: includeSecurityDeposit
            ? pricing.monthlyPrice.priceInCents
            : 0,
          product: {
            id: product.id,
            variants: product.variants,
            name: product.name,
            imageUrl: product.imageUrl,
          },
          variant: {
            storage: selectedStorage,
            color: selectedColor,
            condition: selectedCondition,
          },
        },
      });

      // Check authentication after adding to cart
      if (!isAuthenticated) {
        toast({
          title: "Authentication Required",
          description:
            "Item saved to cart. Please login or complete registration to continue",
          variant: "destructive",
        });
        setTimeout(() => {
          setLocation("/login");
        }, 2000);
        return;
      }

      setLocation("/checkout");
    }
  };
  const handleDurationChange = (months: string) => {
    if (promotion && promotion.isActive && (months === "3" || months === "6")) {
      // Show confirmation dialog before changing duration
      setPendingDuration(months);
      setShowConfirmDialog(true);
    } else {
      setShowPromotionWarning(false);
      setSelectedDuration(months);
    }
  };

  const confirmDurationChange = () => {
    if (pendingDuration) {
      setShowPromotionWarning(true);
      setSelectedDuration(pendingDuration);
      // Clear the promotion code from localStorage when selecting non-12-month duration
      localStorage.removeItem("promotionCode");
      toast({
        title: "Promotion Removed",
        description:
          "The promotion has been removed. You are now proceeding with the selected duration without the discount.",
        variant: "destructive",
      });
    }
    setShowConfirmDialog(false);
    setPendingDuration(null);
  };

  const cancelDurationChange = () => {
    setShowConfirmDialog(false);
    setPendingDuration(null);
  };
  const handleAddToCart = () => {
    if (product) {
      const pricing = getMonthlyPrice();
      // Track Add to cart button click
      mixpanel.track("Add to cart click", {
        product_id: product.id,
        product_name: product.name,
        product_slug: slug,
        variant_storage: selectedStorage,
        variant_color: selectedColor,
        variant_condition: selectedCondition,
        rental_duration: selectedDuration,
        quantity: quantity,
        monthly_price: pricing.monthlyPrice.priceInCents,
        prorated_price: pricing.proratedPrice.priceInCents,
        security_deposit_included: includeSecurityDeposit,
        promotion_active: !!promotion,
        promotion_code: promotionCode,
      });
      dispatch({
        type: "ADD_ITEM",
        payload: {
          productId: product.id,
          variantId: selectedVariant.id,
          name: product.name,
          imageUrl: product.imageUrl,
          price: pricing,
          duration: parseInt(selectedDuration),
          quantity: quantity,
          includeSecurityDeposit: includeSecurityDeposit,
          securityDepositAmount: includeSecurityDeposit
            ? pricing.monthlyPrice.priceInCents
            : 0,
          product: {
            id: product.id,
            variants: product.variants,
            name: product.name,
            imageUrl: product.imageUrl,
          },
          variant: {
            storage: selectedStorage,
            color: selectedColor,
            condition: selectedCondition,
          },
        },
      });
      // Check authentication after adding to cart
      if (!isAuthenticated) {
        toast({
          title: "Authentication Required",
          description:
            "Please login or complete registration to proceed with checkout",
          variant: "destructive",
        });
        setTimeout(() => {
          setLocation("/login");
        }, 2000);
        return;
      }
      toast({
        title: "Added to Cart",
        description: "Item has been added to your cart",
      });
    }
  };
  // Related Products Component
  const RelatedProducts = ({
    currentProductId,
  }: {
    currentProductId: number;
  }) => {
    if (isLoadingRelated) {
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {Array.from({ length: 4 }).map((_, index) => (
            <Card key={index} className="overflow-hidden">
              <Skeleton className="h-48 w-full" />
              <CardContent className="p-4">
                <Skeleton className="h-6 w-3/4 mb-2" />
                <Skeleton className="h-4 w-1/2" />
              </CardContent>
            </Card>
          ))}
        </div>
      );
    }

    if (!relatedProducts || relatedProducts.length === 0) {
      return (
        <div className="text-center py-8">
          <p className="text-gray-500">No related products found</p>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {relatedProducts.map((relatedProduct) => (
          <Card
            key={`related-${relatedProduct.id}-${relatedProduct.slug}`}
            className="overflow-hidden hover:shadow-lg transition-shadow"
          >
            <div className="relative h-48 bg-gray-100">
              {relatedProduct.isPopular && (
                <Badge className="absolute top-2 left-2 bg-red-500 text-white z-10">
                  Popular
                </Badge>
              )}
              {relatedProduct.isNew && (
                <Badge className="absolute top-2 right-2 bg-green-500 text-white z-10">
                  New
                </Badge>
              )}
              <ProductImage
                imageUrl={relatedProduct.imageUrl}
                alt={relatedProduct.name}
                className="w-full h-48 object-contain p-2"
              />
            </div>
            <CardContent className="p-4">
              <h4 className="font-semibold text-lg mb-2 line-clamp-1">
                {relatedProduct.name}
              </h4>
              <p className="text-gray-600 text-sm mb-3 line-clamp-2">
                {relatedProduct.description || "No description available"}
              </p>
              <div className="flex justify-between items-center mb-3">
                {relatedProduct.variants &&
                  relatedProduct.variants.length > 0 && (
                    <div className="text-sm text-gray-500">
                      From{" "}
                      <PriceDisplay
                        priceInCents={Math.min(
                          ...relatedProduct.variants.map((v) => v.price3Months),
                        )}
                        period="month"
                        size="sm"
                      />
                    </div>
                  )}
              </div>
              <Link
                href={`/products/${relatedProduct.slug || relatedProduct.id}`}
              >
                <Button variant="outline" className="w-full">
                  View Details
                </Button>
              </Link>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  };
  if (error) {
    return (
      <MainLayout>
        <SEO
          title={
            product
              ? `${product.name} | Revent Business`
              : "Choose your Favarite Products | Revent Business"
          }
          description="The product you are looking for does not exist or has been removed."
          canonical={`/products/${slug}`}
        />
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-md mx-auto bg-white rounded-lg shadow-md p-8 text-center">
            <AlertTriangle className="h-12 w-12 text-red-500 mx-auto mb-4" />
            <h2 className="text-2xl font-bold mb-4">Product Not Found</h2>
            <p className="text-gray-600 mb-6">
              The product you are looking for doesn't exist or has been removed.
            </p>
            <Link href="/products">
              <Button className="w-full">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Products
              </Button>
            </Link>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8 max-w-7xl">
        {/* Breadcrumb */}
        <div className="mb-6 text-sm text-muted-foreground">
          <div className="flex items-center space-x-2">
            <Link href="/" className="hover:text-primary">
              Home
            </Link>
            <span>→</span>
            <Link href="/products" className="hover:text-primary">
              Products
            </Link>
            <span>→</span>
            <span className="text-muted-foreground">
              {isLoading ? "Loading..." : product?.name}
            </span>
          </div>
        </div>

        {isLoading ? (
          <div className="relative">
            <div className="absolute inset-0 bg-white/80 backdrop-blur-sm z-10 flex items-center justify-center rounded-lg">
              <div className="bg-white dark:bg-gray-800 rounded-lg p-8 shadow-xl">
                <div className="flex flex-col items-center space-y-4">
                  <Loader2 className="h-8 w-8 animate-spin text-purple-600" />
                  <div className="text-center">
                    <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100">
                      Loading...
                    </h3>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                      Loading product details...
                    </p>
                  </div>
                </div>
              </div>
            </div>
            <div className="opacity-30">
              <Skeleton className="h-12 w-3/4 mb-4" />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
                <Skeleton className="h-96 w-full rounded-lg" />
                <div>
                  <Skeleton className="h-24 w-full mb-6" />
                  <Skeleton className="h-10 w-full mb-4" />
                  <Skeleton className="h-10 w-full mb-4" />
                  <Skeleton className="h-12 w-full" />
                </div>
              </div>
            </div>
          </div>
        ) : (
          product && (
            <>
              {/* Product Title and Actions */}
              <div className="flex justify-between items-start mb-8">
                <div>
                  <h1 className="text-3xl font-bold text-forgraund mb-2">
                    {product.name}
                  </h1>
                  <div className="flex items-center gap-2">
                    {product.status === "active" ? (
                      <Badge className="bg-green-100 text-green-700">
                        Active
                      </Badge>
                    ) : (
                      <Badge variant="destructive">Inactive</Badge>
                    )}
                    {product.isPopular && (
                      <Badge variant="secondary">Popular</Badge>
                    )}
                    {product.isNew && (
                      <Badge className="bg-blue-100 text-blue-700">New</Badge>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="icon">
                    <Share2 className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" size="icon">
                    <Heart className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
                {/* Product Images */}
                <div>
                  <div className="flex gap-4 mb-6">
                    <div className="flex-1 bg-gray-50 rounded-lg overflow-hidden">
                      <ProductImage
                        src={product.imageUrl}
                        alt={product.name}
                        className="w-full h-80 object-contain p-4"
                      />
                    </div>
                    <div className="flex-1 bg-gray-50 rounded-lg overflow-hidden">
                      <ProductImage
                        src={product.imageUrl}
                        alt={`${product.name} back`}
                        className="w-full h-80 object-contain p-4"
                      />
                    </div>
                    <div className="flex-1 bg-gray-50 rounded-lg overflow-hidden">
                      <ProductImage
                        src={product.imageUrl}
                        alt={`${product.name} side`}
                        className="w-full h-80 object-contain p-4"
                      />
                    </div>
                  </div>

                  {/* Features Row */}
                  <div className="grid grid-cols-4 gap-4 py-6 border-t border-b border-gray-200">
                    <div className="flex flex-col items-center text-center">
                      <Shield className="h-6 w-6 text-purple-600 mb-2" />
                      <span className="text-sm text-gray-700">
                       No hidden cost
                      </span>
                    </div>
                    <div className="flex flex-col items-center text-center">
                      <Headphones className="h-6 w-6 text-purple-600 mb-2" />
                      <span className="text-sm text-gray-700">
                        ReventCare™
                      </span>
                    </div>
                    <div className="flex flex-col items-center text-center">
                      <RotateCcw className="h-6 w-6 text-purple-600 mb-2" />
                      <span className="text-sm text-gray-700">
                        Flexible rental period
                      </span>
                    </div>
                    <div className="flex flex-col items-center text-center">
                      <Truck className="h-6 w-6 text-purple-600 mb-2" />
                      <span className="text-sm text-gray-700">
                        Easy returns
                      </span>
                    </div>
                  </div>
                </div>

                {/* Product Options and Purchase */}
                <div>
                  {/* Promotion Display */}
                  {promotion && (
                    <div className="mb-6 p-4 bg-green-100 border border-green-300 rounded-lg">
                      <div className="flex items-start gap-3">
                        <div className="flex-shrink-0 mt-1">
                          <Check className="h-5 w-5 text-green-600" />
                        </div>
                        <div>
                          <h3 className="text-lg font-semibold text-green-800 mb-1">
                            Promotion Applied!
                          </h3>
                          <p className="text-sm text-green-700 mb-2">
                            {promotion.description ||
                              `Get ${promotion.freeMonths} months free!`}
                          </p>
                          <p className="text-xs text-green-600">
                            💰 Your wallet will be credited with{" "}
                            {promotion.freeMonths} months worth of rental value
                            after checkout.
                          </p>
                          <p className="text-xs text-green-600 mt-1">
                            {promotion.freeMonths === 3 && "Credited months: 4th, 7th & 10th"}
                            {promotion.freeMonths === 2 && "Credited months: 4th & 7th"}
                            {promotion.freeMonths !== 2 && promotion.freeMonths !== 3 && `${promotion.freeMonths} consecutive months credited`}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                  {/* Color Selection */}
                  <div className="mb-6">
                    <h3 className="text-lg font-semibold mb-3">
                      Color:{" "}
                      <span className="font-normal">
                        {selectedColor.charAt(0).toUpperCase() +
                          selectedColor.slice(1)}
                      </span>
                    </h3>
                    <div className="flex gap-3">
                      {product.variants &&
                        Array.from(
                          new Set(product.variants.map((v) => v.color)),
                        ).map((color) => (
                          <button
                            key={color}
                            onClick={() => setSelectedColor(color)}
                            className={`w-8 h-8 rounded-full border-2 ${
                              selectedColor === color
                                ? "border-purple-600 ring-2 ring-purple-200"
                                : "border-gray-300"
                            }`}
                            style={{
                              backgroundColor:
                                color.toLowerCase() === "space gray"
                                  ? "#666"
                                  : color.toLowerCase() === "silver"
                                    ? "#c0c0c0"
                                    : color.toLowerCase() === "gold"
                                      ? "#ffd700"
                                      : color.toLowerCase() === "black"
                                        ? "#000"
                                        : color.toLowerCase() === "white"
                                          ? "#fff"
                                          : "#666",
                            }}
                            title={color}
                          />
                        ))}
                    </div>
                  </div>

                  {/* Storage Selection */}
                  <div className="mb-6">
                    <h3 className="text-lg font-semibold mb-3">
                      Storage:{" "}
                      <span className="font-normal">{selectedStorage}</span>
                    </h3>
                    <div className="flex gap-3 flex-wrap">
                      {product.variants &&
                        Array.from(
                          new Set(product.variants.map((v) => v.storage)),
                        ).map((storage) => {
                          const isAvailable = product.variants.some(
                            (v) =>
                              v.color === selectedColor &&
                              v.storage === storage,
                          );
                          return (
                            <button
                              key={storage}
                              onClick={() =>
                                isAvailable && setSelectedStorage(storage)
                              }
                              className={`px-4 py-2 rounded-md border transition-all ${
                                selectedStorage === storage
                                  ? "bg-purple-600 text-white border-purple-600"
                                  : isAvailable
                                    ? "border-gray-300 hover:border-purple-300 bg-white"
                                    : "border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed"
                              }`}
                              disabled={!isAvailable}
                            >
                              {storage}
                            </button>
                          );
                        })}
                    </div>
                  </div>

                  {/* Condition Selection */}
                  <div className="mb-6">
                    <h3 className="text-lg font-semibold mb-3">
                      Condition:{" "}
                      <span className="font-normal capitalize">
                        {selectedCondition}
                      </span>
                    </h3>
                    <div className="flex gap-3 flex-wrap">
                      {product.variants &&
                        Array.from(
                          new Set(product.variants.map((v) => v.condition)),
                        ).map((condition) => {
                          const isAvailable = product.variants.some(
                            (v) =>
                              v.color === selectedColor &&
                              (!selectedStorage ||
                                v.storage === selectedStorage) &&
                              v.condition === condition,
                          );
                          return (
                            <button
                              key={condition}
                              onClick={() =>
                                isAvailable && setSelectedCondition(condition)
                              }
                              className={`px-4 py-2 rounded-md border transition-all ${
                                selectedCondition === condition
                                  ? "bg-purple-600 text-white border-purple-600"
                                  : isAvailable
                                    ? "border-gray-300 hover:border-purple-300 bg-white"
                                    : "border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed"
                              }`}
                              disabled={!isAvailable}
                            >
                              <span className="capitalize">{condition}</span>
                            </button>
                          );
                        })}
                    </div>
                  </div>

                  {/* Rental Period Selection */}
                  {selectedVariant && (
                    <div className="mb-6">
                      <h3 className="text-lg font-semibold mb-3">
                        Rental period:{" "}
                        <span className="font-normal">
                          {selectedDuration} Months
                        </span>
                      </h3>
                      {promotion && promotion.isActive && (
                        <div className="mb-3 p-2 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-md">
                          <p className="text-xs text-amber-800 dark:text-amber-200">
                            ⚠️ Only 12-month rentals are eligible for this
                            promotion
                          </p>
                        </div>
                      )}
                      <div className="grid grid-cols-3 gap-3">
                        {[
                          {
                            months: "3",
                            price: selectedVariant.price3Months,
                            priceAED: selectedVariant.price3MonthsAED,
                            priceSAR: selectedVariant.price3MonthsSAR,
                          },
                          {
                            months: "6",
                            price: selectedVariant.price6Months,
                            priceAED: selectedVariant.price6MonthsAED,
                            priceSAR: selectedVariant.price6MonthsSAR,
                          },
                          {
                            months: "12",
                            price: selectedVariant.price12Months,
                            priceAED: selectedVariant.price12MonthsAED,
                            priceSAR: selectedVariant.price12MonthsSAR,
                          },
                        ].map(({ months, price, priceAED, priceSAR }) => (
                          <button
                            key={months}
                            onClick={() => handleDurationChange(months)}
                            className={`p-3 rounded-lg border text-center transition-all ${
                              selectedDuration === months
                                ? "bg-purple-600 text-white border-purple-600"
                                : "border-gray-300 hover:border-purple-300 bg-white"
                            }`}
                          >
                            <div className="font-medium">{months} Months</div>
                            <div className="text-sm mt-1">
                              <PriceDisplay
                                priceInCents={price}
                                priceAED={priceAED}
                                priceSAR={priceSAR}
                                period="mo"
                                size="sm"
                              />
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Security Deposit Checkbox */}
                  {selectedVariant && (
                    <div className="mb-6">
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="securityDeposit"
                          checked={includeSecurityDeposit}
                          onCheckedChange={(checked) =>
                            setIncludeSecurityDeposit(checked === true)
                          }
                        />
                        <label
                          htmlFor="securityDeposit"
                          className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                        >
                          Include Security Deposit (Refundable)
                        </label>
                      </div>
                      {includeSecurityDeposit && (
                        <p className="text-xs text-gray-500 mt-2">
                          Security deposit equals one month's rent and will be
                          refunded at the end of the rental period
                        </p>
                      )}
                    </div>
                  )}

                  {/* Quantity Selection */}
                  {selectedVariant && (
                    <div className="mb-6">
                      <h3 className="text-lg font-semibold mb-3">Quantity</h3>
                      <Select
                        defaultValue="1"
                        onValueChange={(value) => setQuantity(parseInt(value))}
                      >
                        <SelectTrigger className="w-32 bg-card">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Array.from(
                            { length: Math.min(selectedVariant.stock, 10) },
                            (_, i) => (
                              <SelectItem
                                key={i + 1}
                                value={(i + 1).toString()}
                              >
                                {i + 1}
                              </SelectItem>
                            ),
                          )}
                        </SelectContent>
                      </Select>
                      <div className="mt-2 text-sm">
                        <span
                          className={
                            selectedVariant.stock > 0
                              ? "text-green-600"
                              : "text-red-600"
                          }
                        >
                          {selectedVariant.stock > 0
                            ? `${selectedVariant.stock} in stock`
                            : "Out of stock"}
                        </span>
                      </div>
                    </div>
                  )}
                  {/* Price Summary */}
                  {selectedVariant && (
                    <Card className="mb-6">
                      <CardContent className="p-4">
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-gray-600">
                            First Month (Prorated):
                          </span>
                          <span className="font-semibold">
                            <PriceDisplay
                              priceInCents={
                                getMonthlyPrice().proratedPrice.priceInCents
                              }
                              priceAED={
                                getMonthlyPrice().proratedPrice.priceAED
                              }
                              priceSAR={
                                getMonthlyPrice().proratedPrice.priceSAR
                              }
                              period="once"
                            />
                          </span>
                        </div>
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-gray-600">
                            Monthly Payment:
                          </span>
                          <span className="font-semibold">
                            <PriceDisplay
                              priceInCents={
                                getMonthlyPrice().monthlyPrice.priceInCents
                              }
                              priceAED={getMonthlyPrice().monthlyPrice.priceAED}
                              priceSAR={getMonthlyPrice().monthlyPrice.priceSAR}
                              period="month"
                            />
                          </span>
                        </div>
                        {includeSecurityDeposit && (
                          <div className="flex justify-between items-center mb-2 text-green-600">
                            <span className="text-gray-600">
                              Security Deposit:
                            </span>
                            <span className="font-semibold">
                              <PriceDisplay
                                priceInCents={
                                  getMonthlyPrice().securityDeposit.priceInCents
                                }
                                priceAED={
                                  getMonthlyPrice().securityDeposit.priceAED
                                }
                                priceSAR={
                                  getMonthlyPrice().securityDeposit.priceSAR
                                }
                                period="once"
                              />
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-gray-600">Duration:</span>
                          <span>{selectedDuration} months</span>
                        </div>
                        <div className="flex justify-between items-center pt-2 border-t">
                          <span className="font-semibold">
                            Total Due Today:
                          </span>
                          <span className="font-bold text-lg">
                            <PriceDisplay
                              priceInCents={
                                getMonthlyPrice().proratedPrice.priceInCents +
                                (includeSecurityDeposit
                                  ? getMonthlyPrice().securityDeposit
                                      .priceInCents
                                  : 0)
                              }
                              priceAED={
                                getMonthlyPrice().proratedPrice.priceAED +
                                (includeSecurityDeposit
                                  ? getMonthlyPrice().securityDeposit.priceAED
                                  : 0)
                              }
                              priceSAR={
                                getMonthlyPrice().proratedPrice.priceSAR +
                                (includeSecurityDeposit
                                  ? getMonthlyPrice().securityDeposit.priceSAR
                                  : 0)
                              }
                              period="once"
                              size="lg"
                            />
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {/* Action Buttons */}
                  <div className="space-y-3 mb-6">
                    <Button
                      onClick={handleRentNow}
                      disabled={!selectedVariant || selectedVariant.stock <= 0}
                      className="w-full h-12 text-lg bg-purple-600 hover:bg-purple-700 text-white"
                    >
                      <ShoppingCart className="mr-2 h-5 w-5" />
                      RENT NOW
                    </Button>
                    <Button
                      onClick={handleAddToCart}
                      disabled={!selectedVariant || selectedVariant.stock <= 0}
                      variant="outline"
                      className="w-full h-12 text-lg border-purple-600 text-purple-600 hover:bg-purple-50"
                    >
                      Add To Cart
                    </Button>
                  </div>

                  {/* Security badges */}
                  <div className="flex items-center justify-between text-xs text-gray-500 mb-6 p-3 bg-gray-50 rounded-lg">
                    <div className="flex items-center gap-2">
                      <Shield className="h-4 w-4" />
                      <span>Guaranteed safe & secure checkout</span>
                    </div>
                    <span className="text-sm font-medium">
                      Powered by Stripe
                    </span>
                  </div>
                </div>
              </div>

              {/* Collapsible Sections */}
              <div className="mt-12 space-y-4">
                <Collapsible>
                  <CollapsibleTrigger className="flex items-center justify-between w-full p-4 bg-purple-50 rounded-lg hover:bg-purple-100 transition-colors">
                    <span className="text-lg font-semibold">
                      Refurbishment Guide
                    </span>
                    <ChevronDown className="h-5 w-5" />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="p-4 bg-white border border-purple-100 rounded-b-lg">
                    <div className="space-y-4 text-gray-700">
                      <p>
                        Our refurbishment process ensures every device meets the
                        highest quality standards:
                      </p>
                      <ul className="list-disc pl-5 space-y-2">
                        <li>Complete hardware diagnostics and testing</li>
                        <li>Professional cleaning and sanitization</li>
                        <li>
                          Battery health verification and replacement if needed
                        </li>
                        <li>Software restoration to factory settings</li>
                        <li>Quality assurance inspection</li>
                      </ul>
                    </div>
                  </CollapsibleContent>
                </Collapsible>

                <Collapsible>
                  <CollapsibleTrigger className="flex items-center justify-between w-full p-4 bg-purple-50 rounded-lg hover:bg-purple-100 transition-colors">
                    <span className="text-lg font-semibold">
                      Product Features
                    </span>
                    <ChevronDown className="h-5 w-5" />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="p-4 bg-white border border-purple-100 rounded-b-lg">
                    <div className="space-y-4 text-gray-700">
                      <p>{product.description}</p>
                      {selectedVariant && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="border-b pb-2">
                            <span className="font-medium text-gray-500">
                              Model
                            </span>
                            <p>{product.name}</p>
                          </div>
                          <div className="border-b pb-2">
                            <span className="font-medium text-gray-500">
                              Storage
                            </span>
                            <p>{selectedVariant.storage}</p>
                          </div>
                          <div className="border-b pb-2">
                            <span className="font-medium text-gray-500">
                              Color
                            </span>
                            <p>{selectedVariant.color}</p>
                          </div>
                          <div className="border-b pb-2">
                            <span className="font-medium text-gray-500">
                              Condition
                            </span>
                            <p className="capitalize">
                              {selectedVariant.condition}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              </div>

              {/* Related Products */}
              <div className="mt-12">
                <h2 className="text-2xl font-bold mb-6">Related products</h2>
                <div className="text-gray-500">
                  {/* Related Products Section */}
                  <RelatedProducts currentProductId={product.id} />
                </div>
              </div>
            </>
          )
        )}
        {/* Confirmation Dialog for Non-12-Month Duration */}
        <AlertDialog
          open={showConfirmDialog}
          onOpenChange={setShowConfirmDialog}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Promotion Will Not Apply</AlertDialogTitle>
              <AlertDialogDescription>
                The promotion code only applies to 12-month rentals. If you
                select {pendingDuration} months, the promotion discount will be
                removed and you will proceed without it.
                <br />
                <br />
                <strong>Are you sure you want to continue?</strong>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={cancelDurationChange}>
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction onClick={confirmDurationChange}>
                Yes, Continue Without Promotion
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </MainLayout>
  );
};

export default ProductDetails;
