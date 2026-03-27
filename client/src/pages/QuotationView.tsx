import { useState, useEffect } from "react";
import mixpanel from "mixpanel-browser";
import { useRoute, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import MainLayout from "@/components/layout/MainLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useCart } from "@/context/CartContext";
import PriceDisplay from "@/components/PriceDisplay";
import { useCurrency } from "@/hooks/useCurrency";
import { useAuth } from "@/hooks/useAuth";
import { ShoppingCart, Calendar, User, FileText, AlertCircle } from "lucide-react";
import ProductImage from "@/components/ProductImages";

interface QuotationItem {
  productId: number;
  productName: string;
  variantId?: number;
  variantName?: string;
  quantity: number;
  duration: number;
  customPrice: number;
  notes?: string;
  product?: {
    imageUrl: string;
  };
}

interface Quotation {
  id: number;
  title: string;
  description?: string;
  currency: string;
  status: 'draft' | 'active' | 'expired' | 'completed';
  validUntil?: string;
  items: QuotationItem[];
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  totalWithTax: number;
  customerEmail?: string;
  customerName?: string;
  notes?: string;
  createdAt: string;
  createdByName?: string;
}

const QuotationView = () => {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [match, params] = useRoute("/quotation/:id");
  const quotationId = params?.id ? parseInt(params.id) : null;
  const { dispatch: cartDispatch } = useCart();
  const { setCurrency } = useCurrency();
  const { isAuthenticated } = useAuth();
  const [productsData, setProductsData] = useState<{[key: number]: {imageUrl: string, variants?: Array<{id: number, storage?: string, condition?: string, color?: string}>}}>({});

  // Fetch quotation data
  const { data: quotation, isLoading, error } = useQuery<Quotation>({
    queryKey: [`/api/quotations/${quotationId}`],
    enabled: !!quotationId,
    queryFn: async () => {
      try {
        // Try public access first (without authentication)
        const response = await fetch(`/api/quotations/${quotationId}`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        });
        
        if (!response.ok) {
          if (response.status === 404) {
            throw new Error("Quotation not found.");
          }
          if (response.status === 410) {
            throw new Error("Quotation has expired.");
          }
          if (response.status === 403) {
            throw new Error("This quotation is assigned to a different customer.");
          }
          throw new Error(`Failed to fetch quotation: ${response.status}`);
        }
        
        const data = await response.json();
        return data as Quotation;
      } catch (error) {
        console.error("Error fetching quotation:", error);
        throw error;
      }
    },
    retry: (failureCount, error) => {
      // Don't retry on client errors (4xx)
      if (error?.message?.includes("not found") || 
          error?.message?.includes("expired") || 
          error?.message?.includes("different customer")) {
        return false;
      }
      return failureCount < 3;
    },
  });

  // Scroll to top when quotation loads
  useEffect(() => {
    if (quotation) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      mixpanel.track('Quotation Viewed', {
        quotation_id: quotation.id,
        quotation_title: quotation.title,
        status: quotation.status,
        item_count: quotation.items?.length ?? 0,
        total_amount: quotation.totalAmount,
        currency: quotation.currency,
      });
    }
  }, [quotation]);

  // Fetch product images when quotation loads
  useEffect(() => {
    const fetchProductImages = async () => {
      if (!quotation?.items) return;
      
      const productIds = [...new Set(quotation.items.map(item => item.productId))];
      const productPromises = productIds.map(async (productId) => {
        try {
          // Use direct fetch without authentication for public product access
          const response = await fetch(`/api/products/${productId}`, {
            method: "GET",
            headers: {
              "Content-Type": "application/json",
            },
          });
          if (response.ok) {
            const product = await response.json();
            return { id: productId, imageUrl: product.imageUrl, variants: product.variants || [] };
          }
        } catch (error) {
          console.error(`Error fetching product ${productId}:`, error);
        }
        return null;
      });

      const results = await Promise.all(productPromises);
      const productsMap = results.reduce((acc, result) => {
        if (result) {
          acc[result.id] = { imageUrl: result.imageUrl, variants: result.variants || [] };
        }
        return acc;
      }, {} as {[key: number]: {imageUrl: string, variants?: Array<{id: number, storage?: string, condition?: string, color?: string}>}});
      
      setProductsData(productsMap);
    };

    fetchProductImages();
  }, [quotation]);

  // Set currency when quotation loads
  useEffect(() => {
    if (quotation?.currency) {
      setCurrency(quotation.currency as "USD" | "AED" | "SAR");
    }
  }, [quotation, setCurrency]);

  const getStatusBadge = (status: string) => {
    const statusColors = {
      draft: "bg-gray-100 text-gray-800",
      active: "bg-green-100 text-green-800",
      expired: "bg-red-100 text-red-800",
      completed: "bg-blue-100 text-blue-800",
    };

    return (
      <Badge className={statusColors[status as keyof typeof statusColors]}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </Badge>
    );
  };

  const isExpired = quotation?.validUntil && new Date() > new Date(quotation.validUntil);
  const canCheckout = quotation?.status === 'active' && !isExpired;

  const handleCheckout = () => {
    if (!quotation || !canCheckout) {
      toast({
        title: 'Cannot proceed to checkout',
        description: 'This quotation is not available for checkout.',
        variant: 'destructive',
      });
      return;
    }

    // Check if user is authenticated
    if (!isAuthenticated) {
      // Redirect to login with current quotation URL as redirect
      setLocation(`/login?redirect=/quotation/${quotation.id}`);
      return;
    }

    // If quotation has customer email, validate logged-in user's email
    if (quotation.customerEmail) {
      // Get current user from auth context (you'll need to add user data to auth context)
      // For now, we'll fetch it
      const validateUserEmail = async () => {
        try {
          const response = await apiRequest("GET", "/api/user/profile");
          if (response.ok) {
            const userData = await response.json();
            if (userData.email.toLowerCase() !== quotation.customerEmail.toLowerCase()) {
              toast({
                title: 'Access Denied',
                description: 'This quotation is assigned to a different customer email.',
                variant: 'destructive',
              });
              return;
            }
            // If validation passes, proceed with checkout
            proceedToCheckout();
          }
        } catch (error) {
          toast({
            title: 'Error',
            description: 'Failed to validate user access.',
            variant: 'destructive',
          });
        }
      };
      
      validateUserEmail();
      return;
    }

    // If no customer email assigned, proceed directly
    proceedToCheckout();
  };

  const proceedToCheckout = () => {
    mixpanel.track('Quotation Checkout Started', {
      quotation_id: quotation.id,
      quotation_title: quotation.title,
      item_count: quotation.items?.length ?? 0,
      total_amount: quotation.totalAmount,
      currency: quotation.currency,
    });
    // Clear current cart
    cartDispatch({ type: 'CLEAR_CART' });

    // Add all quotation items to cart
    quotation.items.forEach((item) => {
      // Create price structure based on quotation currency and prorated values
      const currentDate = new Date();
      const daysInMonth = new Date(
        currentDate.getFullYear(),
        currentDate.getMonth() + 1,
        0,
      ).getDate();
      const remainingDays = daysInMonth - currentDate.getDate() + 1;
      const monthlyPrice = item.customPrice;
      const proratedFirstMonthPrice = (monthlyPrice * remainingDays) / daysInMonth;

      // Calculate total monthly amount (quantity × monthly price)
      const totalMonthlyPrice = monthlyPrice * item.quantity;
      const totalProratedFirstMonthPrice = proratedFirstMonthPrice * item.quantity;

      const securityDepositForItem = totalMonthlyPrice;

      const cartItem = {
        productId: item.productId,
        variantId: item.variantId ?? 0,
        name: item.productName,
        imageUrl: productsData[item.productId]?.imageUrl || '',
        duration: item.duration,
        quantity: item.quantity,
        includeSecurityDeposit: true,
        securityDepositAmount: quotation.currency === 'USD' ? securityDepositForItem * 100 : securityDepositForItem,
        variant: (() => {
          if (item.variantName) {
            const parts = item.variantName.split(' | ');
            return {
              id: item.variantId ?? 0,
              storage: parts[0] || '',
              condition: parts[1] || '',
              color: parts[2] || '',
            };
          }
          if (item.variantId) {
            const foundVariant = productsData[item.productId]?.variants?.find(
              (v: any) => v.id === item.variantId
            );
            if (foundVariant) {
              return {
                id: item.variantId,
                storage: foundVariant.storage || '',
                condition: foundVariant.condition || '',
                color: foundVariant.color || '',
              };
            }
          }
          return undefined;
        })(),
        price: {
          monthlyPrice: {
            priceInCents: quotation.currency === 'USD' ? totalMonthlyPrice * 100 : 0,
            priceAED: quotation.currency === 'AED' ? totalMonthlyPrice : 0,
            priceSAR: quotation.currency === 'SAR' ? totalMonthlyPrice : 0,
          },
          proratedPrice: {
            priceInCents: quotation.currency === 'USD' ? totalProratedFirstMonthPrice * 100 : 0,
            priceAED: quotation.currency === 'AED' ? totalProratedFirstMonthPrice : 0,
            priceSAR: quotation.currency === 'SAR' ? totalProratedFirstMonthPrice : 0,
          },
        },
      };

      cartDispatch({
        type: 'ADD_ITEM',
        payload: cartItem
      });
    });

    toast({
      title: 'Items added to cart',
      description: `${quotation.items.length} item(s) added to your cart from quotation.`,
    });

    // Navigate to checkout
    setLocation('/checkout');
  };

  const calculateTotal = () => {
    const currentDate = new Date();
    const daysInMonth = new Date(
      currentDate.getFullYear(),
      currentDate.getMonth() + 1,
      0,
    ).getDate();
    const remainingDays = daysInMonth - currentDate.getDate() + 1;

    const subtotal = quotation.items.reduce((sum, item) => {
      const monthlyTotal = item.customPrice * item.quantity;
      return sum + monthlyTotal;
    }, 0);

    const proratedSubtotal = quotation.items.reduce((sum, item) => {
      const proratedPrice = (item.customPrice * remainingDays) / daysInMonth;
      return sum + proratedPrice * item.quantity;
    }, 0);

    const taxAmount = subtotal * quotation.taxRate;
    const proratedTax = proratedSubtotal * quotation.taxRate;
    return {
      subtotal: subtotal.toFixed(2),
      tax: taxAmount.toFixed(2),
      total: (subtotal + taxAmount).toFixed(2),
      proratedSubtotal: proratedSubtotal.toFixed(2),
      proratedTax: proratedTax.toFixed(2),
      proratedTotal: (proratedSubtotal + proratedTax).toFixed(2),
    };
  };

  if (isLoading) {
    return (
      <MainLayout>
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-4xl mx-auto">
            <Card>
              <CardContent className="p-6">
                <div className="animate-pulse space-y-4">
                  <div className="h-6 bg-gray-200 rounded w-1/3"></div>
                  <div className="h-4 bg-gray-200 rounded w-1/2"></div>
                  <div className="h-32 bg-gray-200 rounded"></div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </MainLayout>
    );
  }

  if (error || (!isLoading && !quotation)) {
    const isExpiredError = error?.message?.includes("expired");
    const isCustomerError = error?.message?.includes("different customer");
    const isNotFoundError = error?.message?.includes("not found");
    
    let errorTitle = "Quotation Not Found";
    let errorMessage = "The quotation you're looking for doesn't exist or is no longer available.";
    
    if (isExpiredError) {
      errorTitle = "Quotation Expired";
      errorMessage = "This quotation has expired and is no longer valid.";
    } else if (isCustomerError) {
      errorTitle = "Access Restricted";
      errorMessage = "This quotation is assigned to a specific customer.";
    } else if (isNotFoundError) {
      errorTitle = "Quotation Not Found";
      errorMessage = "The quotation you're looking for doesn't exist.";
    }
    
    return (
      <MainLayout>
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-4xl mx-auto">
            <Card>
              <CardContent className="p-6 text-center">
                <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
                <h2 className="text-xl font-semibold mb-2">{errorTitle}</h2>
                <p className="text-gray-600 mb-4">{errorMessage}</p>
                {error && (
                  <p className="text-sm text-gray-500 mb-4">
                    Error: {error.message}
                  </p>
                )}
                <div className="flex gap-2 justify-center">
                  <Button variant="outline" onClick={() => setLocation('/')}>
                    Go Home
                  </Button>
                  <Button variant="outline" onClick={() => setLocation('/contact')}>
                    Contact Us
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Header */}
          <Card>
            <CardHeader>
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle className="text-2xl">{quotation.title}</CardTitle>
                  <p className="text-gray-600 mt-2">Quotation #{quotation.id}</p>
                  {quotation.customerName && (
                    <p className="text-sm text-blue-600 mt-1">
                      Prepared for: {quotation.customerName}
                      {quotation.customerEmail && ` (${quotation.customerEmail})`}
                    </p>
                  )}
                </div>
                {getStatusBadge(quotation.status)}
              </div>
              {quotation.description && (
                <p className="text-gray-600 mt-4">{quotation.description}</p>
              )}
            </CardHeader>
          </Card>

          {/* Quotation Info */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center space-x-2">
                  <Calendar className="h-5 w-5 text-gray-400" />
                  <div>
                    <p className="text-sm text-gray-500">Valid Until</p>
                    <p className="font-medium">
                      {quotation.validUntil
                        ? new Date(quotation.validUntil).toLocaleDateString()
                        : 'No expiry'
                      }
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center space-x-2">
                  <User className="h-5 w-5 text-gray-400" />
                  <div>
                    <p className="text-sm text-gray-500">Prepared By</p>
                    <p className="font-medium">
                      {quotation.createdByName || 'Admin'}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center space-x-2">
                  <FileText className="h-5 w-5 text-gray-400" />
                  <div>
                    <p className="text-sm text-gray-500">Currency</p>
                    <p className="font-medium">{quotation.currency}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Expiry Warning */}
          {isExpired && (
            <Card className="border-red-200 bg-red-50">
              <CardContent className="p-4">
                <div className="flex items-center space-x-2 text-red-800">
                  <AlertCircle className="h-5 w-5" />
                  <p className="font-medium">This quotation has expired</p>
                </div>
                <p className="text-red-600 text-sm mt-1">
                  This quotation expired on {new Date(quotation.validUntil!).toLocaleDateString()}.
                  Please contact us for an updated quotation.
                </p>
              </CardContent>
            </Card>
          )}

          {/* Items */}
          <Card>
            <CardHeader>
              <CardTitle>Quoted Items</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {quotation.items.map((item, index) => (
                  <div key={index} className="flex gap-4 pb-4 border-b last:border-b-0">
                    <div className="w-20 h-20 rounded-lg overflow-hidden bg-gray-100 flex-shrink-0">
                      <ProductImage
                        imageUrl={productsData[item.productId]?.imageUrl}
                        alt={item.productName}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1">
                      <div className="font-medium">{item.productName}</div>
                      {item.variantName && (
                        <div className="text-sm text-gray-500">{item.variantName}</div>
                      )}
                      {item.notes && (
                        <div className="text-xs text-gray-400 mt-1">{item.notes}</div>
                      )}
                        <div className="mt-2 space-y-3 md:space-y-0 md:grid md:grid-cols-4 md:gap-4 text-sm">
                        <div>
                          <span className="text-gray-500">Quantity:</span>
                          <div className="font-medium">{item.quantity}</div>
                        </div>
                        <div>
                          <span className="text-gray-500">Duration:</span>
                          <div className="font-medium">{item.duration} mo</div>
                        </div>
                        <div>
                          <span className="text-gray-500">Monthly Price:</span>
                          <div className="font-medium">
                            <PriceDisplay
                              priceInCents={quotation.currency === 'USD' ? item.customPrice : 0}
                              priceAED={quotation.currency === 'AED' ? item.customPrice : 0}
                              priceSAR={quotation.currency === 'SAR' ? item.customPrice : 0}
                              period="month"
                            />
                          </div>
                        </div>
                        <div>
                          <span className="text-gray-500">Total:</span>
                          <div className="font-medium">
                            <PriceDisplay
                              priceInCents={quotation.currency === 'USD' ? (item.customPrice * item.quantity * 100) : 0}
                              priceAED={quotation.currency === 'AED' ? (item.customPrice * item.quantity) : 0}
                              priceSAR={quotation.currency === 'SAR' ? (item.customPrice * item.quantity) : 0}
                              period="month"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Items Table - Responsive view */}
          <Card className="lg:block">
            <CardHeader>
              <CardTitle>Quoted Items (Table View)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-[200px]">Product</TableHead>
                    <TableHead className="min-w-[80px]">Qty</TableHead>
                    <TableHead className="min-w-[90px]">Duration</TableHead>
                    <TableHead className="min-w-[120px]">Monthly Price</TableHead>
                    <TableHead className="min-w-[120px]">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {quotation.items.map((item, index) => (
                    <TableRow key={index}>
                      <TableCell>
                        <div className="flex gap-3 items-center">
                          <div className="w-12 h-12 rounded-lg overflow-hidden bg-gray-100 flex-shrink-0">
                            <ProductImage
                              imageUrl={productsData[item.productId]?.imageUrl}
                              alt={item.productName}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div>
                            <div className="font-medium">{item.productName}</div>
                            {item.variantName && (
                              <div className="text-sm text-gray-500">{item.variantName}</div>
                            )}
                            {item.notes && (
                              <div className="text-xs text-gray-400 mt-1">{item.notes}</div>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>{item.quantity}</TableCell>
                      <TableCell>{item.duration} months</TableCell>
                      <TableCell>
                        <PriceDisplay
                          priceInCents={quotation.currency === 'USD' ? item.customPrice * 100 : 0}
                          priceAED={quotation.currency === 'AED' ? item.customPrice : 0}
                          priceSAR={quotation.currency === 'SAR' ? item.customPrice : 0}
                          period="month"
                        />
                      </TableCell>
                      <TableCell>
                        <PriceDisplay
                          priceInCents={quotation.currency === 'USD' ? (item.customPrice * item.quantity) * 100 : (item.customPrice * item.quantity)}
                          priceAED={quotation.currency === 'AED' ? (item.customPrice * item.quantity) : 0}
                          priceSAR={quotation.currency === 'SAR' ? (item.customPrice * item.quantity) : 0}
                          period="month"
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              </div>
            </CardContent>
          </Card>

          {/* Total */}
          <Card>
            <CardContent className="p-6">
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <PriceDisplay
                    priceInCents={quotation.currency === 'USD' ? parseFloat(calculateTotal().subtotal) * 100 : 0}
                    priceAED={quotation.currency === 'AED' ? parseFloat(calculateTotal().subtotal) : 0}
                    priceSAR={quotation.currency === 'SAR' ? parseFloat(calculateTotal().subtotal) : 0}
                    period="month"
                  />
                </div>
                <div className="flex justify-between">
                  <span>Tax ({(quotation.taxRate * 100).toFixed(1)}%):</span>
                  <PriceDisplay
                    priceInCents={quotation.currency === 'USD' ? parseFloat(calculateTotal().tax) * 100 : 0}
                    priceAED={quotation.currency === 'AED' ? parseFloat(calculateTotal().tax) : 0}
                    priceSAR={quotation.currency === 'SAR' ? parseFloat(calculateTotal().tax) : 0}
                    period="month"
                  />
                </div>
                <div className="flex justify-between font-semibold text-lg border-t pt-2">
                  <span>Total Monthly Amount:</span>
                  <PriceDisplay
                    priceInCents={quotation.currency === 'USD' ? parseFloat(calculateTotal().total) * 100 : 0}
                    priceAED={quotation.currency === 'AED' ? parseFloat(calculateTotal().total) : 0}
                    priceSAR={quotation.currency === 'SAR' ? parseFloat(calculateTotal().total) : 0}
                    period="month"
                  />
                </div>
                <div className="flex justify-between items-center bg-amber-50 -mx-6 px-6 py-3 mt-3 border-t">
                  <div>
                    <span className="font-semibold text-gray-900 text-sm">Security Deposit</span>
                    <p className="text-xs text-gray-400">Refundable · Equal to 1 month's rental</p>
                  </div>
                  <PriceDisplay
                    priceInCents={quotation.currency === 'USD' ? parseFloat(calculateTotal().subtotal) * 100 : 0}
                    priceAED={quotation.currency === 'AED' ? parseFloat(calculateTotal().subtotal) : 0}
                    priceSAR={quotation.currency === 'SAR' ? parseFloat(calculateTotal().subtotal) : 0}
                    period="once"
                  />
                </div>
                <div className="flex justify-between items-center bg-purple-50 -mx-6 px-6 py-3 border-t">
                  <span className="font-bold text-gray-900">Due Today</span>
                  <span className="text-xl font-bold text-purple-600">
                    <PriceDisplay
                      priceInCents={quotation.currency === 'USD' ? (parseFloat(calculateTotal().proratedTotal) + parseFloat(calculateTotal().subtotal)) * 100 : 0}
                      priceAED={quotation.currency === 'AED' ? (parseFloat(calculateTotal().proratedTotal) + parseFloat(calculateTotal().subtotal)) : 0}
                      priceSAR={quotation.currency === 'SAR' ? (parseFloat(calculateTotal().proratedTotal) + parseFloat(calculateTotal().subtotal)) : 0}
                      period="once"
                    />
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Additional Notes */}
          {quotation.notes && (
            <Card>
              <CardHeader>
                <CardTitle>Additional Notes</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-gray-600 whitespace-pre-wrap">{quotation.notes}</p>
              </CardContent>
            </Card>
          )}

          {/* Action Button */}
          <div className="flex justify-center">
            <Button
              size="lg"
              onClick={handleCheckout}
              disabled={!canCheckout}
              className="px-8 py-3"
            >
              <ShoppingCart className="h-5 w-5 mr-2" />
              {!canCheckout ? 
                (isExpired ? 'Quotation Expired' : 'Not Available') :
                (!isAuthenticated ? 'Login to Checkout' : 'Proceed to Checkout')
              }
            </Button>
          </div>

          {!canCheckout && quotation.status !== 'active' && (
            <p className="text-center text-gray-500 text-sm">
              This quotation is currently {quotation.status} and not available for checkout.
            </p>
          )}
        </div>
      </div>
    </MainLayout>
  );
};

export default QuotationView;