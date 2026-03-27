import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link, useParams, useLocation } from "wouter";
import MainLayout from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useCart } from "@/context/CartContext";
import { apiRequest, queryClient } from "@/lib/queryClient";
import PriceDisplay from "@/components/PriceDisplay";
import ProductImage from "@/components/ProductImages";
import {
  Check,
  ShoppingCart,
  ArrowLeft,
  Package,
  AlertTriangle,
  Plus,
  Minus,
  Trash2,
  Loader2,
  Shield,
  Truck,
  RotateCcw,
  Headphones,
  ChevronDown,
  Heart,
  Share2,
  Star,
} from "lucide-react";

interface BundleItem {
  id: number;
  bundleId: number;
  productId: number;
  variantId?: number;
  quantity: number;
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

const BundleDetails = () => {
  const { id } = useParams();
  const { isAuthenticated } = useAuth();
  const { toast } = useToast();
  const [selectedDuration, setSelectedDuration] = useState("3");

  const [, setLocation] = useLocation();
  const { dispatch } = useCart();
  const [bundleItems, setBundleItems] = useState<BundleItem[]>([]);
  const [showAddProducts, setShowAddProducts] = useState(false);

  const {
    data: bundle,
    isLoading,
    error,
  } = useQuery<Bundle>({
    queryKey: ["bundle", id],
    queryFn: async () => {
      const response = await fetch(`/api/bundles/${id}`);
      if (!response.ok) {
        throw new Error("Bundle not found");
      }
      return response.json();
    },
  });

  const { data: products } = useQuery<Product[]>({
    queryKey: ["products"],
    queryFn: async () => {
      const response = await fetch("/api/products");
      if (!response.ok) {
        throw new Error("Failed to fetch products");
      }
      return response.json();
    },
    enabled: showAddProducts,
  });

  // Get related bundles (excluding current bundle)
  const { data: relatedBundles, isLoading: isLoadingRelated } = useQuery<
    Bundle[]
  >({
    queryKey: ["relatedBundles", id],
    queryFn: async () => {
      const response = await fetch("/api/bundles");
      if (!response.ok) {
        throw new Error("Failed to fetch related bundles");
      }
      const allBundles = await response.json();
      // Filter out current bundle and limit to 4 bundles
      return allBundles
        .filter((b: Bundle) => b.id !== parseInt(id!))
        .slice(0, 4);
    },
    enabled: !!id,
  });

  // Initialize bundle items when bundle data loads
  useEffect(() => {
    if (bundle?.items) {
      setBundleItems([...bundle.items]);
    }
  }, [bundle]);

  const updateBundleMutation = useMutation({
    mutationFn: async (updatedItems: BundleItem[]) => {
      const response = await apiRequest("PUT", `/api/admin/bundles/${id}`, {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...bundle,
          items: updatedItems.map((item) => ({
            productId: item.productId,
            variantId: item.variantId,
            quantity: item.quantity,
          })),
        }),
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bundle", id] });
      toast({
        title: "Success",
        description: "Bundle updated successfully",
      });
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to update bundle",
      });
    },
  });

  // Get bundle base price based on duration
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

  // Calculate total bundle price with item quantities
  const calculateTotalBundlePrice = () => {
    if (!bundle || !bundleItems.length)
      return { priceInCents: 0, priceAED: 0, priceSAR: 0 };

    const basePrice = getBundlePrice(bundle);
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

  const calculateProratedPrice = () => {
    const totalPrice = calculateTotalBundlePrice();
    const duration = parseInt(selectedDuration);
    const monthlyPrice = {
      priceInCents: Math.round(totalPrice.priceInCents),
      priceAED: Math.round(totalPrice.priceAED),
      priceSAR: Math.round(totalPrice.priceSAR),
    };

    const today = new Date();
    const daysInMonth = new Date(
      today.getFullYear(),
      today.getMonth() + 1,
      0,
    ).getDate();
    const remainingDays = daysInMonth - today.getDate();

    return {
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
  };

  const updateItemQuantity = (itemId: number, newQuantity: number) => {
    if (newQuantity <= 0) {
      removeItem(itemId);
      return;
    }

    const updatedItems = bundleItems.map((item) =>
      item.id === itemId ? { ...item, quantity: newQuantity } : item,
    );
    setBundleItems(updatedItems);
  };

  const removeItem = (itemId: number) => {
    const updatedItems = bundleItems.filter((item) => item.id !== itemId);
    setBundleItems(updatedItems);
  };

  const addProductToBundle = (product: Product) => {
    const existingItem = bundleItems.find(
      (item) => item.productId === product.id,
    );

    if (existingItem) {
      updateItemQuantity(existingItem.id, existingItem.quantity + 1);
    } else {
      const newItem: BundleItem = {
        id: Date.now(), // Temporary ID
        bundleId: bundle!.id,
        productId: product.id,
        quantity: 1,
        product: {
          id: product.id,
          name: product.name,
          description: product.description,
          imageUrl: product.imageUrl,
          sku: product.sku,
        },
      };
      setBundleItems([...bundleItems, newItem]);
    }

    toast({
      title: "Product Added",
      description: `${product.name} added to bundle`,
    });
  };

  const saveBundleChanges = () => {
    updateBundleMutation.mutate(bundleItems);
  };
  // Create detailed bundle name with products and quantities
  const productDetails = bundleItems
    .map((item) => `${item.product.name} x${item.quantity}`)
    .join(" - ");
  const bundleName = `Bundle: ${bundle?.name} - ${productDetails}`;
  const handleRentBundle = () => {
    if (!isAuthenticated) {
      toast({
        title: "Authentication Required",
        description:
          "Please login or complete registration to rent this bundle",
        variant: "destructive",
      });
      setTimeout(() => {
        setLocation("/login");
      }, 2000);
      return;
    }

    if (!bundle) {
      toast({
        title: "Error",
        description: "Bundle not found",
        variant: "destructive",
      });
      return;
    }

    const totalBundlePrice = calculateTotalBundlePrice();
    const monthlyPrice = {
      priceInCents: Math.round(totalBundlePrice.priceInCents),
      priceAED: Math.round(totalBundlePrice.priceAED),
      priceSAR: Math.round(totalBundlePrice.priceSAR),
    };

    dispatch({
      type: "ADD_ITEM",
      payload: {
        productId: bundle.id,
        variantId: 0, // Special ID for bundles
        name: bundleName,
        price: {
          monthlyPrice: monthlyPrice,
          proratedPrice: calculateProratedPrice(),
        },
        duration: parseInt(selectedDuration),
        quantity: 1,
        variant: {
          storage: "Bundle",
          color: "Bundle",
          condition: "new",
        },
        isBundle: true,
        bundleItems: bundleItems,
      },
    });
    setLocation("/checkout");
  };

  const handleAddToCart = () => {
    if (!isAuthenticated) {
      toast({
        title: "Authentication Required",
        description: "Please login to add items to cart",
        variant: "destructive",
      });
      return;
    }

    if (!bundle) {
      toast({
        title: "Error",
        description: "Bundle not found",
        variant: "destructive",
      });
      return;
    }

    const totalBundlePrice = calculateTotalBundlePrice();
    const monthlyPrice = {
      priceInCents: Math.round(totalBundlePrice.priceInCents),
      priceAED: Math.round(totalBundlePrice.priceAED),
      priceSAR: Math.round(totalBundlePrice.priceSAR),
    };

    // Calculate total device quantity in bundle
    const bundleItemQTY = bundleItems.reduce(
      (sum, item) => sum + (item.quantity || 1),
      0,
    );

    dispatch({
      type: "ADD_ITEM",
      payload: {
        productId: bundle.id,
        variantId: 0,
        name: bundleName,
        price: {
          monthlyPrice: monthlyPrice,
          proratedPrice: calculateProratedPrice(),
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
        bundleItems: bundleItems,
      },
    });

    toast({
      title: "Added to Cart",
      description: "Bundle has been added to your cart",
    });
  };

  // Related Bundles Component
  const RelatedBundles = ({ currentBundleId }: { currentBundleId: number }) => {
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

    if (!relatedBundles || relatedBundles.length === 0) {
      return null;
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {relatedBundles.map((relatedBundle) => (
          <Card
            key={relatedBundle.id}
            className="overflow-hidden hover:shadow-lg transition-shadow"
          >
            <div className="relative h-48 bg-gray-100">
              {relatedBundle.isFeatured && (
                <Badge className="absolute top-2 left-2 bg-yellow-500 text-white z-10">
                  <Star className="h-3 w-3 mr-1" />
                  Featured
                </Badge>
              )}
              {relatedBundle.discountValue > 0 && (
                <Badge className="absolute top-2 right-2 bg-red-500 text-white z-10">
                  Save {relatedBundle.discountValue}
                  {relatedBundle.discountType === "percentage" ? "%" : " AED"}
                </Badge>
              )}
              <img
                src={relatedBundle.imageUrl || "/api/placeholder/300/200"}
                alt={relatedBundle.name}
                className="w-full h-full object-cover"
              />
            </div>
            <CardContent className="p-4">
              <h4 className="font-semibold text-lg mb-2">
                {relatedBundle.name}
              </h4>
              <p className="text-gray-600 text-sm mb-3 line-clamp-2">
                {relatedBundle.items.length} products included
              </p>
              <div className="mb-3">
                <PriceDisplay
                  priceInCents={relatedBundle.price3Months}
                  priceAED={relatedBundle.price3MonthsAED}
                  priceSAR={relatedBundle.price3MonthsSAR}
                  period="month"
                  size="sm"
                />
              </div>
              <Link href={`/bundles/${relatedBundle.id}`}>
                <Button variant="outline" className="w-full">
                  View Bundle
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
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-md mx-auto bg-white rounded-lg shadow-md p-8 text-center">
            <AlertTriangle className="h-12 w-12 text-red-500 mx-auto mb-4" />
            <h2 className="text-2xl font-bold mb-4">Bundle Not Found</h2>
            <p className="text-gray-600 mb-6">
              The bundle you are looking for doesn't exist or has been removed.
            </p>
            <Link href="/bundles">
              <Button className="w-full">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Bundles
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
        <div className="mb-6 text-sm text-gray-600">
          <div className="flex items-center space-x-2">
            <Link href="/" className="hover:text-purple-600">
              Home
            </Link>
            <span>→</span>
            <Link href="/bundles" className="hover:text-purple-600">
              Bundles
            </Link>
            <span>→</span>
            <span className="text-gray-900">
              {isLoading ? "Loading..." : bundle?.name}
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
                      Loading bundle details...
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
          bundle && (
            <>
              {/* Bundle Title and Actions */}
              <div className="flex justify-between items-start mb-8">
                <div>
                  <h1 className="text-3xl font-bold text-gray-900 mb-2">
                    {bundle.name}
                  </h1>
                  <div className="flex items-center gap-2">
                    <Badge className="bg-blue-100 text-blue-700">
                      <Package className="h-3 w-3 mr-1" />
                      Bundle
                    </Badge>
                    {bundle.status === "active" ? (
                      <Badge className="bg-green-100 text-green-700">
                        Active
                      </Badge>
                    ) : (
                      <Badge variant="destructive">Inactive</Badge>
                    )}
                    {bundle.isFeatured && (
                      <Badge className="bg-yellow-100 text-yellow-700">
                        <Star className="h-3 w-3 mr-1" />
                        Featured
                      </Badge>
                    )}
                    {bundle.discountValue > 0 && (
                      <Badge className="bg-red-100 text-red-700">
                        Save {bundle.discountValue}
                        {bundle.discountType === "percentage" ? "%" : " AED"}
                      </Badge>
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
                {/* Bundle Images */}
                <div>
                  <div className="flex gap-4 mb-6">
                    <div className="flex-1 bg-gray-50 rounded-lg overflow-hidden">
                      <ProductImage
                        imageUrl={bundle.imageUrl || "/api/placeholder/600/400"}
                        alt={bundle.name}
                        className="w-full h-80 object-contain p-4"
                      />
                    </div>
                    <div className="flex-1 bg-gray-50 rounded-lg overflow-hidden">
                      <ProductImage
                        imageUrl={bundle.imageUrl || "/api/placeholder/600/400"}
                        alt={`${bundle.name} bundle`}
                        className="w-full h-80 object-contain p-4"
                      />
                    </div>
                    <div className="flex-1 bg-gray-50 rounded-lg overflow-hidden">
                      <ProductImage
                        imageUrl={bundle.imageUrl || "/api/placeholder/600/400"}
                        alt={`${bundle.name} contents`}
                        className="w-full h-80 object-contain p-4"
                      />
                    </div>
                  </div>

                  {/* Features Row */}
                  <div className="grid grid-cols-4 gap-4 py-6 border-t border-b border-gray-200">
                    <div className="flex flex-col items-center text-center">
                      <Shield className="h-6 w-6 text-purple-600 mb-2" />
                      <span className="text-sm text-gray-700">
                        No Deposit Required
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
                        Flexible Bundle
                      </span>
                    </div>
                    <div className="flex flex-col items-center text-center">
                      <Truck className="h-6 w-6 text-purple-600 mb-2" />
                      <span className="text-sm text-gray-700">
                        Free Delivery
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bundle Options and Purchase */}
                <div>
                  {/* Bundle Contents */}
                  <div className="mb-6">
                    <h3 className="text-lg font-semibold mb-3">
                      Bundle Contents:{" "}
                      <span className="font-normal">
                        {bundleItems.length} items
                      </span>
                    </h3>
                    <div className="space-y-3 max-h-60 overflow-y-auto bg-gray-50 rounded-lg p-4">
                      {bundleItems.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center space-x-3 p-3 bg-white rounded-lg shadow-sm"
                        >
                          <div className="flex-shrink-0">
                            <ProductImage
                              imageUrl={
                                item.product?.imageUrl ||
                                item.product?.imagePath ||
                                "/api/placeholder/60/60"
                              }
                              alt={item.product?.name || "Product"}
                              className="w-12 h-12 object-cover rounded"
                            />
                          </div>
                          <div className="flex-1">
                            <h4 className="font-medium">{item.product.name}</h4>
                            <p className="text-sm text-gray-600">
                              SKU: {item.product.sku}
                            </p>
                          </div>
                          <div className="text-sm font-medium text-purple-600">
                            {item.quantity}x
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Rental Period Selection */}
                  <div className="mb-6">
                    <h3 className="text-lg font-semibold mb-3">
                      Rental period:{" "}
                      <span className="font-normal">
                        {selectedDuration} months
                      </span>
                    </h3>
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        {
                          months: "3",
                          price: bundle.price3Months,
                          priceAED: bundle.price3MonthsAED,
                          priceSAR: bundle.price3MonthsSAR,
                        },
                        {
                          months: "6",
                          price: bundle.price6Months,
                          priceAED: bundle.price6MonthsAED,
                          priceSAR: bundle.price6MonthsSAR,
                        },
                        {
                          months: "12",
                          price: bundle.price12Months,
                          priceAED: bundle.price12MonthsAED,
                          priceSAR: bundle.price12MonthsSAR,
                        },
                      ].map(({ months, price, priceAED, priceSAR }) => (
                        <button
                          key={months}
                          onClick={() => setSelectedDuration(months)}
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
                              period="month"
                              size="sm"
                            />
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Bundle Management */}
                  <div className="mb-6">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-lg font-semibold">
                        Bundle Management
                      </h3>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setShowAddProducts(!showAddProducts)}
                        >
                          <Plus className="h-4 w-4 mr-1" />
                          Add Products
                        </Button>
                        <Button
                          size="sm"
                          onClick={saveBundleChanges}
                          disabled={updateBundleMutation.isPending}
                        >
                          {updateBundleMutation.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-1" />
                          ) : (
                            "Save Changes"
                          )}
                        </Button>
                      </div>
                    </div>

                    {/* Add Products Section */}
                    {showAddProducts && products && (
                      <Card className="mb-4">
                        <CardHeader>
                          <CardTitle className="text-base">
                            Add Products to Bundle
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-60 overflow-y-auto">
                            {products.map((product) => {
                              const isAlreadyAdded = bundleItems.some(
                                (item) => item.productId === product.id,
                              );
                              return (
                                <div
                                  key={product.id}
                                  className="flex items-center space-x-3 p-2 border rounded-lg hover:bg-gray-50"
                                >
                                  <ProductImage
                                    imageUrl={
                                      product.imageUrl ||
                                      "/api/placeholder/40/40"
                                    }
                                    alt={product.name}
                                    className="w-10 h-10 object-cover rounded"
                                  />
                                  <div className="flex-1">
                                    <p className="font-medium text-sm">
                                      {product.name}
                                    </p>
                                    <p className="text-xs text-gray-500">
                                      {product.sku}
                                    </p>
                                  </div>
                                  <Button
                                    variant={
                                      isAlreadyAdded ? "secondary" : "outline"
                                    }
                                    size="sm"
                                    onClick={() => addProductToBundle(product)}
                                    disabled={isAlreadyAdded}
                                  >
                                    {isAlreadyAdded ? "Added" : "Add"}
                                  </Button>
                                </div>
                              );
                            })}
                          </div>
                        </CardContent>
                      </Card>
                    )}

                    {/* Bundle Items Management */}
                    <div className="space-y-3 max-h-40 overflow-y-auto bg-gray-50 rounded-lg p-4">
                      {bundleItems.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center space-x-3 p-3 bg-white rounded-lg shadow-sm"
                        >
                          <div className="flex-shrink-0">
                            <ProductImage
                              imageUrl={
                                item.product?.imageUrl ||
                                item.product?.imagePath ||
                                "/api/placeholder/60/60"
                              }
                              alt={item.product?.name || "Product"}
                              className="w-12 h-12 object-cover rounded"
                            />
                          </div>
                          <div className="flex-1">
                            <h4 className="font-medium">{item.product.name}</h4>
                            <p className="text-sm text-gray-600">
                              SKU: {item.product.sku}
                            </p>
                          </div>
                          <div className="flex items-center space-x-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                updateItemQuantity(item.id, item.quantity - 1)
                              }
                            >
                              <Minus className="h-3 w-3" />
                            </Button>
                            <Input
                              type="number"
                              value={item.quantity}
                              onChange={(e) =>
                                updateItemQuantity(
                                  item.id,
                                  parseInt(e.target.value) || 1,
                                )
                              }
                              className="w-16 text-center"
                              min="1"
                            />
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                updateItemQuantity(item.id, item.quantity + 1)
                              }
                            >
                              <Plus className="h-3 w-3" />
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => removeItem(item.id)}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Price Summary */}
                  <Card className="mb-6">
                    <CardContent className="p-4">
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-gray-600">
                          First Month (Prorated):
                        </span>
                        <span className="font-semibold">
                          <PriceDisplay
                            priceInCents={calculateProratedPrice().priceInCents}
                            priceAED={calculateProratedPrice().priceAED}
                            priceSAR={calculateProratedPrice().priceSAR}
                            period="once"
                          />
                        </span>
                      </div>
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-gray-600">Monthly Payment:</span>
                        <span className="font-semibold">
                          <PriceDisplay
                            priceInCents={
                              calculateTotalBundlePrice().priceInCents
                            }
                            priceAED={
                              calculateTotalBundlePrice().priceAED
                            }
                            priceSAR={
                              calculateTotalBundlePrice().priceSAR
                            }
                            period="month"
                          />
                        </span>
                      </div>
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-gray-600">Duration:</span>
                        <span>{selectedDuration} months</span>
                      </div>
                      <div className="flex justify-between items-center pt-2 border-t">
                        <span className="font-semibold">Total Due Today:</span>
                        <span className="font-bold text-lg">
                          <PriceDisplay
                            priceInCents={calculateProratedPrice().priceInCents}
                            priceAED={calculateProratedPrice().priceAED}
                            priceSAR={calculateProratedPrice().priceSAR}
                            period="once"
                            size="lg"
                          />
                        </span>
                      </div>
                      {bundle.discountValue > 0 && (
                        <div className="text-sm text-green-600 font-medium mt-2 text-center">
                          You save {bundle.discountValue}
                          {bundle.discountType === "percentage"
                            ? "%"
                            : " AED"}{" "}
                          with this bundle!
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Action Buttons */}
                  <div className="space-y-3 mb-6">
                    <Button
                      onClick={handleRentBundle}
                      className="w-full h-12 text-lg bg-purple-600 hover:bg-purple-700 text-white"
                    >
                      <ShoppingCart className="mr-2 h-5 w-5" />
                      RENT BUNDLE NOW
                    </Button>
                    <Button
                      onClick={handleAddToCart}
                      variant="outline"
                      className="w-full h-12 text-lg border-purple-600 text-purple-600 hover:bg-purple-50"
                    >
                      Add to Cart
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
                      Bundle Description
                    </span>
                    <ChevronDown className="h-5 w-5" />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="p-4 bg-white border border-purple-100 rounded-b-lg">
                    <div
                      className="space-y-4 text-gray-700"
                      dangerouslySetInnerHTML={{ __html: bundle.description }}
                    />
                  </CollapsibleContent>
                </Collapsible>
              </div>

              {/* Related Bundles */}
              <div className="mt-12">
                <h2 className="text-2xl font-bold mb-6">Related bundles</h2>
                <RelatedBundles currentBundleId={bundle.id} />
              </div>
            </>
          )
        )}
      </div>
    </MainLayout>
  );
};

export default BundleDetails;