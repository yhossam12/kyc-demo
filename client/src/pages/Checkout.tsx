import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useCurrency } from "@/hooks/useCurrency";
import MainLayout from "@/components/layout/MainLayout";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Wallet, CheckCircle, Building2, CreditCard, Shield, Zap, BadgeCheck } from "lucide-react";
import {
  useCart,
  TAX_RATES,
  calculateProratedPrice,
  calculateMonthlyPrice,
  calculateTax,
  calculateTotalDueToday,
} from "@/context/CartContext";
import { useAuth } from "@/hooks/useAuth";
import { stripePromise } from "@/lib/stripe";
import PriceDisplay from "@/components/PriceDisplay";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";
import { Elements } from "@stripe/react-stripe-js";
import { StripePaymentForm } from "@/components/StripePaymentForm";
import mixpanel from "mixpanel-browser";
const Checkout = () => {
  const [paymentMethod, setPaymentMethod] = useState("stripe"); // Will be updated to direct_debit for AED in useEffect
  const [loading, setLoading] = useState(false);
  const [useWallet, setUseWallet] = useState(false);
  const [billingDetails, setBillingDetails] = useState({
    fullName: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    country: "",
  });
  const [isCodEnabled, setIsCodEnabled] = useState(false); // State for COD payment toggle
  const { state: cart, dispatch: cartDispatch } = useCart();
  const { isAuthenticated, token } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  // Redirect if not authenticated
  const [existingCurrency, setExistingCurrency] = useState<string | null>(null);
  const [walletBalance, setWalletBalance] = useState<{
    USD: number;
    AED: number;
    SAR: number;
  }>({ USD: 0, AED: 0, SAR: 0 });
  const [promotionBalance, setPromotionBalance] = useState<{
    USD: number;
    AED: number;
    SAR: number;
  }>({ USD: 0, AED: 0, SAR: 0 });
  const { currency: selectedCurrency } = useCurrency();
  const isDirectDebitAvailable = selectedCurrency?.toLowerCase() === "aed";

  // Set default payment method to direct_debit for AED orders
  useEffect(() => {
    if (isDirectDebitAvailable) {
      setPaymentMethod("direct_debit");
    } else {
      setPaymentMethod("stripe");
    }
  }, [isDirectDebitAvailable]);

  const REQUIRED_DOC_TYPES = ["id_card_front", "id_card_back", "trade_license"];
  const REQUIRED_DOC_LABELS: Record<string, string> = {
    id_card_front: "ID Card (Front)",
    id_card_back: "ID Card (Back)",
    trade_license: "Trade License",
  };

  const { data: userDocuments = [] } = useQuery({
    queryKey: ["/api/documents/user"],
    queryFn: async () => {
      const res = await apiRequest("GET", "/api/documents/user");
      if (!res.ok) return [];
      return res.json();
    },
    enabled: isAuthenticated,
  });

  const missingDocs = REQUIRED_DOC_TYPES.filter(
    (docType) =>
      !userDocuments.some(
        (doc: any) => doc.documentType === docType && doc.status === "approved"
      )
  );
  const documentsApproved = missingDocs.length === 0;

  useEffect(() => {
    if (!isAuthenticated) {
      setLocation(
        `/login?redirect=${encodeURIComponent(window.location.pathname)}`,
      );
      return;
    }
    // Track checkout page view
    mixpanel.track('Checkout Page View', {
      items_count: cart.items.length,
      currency: selectedCurrency,
      total_items: cart.items.reduce((sum, item) => sum + (item.quantity || 1), 0)
    });
    // Fetch user data and populate form
    const fetchUserData = async () => {
      try {
        // Fetch user profile
        try {
          const profileResponse = await apiRequest("GET", "/api/user/profile");
          if (profileResponse.ok) {
            const contentType = profileResponse.headers.get("content-type");
            if (contentType && contentType.includes("application/json")) {
              const profileData = await profileResponse.json();
              setBillingDetails((prev) => ({
                ...prev,
                fullName: profileData.name || "",
                email: profileData.email || "",
                phone: profileData.mobileNumber || "",
              }));
              // Store wallet balance
              setWalletBalance({
                USD: profileData.walletBalance || 0,
                AED: profileData.walletBalanceAED || 0,
                SAR: profileData.walletBalanceSAR || 0,
              });
              // Store promotion balance (informational only, applied to invoices)
              setPromotionBalance({
                USD: profileData.promotionBalance || 0,
                AED: profileData.promotionBalanceAED || 0,
                SAR: profileData.promotionBalanceSAR || 0,
              });
            }
          }
        } catch (profileError) {
          console.error("Error fetching profile:", profileError);
        }

        // Fetch billing address
        try {
          const billingResponse = await apiRequest(
            "GET",
            "/api/user/billing-address",
          );
          if (billingResponse.ok) {
            const contentType = billingResponse.headers.get("content-type");
            if (contentType && contentType.includes("application/json")) {
              const billingData = await billingResponse.json();
              if (billingData) {
                setBillingDetails((prev) => ({
                  ...prev,
                  fullName: billingData.fullName || prev.fullName,
                  phone: billingData.mobileNumber || prev.phone,
                  address: billingData.address || "",
                  city: billingData.city || "",
                  country: billingData.country || "",
                }));
              }
            }
          }
        } catch (billingError) {
          console.error("Error fetching billing address:", billingError);
        }

        // Check existing subscription currency
        try {
          const subscriptionResponse = await apiRequest(
            "GET",
            "/api/subscription",
          );
          if (subscriptionResponse.ok) {
            const contentType =
              subscriptionResponse.headers.get("content-type");
            if (contentType && contentType.includes("application/json")) {
              const subscriptionData = await subscriptionResponse.json();
              if (subscriptionData?.currency) {
                setExistingCurrency(subscriptionData.currency.toLowerCase());
              }
            }
          }
        } catch (subscriptionError) {
          console.error("Error fetching subscription:", subscriptionError);
        }
        // Fetch COD payment status
        try {
          const codStatusResponse = await apiRequest(
            "GET",
            "/api/settings/cod",
          );
          if (codStatusResponse.ok) {
            const codStatusData = await codStatusResponse.json();
            setIsCodEnabled(codStatusData.isCodEnabled);
          }
        } catch (codError) {
          console.error("Error fetching COD status:", codError);
        }
      } catch (error) {
        console.error("Error fetching user data:", error);
      }
    };

    fetchUserData();
  }, [isAuthenticated, setLocation]);

  // Show warning if currencies don't match
  useEffect(() => {
    if (
      existingCurrency &&
      selectedCurrency &&
      existingCurrency !== selectedCurrency.toLowerCase()
    ) {
      toast({
        variant: "destructive",
        title: "Currency Mismatch",
        description: `You have an existing subscription in ${existingCurrency.toUpperCase()}. Please switch to ${existingCurrency.toUpperCase()} to continue.`,
        duration: 5000,
      });
    }
  }, [existingCurrency, selectedCurrency]);

  // COD Order Mutation
  const codMutation = useMutation({
    mutationFn: async () => {
      if (!isAuthenticated || !token) {
        throw new Error("Authentication required");
      }
      // Check if there's a valid promotion
      const promotionCode = localStorage.getItem("promotionCode");
      // Use configured apiRequest utility that handles auth
      const response = await apiRequest("POST", "/api/orders/cod", {
        items: cart.items,
        billingDetails,
        currency: selectedCurrency,
        promotionCode: promotionCode || undefined,
        useWallet: useWallet,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to create COD order");
      }

      return response.json();
    },
    onSuccess: (data) => {
      const promotionCode = localStorage.getItem("promotionCode");
      // Track successful COD order
      mixpanel.track('Order Completed', {
        payment_method: 'cod',
        currency: selectedCurrency,
        items_count: cart.items.length,
        total_amount: cart.items.reduce((sum, item) => 
          sum + (selectedCurrency === "AED" ? item.price.proratedPrice.priceAED : 
                 selectedCurrency === "SAR" ? item.price.proratedPrice.priceSAR : 
                 item.price.proratedPrice.priceInCents), 0),
        order_ids: data.orders?.map((o: any) => o.id).join(','),
        promotion_code: promotionCode || null,
        wallet_used: useWallet
      });
      toast({
        title: "Order Placed Successfully",
        description: promotionCode
          ? "Your order has been placed successfully! Promotion rewards added to your wallet."
          : data.message || "Your order has been placed successfully",
      });
      // Clear promotion code after successful order
      if (promotionCode) {
        localStorage.removeItem("promotionCode");
      }
      cartDispatch({ type: "CLEAR_CART" });
      // Store order information for rental agreement
      if (data.orders && data.orders.length > 0) {
        // Use the first order ID for rental agreement
        const firstOrderId = data.orders[0].id;
        localStorage.setItem("recentOrderId", firstOrderId.toString());
        // Redirect to rental agreement with order ID
        setLocation(`/rental-agreement?orderId=${firstOrderId}`);
      } else {
        // Fallback to order confirmation if no specific order ID
        setLocation("/order-confirmation");
      }
    },
    onError: (error: Error) => {
      mixpanel.track('Checkout Error', {
        payment_method: 'cod',
        error_message: error.message,
        currency: selectedCurrency,
        items_count: cart.items.length
      });
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to place order",
      });
    },
  });

  // Direct Debit Mutation
  const directDebitMutation = useMutation({
    mutationFn: async () => {
      if (!isAuthenticated || !token) {
        throw new Error("Authentication required");
      }
      const promotionCode = localStorage.getItem("promotionCode");
      const response = await apiRequest("POST", "/api/orders/direct-debit", {
        items: cart.items,
        billingDetails,
        currency: selectedCurrency,
        promotionCode: promotionCode || undefined,
        useWallet: useWallet,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to create Direct Debit order");
      }

      return response.json();
    },
    onSuccess: (data) => {
      const promotionCode = localStorage.getItem("promotionCode");
      mixpanel.track('Order Completed', {
        payment_method: 'direct_debit',
        currency: selectedCurrency,
        items_count: cart.items.length,
        total_amount: cart.items.reduce((sum, item) =>
          sum + item.price.proratedPrice.priceAED, 0),
        order_ids: data.orders?.map((o: any) => o.id).join(','),
        promotion_code: promotionCode || null,
        wallet_used: useWallet,
      });
      toast({
        title: "Order Captured Successfully",
        description: "You will receive an SMS to complete Direct Debit setup via UAE Pass.",
      });
      if (promotionCode) {
        localStorage.removeItem("promotionCode");
      }
      cartDispatch({ type: "CLEAR_CART" });
      if (data.orders && data.orders.length > 0) {
        const firstOrderId = data.orders[0].id;
        localStorage.setItem("recentOrderId", firstOrderId.toString());
        setLocation(`/order-confirmation?method=direct_debit&orderId=${firstOrderId}`);
      } else {
        setLocation("/order-confirmation?method=direct_debit");
      }
    },
    onError: (error: Error) => {
      mixpanel.track('Checkout Error', {
        payment_method: 'direct_debit',
        error_message: error.message,
        currency: selectedCurrency,
        items_count: cart.items.length,
      });
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to place order",
      });
    },
  });

  // Stripe Checkout Mutation
  const stripeMutation = useMutation({
    mutationFn: async () => {
      if (!isAuthenticated || !token) {
        throw new Error("Authentication required");
      }
      // Check if there's a valid promotion
      const promotionCode = localStorage.getItem("promotionCode");
      // Use configured apiRequest utility that handles auth
      const response = await apiRequest(
        "POST",
        "/api/create-checkout-session",
        {
          items: cart.items,
          billingDetails,
          promotionCode: promotionCode || undefined,
          useWallet: useWallet,
        },
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to create checkout session",
        );
      }

      return response.json();
    },
    onSuccess: async (data) => {
      const stripe = await stripePromise;
      if (!stripe) {
        throw new Error("Stripe not initialized");
      }
      const { error } = await stripe.redirectToCheckout({
        sessionId: data.sessionId,
      });
      if (error) {
        throw error;
      }
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to process payment",
      });
    },
  });

  const handleCheckout = async () => {
    try {
      if (!isAuthenticated) {
        setLocation("/login?redirect=/checkout");
        return;
      }
      // Validate all required fields
      if (!billingDetails.fullName.trim()) {
        toast({
          variant: "destructive",
          title: "Missing Information",
          description: "Please enter your full name",
        });
        return;
      }

      if (!billingDetails.email.trim()) {
        toast({
          variant: "destructive",
          title: "Missing Information",
          description: "Please enter your email address",
        });
        return;
      }

      if (!billingDetails.phone.trim()) {
        toast({
          variant: "destructive",
          title: "Missing Information",
          description: "Please enter your phone number",
        });
        return;
      }

      if (!billingDetails.address.trim()) {
        toast({
          variant: "destructive",
          title: "Missing Information",
          description: "Please enter your address",
        });
        return;
      }

      if (!billingDetails.country) {
        toast({
          variant: "destructive",
          title: "Missing Information",
          description: "Please select your country",
        });
        return;
      }

      if (!billingDetails.city) {
        toast({
          variant: "destructive",
          title: "Missing Information",
          description: "Please select your city",
        });
        return;
      }
      setLoading(true);
      if (paymentMethod === "direct_debit") {
        await directDebitMutation.mutateAsync();
      } else if (paymentMethod === "stripe") {
        await stripeMutation.mutateAsync();
      } else {
        await codMutation.mutateAsync();
      }
    } catch (error: any) {
      console.error("Checkout error:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to place order",
      });
    } finally {
      setLoading(false);
    }
  };
  if (cart.items.length === 0) {
    return (
      <MainLayout>
        <div className="container mx-auto px-4 py-8">
          <Card>
            <CardContent className="p-6 text-center">
              <h2 className="text-xl font-semibold mb-4">Your cart is empty</h2>
              <Button onClick={() => setLocation("/products")}>
                Browse Products
              </Button>
            </CardContent>
          </Card>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold mb-8">Checkout</h1>

        <div className="max-w-4xl mx-auto space-y-6">
          {/* Document Approval Gate */}
          {!documentsApproved && (
            <Card className="border-red-200 bg-red-50">
              <CardContent className="p-5">
                <div className="flex items-start gap-3">
                  <AlertCircle className="text-red-500 mt-0.5 shrink-0" size={20} />
                  <div>
                    <p className="font-semibold text-red-700 mb-1">
                      Documents required before placing an order
                    </p>
                    <p className="text-sm text-red-600 mb-3">
                      The following documents must be uploaded and approved by our team:
                    </p>
                    <ul className="text-sm text-red-600 space-y-1 mb-3">
                      {missingDocs.map((docType) => (
                        <li key={docType} className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-red-500 inline-block" />
                          {REQUIRED_DOC_LABELS[docType]}
                        </li>
                      ))}
                    </ul>
                    <button
                      className="text-sm font-medium text-red-700 underline underline-offset-2"
                      onClick={() => setLocation("/documents")}
                    >
                      Go to document upload →
                    </button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Order Summary */}
          <Card>
            <CardContent className="p-6">
              <h2 className="text-xl font-semibold mb-4">Order Summary</h2>
              <div className="space-y-4">
                {cart.items.map((item) => (
                  <div
                    key={item.productId}
                    className="flex gap-4 pb-4 border-b"
                  >
                    {(item.imageUrl || item.product?.imageUrl || item.variantId !== 0) && (
                      <div className="w-20 h-20 rounded-lg overflow-hidden bg-gray-100">
                        <img
                          src={
                            item.imageUrl ||
                            item.product?.imageUrl ||
                            "/api/placeholder/80/80"
                          }
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="flex-1">
                      <h3 className="font-semibold">{item.name}</h3>
                      <div className="text-sm text-gray-600 space-y-1">
                        {item.variant && (
                          <>
                            <p>Storage: {item.variant.storage}</p>
                            <p>Color: {item.variant.color}</p>
                            <p>Condition: {item.variant.condition}</p>
                          </>
                        )}
                        <p>Duration: {item.duration} months</p>
                        <p>Quantity: {item.quantity || 1}</p>
                      </div>
                      <div className="mt-2">
                        <div className="space-y-1">
                          <div>
                            <span className="text-sm text-gray-500">
                              First Month (Prorated):{" "}
                            </span>
                            <PriceDisplay
                              priceInCents={
                                item.price.proratedPrice.priceInCents
                              }
                              priceAED={item.price.proratedPrice.priceAED}
                              priceSAR={item.price.proratedPrice.priceSAR}
                              period="once"
                              size="sm"
                            />
                          </div>
                          <div>
                            <span className="text-sm text-gray-500">
                              Monthly:{" "}
                            </span>
                            <PriceDisplay
                              priceInCents={
                                item.price.monthlyPrice.priceInCents
                              }
                              priceAED={item.price.monthlyPrice.priceAED}
                              priceSAR={item.price.monthlyPrice.priceSAR}
                              period="month"
                              size="sm"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                <div className="space-y-2 pt-4">
                  <div className="flex justify-between text-gray-600">
                    <span>First Month (Prorated)</span>
                    <PriceDisplay
                      priceInCents={cart.items.reduce(
                        (sum, item) =>
                          sum + item.price.proratedPrice.priceInCents,
                        0,
                      )}
                      priceAED={cart.items.reduce(
                        (sum, item) => sum + item.price.proratedPrice.priceAED,
                        0,
                      )}
                      priceSAR={cart.items.reduce(
                        (sum, item) => sum + item.price.proratedPrice.priceSAR,
                        0,
                      )}
                      period="once"
                    />
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>Monthly Payment (Starting Next Month)</span>
                    <PriceDisplay
                      priceInCents={cart.items.reduce(
                        (sum, item) =>
                          sum + item.price.monthlyPrice.priceInCents,
                        0,
                      )}
                      priceAED={cart.items.reduce(
                        (sum, item) => sum + item.price.monthlyPrice.priceAED,
                        0,
                      )}
                      priceSAR={cart.items.reduce(
                        (sum, item) => sum + item.price.monthlyPrice.priceSAR,
                        0,
                      )}
                      period="month"
                    />
                  </div>
                  {(() => {
                    const securityDepositTotals = {
                      USD: cart.items.reduce(
                        (sum, item) =>
                          sum +
                          (item.includeSecurityDeposit
                            ? item.price.monthlyPrice.priceInCents
                            : 0),
                        0,
                      ),
                      AED: cart.items.reduce(
                        (sum, item) =>
                          sum +
                          (item.includeSecurityDeposit
                            ? item.price.monthlyPrice.priceAED
                            : 0),
                        0,
                      ),
                      SAR: cart.items.reduce(
                        (sum, item) =>
                          sum +
                          (item.includeSecurityDeposit
                            ? item.price.monthlyPrice.priceSAR
                            : 0),
                        0,
                      ),
                    };

                    return paymentMethod !== "cod" && paymentMethod !== "direct_debit" && (securityDepositTotals.USD > 0 ||
                      securityDepositTotals.AED > 0 ||
                      securityDepositTotals.SAR > 0) ? (
                      <div className="flex justify-between text-green-600">
                        <span>Security Deposit (Refundable)</span>
                        <PriceDisplay
                          priceInCents={securityDepositTotals.USD}
                          priceAED={securityDepositTotals.AED}
                          priceSAR={securityDepositTotals.SAR}
                          period="once"
                        />
                      </div>
                    ) : null;
                  })()}
                  <div className="flex justify-between text-gray-600">
                    <span>
                      Tax (
                      {(
                        (TAX_RATES[
                          selectedCurrency as keyof typeof TAX_RATES
                        ] || 0) * 100
                      ).toFixed(0)}
                      %)
                    </span>
                    {(() => {
                      const totals = {
                        proratedUSD: cart.items.reduce(
                          (sum, item) =>
                            sum + item.price.proratedPrice.priceInCents,
                          0,
                        ),
                        proratedAED: cart.items.reduce(
                          (sum, item) =>
                            sum + item.price.proratedPrice.priceAED,
                          0,
                        ),
                        proratedSAR: cart.items.reduce(
                          (sum, item) =>
                            sum + item.price.proratedPrice.priceSAR,
                          0,
                        ),
                      };
                      const taxes = {
                        USD: calculateTax(totals.proratedUSD, "USD"),
                        AED: calculateTax(totals.proratedAED, "AED"),
                        SAR: calculateTax(totals.proratedSAR, "SAR"),
                      };

                      return (
                        <PriceDisplay
                          priceInCents={taxes.USD}
                          priceAED={taxes.AED}
                          priceSAR={taxes.SAR}
                          period="once"
                        />
                      );
                    })()}
                  </div>
                  <div className="flex justify-between font-bold pt-2 border-t">
                    <span>Total Due Today</span>
                    {(() => {
                      const totals = {
                        proratedUSD: cart.items.reduce(
                          (sum, item) =>
                            sum + item.price.proratedPrice.priceInCents,
                          0,
                        ),
                        proratedAED: cart.items.reduce(
                          (sum, item) =>
                            sum + item.price.proratedPrice.priceAED,
                          0,
                        ),
                        proratedSAR: cart.items.reduce(
                          (sum, item) =>
                            sum + item.price.proratedPrice.priceSAR,
                          0,
                        ),
                      };

                      const securityDepositTotals = (paymentMethod === "cod" || paymentMethod === "direct_debit") ? { USD: 0, AED: 0, SAR: 0 } : {
                        USD: cart.items.reduce(
                          (sum, item) =>
                            sum +
                            (item.includeSecurityDeposit
                              ? item.price.monthlyPrice.priceInCents
                              : 0),
                          0,
                        ),
                        AED: cart.items.reduce(
                          (sum, item) =>
                            sum +
                            (item.includeSecurityDeposit
                              ? item.price.monthlyPrice.priceAED
                              : 0),
                          0,
                        ),
                        SAR: cart.items.reduce(
                          (sum, item) =>
                            sum +
                            (item.includeSecurityDeposit
                              ? item.price.monthlyPrice.priceSAR
                              : 0),
                          0,
                        ),
                      };

                      const totalsDueToday = {
                        USD:
                          calculateTotalDueToday(totals.proratedUSD, "USD") +
                          securityDepositTotals.USD,
                        AED:
                          calculateTotalDueToday(totals.proratedAED, "AED") +
                          securityDepositTotals.AED,
                        SAR:
                          calculateTotalDueToday(totals.proratedSAR, "SAR") +
                          securityDepositTotals.SAR,
                      };

                      return (
                        <PriceDisplay
                          priceInCents={totalsDueToday.USD}
                          priceAED={totalsDueToday.AED}
                          priceSAR={totalsDueToday.SAR}
                          period="once"
                        />
                      );
                    })()}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Billing Details */}
          <Card>
            <CardContent className="p-6">
              <h2 className="text-xl font-semibold mb-4">Billing Details</h2>
              <div className="space-y-4">
                <div>
                  <Label htmlFor="fullName">Full Name</Label>
                  <Input
                    id="fullName"
                    value={billingDetails.fullName}
                    onChange={(e) =>
                      setBillingDetails((prev) => ({
                        ...prev,
                        fullName: e.target.value,
                      }))
                    }
                    placeholder="John Doe"
                  />
                </div>
                <div>
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={billingDetails.email}
                    onChange={(e) =>
                      setBillingDetails((prev) => ({
                        ...prev,
                        email: e.target.value,
                      }))
                    }
                    placeholder="john@example.com"
                  />
                </div>
                <div>
                  <Label htmlFor="phone">Phone Number</Label>
                  <Input
                    id="phone"
                    type="tel"
                    value={billingDetails.phone}
                    onChange={(e) =>
                      setBillingDetails((prev) => ({
                        ...prev,
                        phone: e.target.value,
                      }))
                    }
                    placeholder="+1234567890"
                  />
                </div>
                <div>
                  <Label htmlFor="address">Address</Label>
                  <Input
                    id="address"
                    value={billingDetails.address}
                    onChange={(e) =>
                      setBillingDetails((prev) => ({
                        ...prev,
                        address: e.target.value,
                      }))
                    }
                    placeholder="123 Main St"
                  />
                </div>
                <div>
                  <Label htmlFor="country">Country</Label>
                  <Select
                    value={billingDetails.country}
                    onValueChange={(value) => {
                      setBillingDetails((prev) => ({
                        ...prev,
                        country: value,
                        city: "",
                      }));
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select Country" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="AE">United Arab Emirates</SelectItem>
                      <SelectItem value="SA">Saudi Arabia</SelectItem>
                      <SelectItem value="US">United States</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <Label htmlFor="city">City</Label>
                    <Select
                      value={billingDetails.city}
                      onValueChange={(value) =>
                        setBillingDetails((prev) => ({ ...prev, city: value }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select City" />
                      </SelectTrigger>
                      <SelectContent>
                        {billingDetails.country === "AE" && (
                          <>
                            <SelectItem value="dubai">Dubai</SelectItem>
                            <SelectItem value="abudhabi">Abu Dhabi</SelectItem>
                            <SelectItem value="sharjah">Sharjah</SelectItem>
                            <SelectItem value="ajman">Ajman</SelectItem>
                            <SelectItem value="fujairah">Fujairah</SelectItem>
                            <SelectItem value="rasalkhaimah">
                              Ras Al Khaimah
                            </SelectItem>
                            <SelectItem value="ummalquwain">
                              Umm Al Quwain
                            </SelectItem>
                            <SelectItem value="alain">Al Ain</SelectItem>
                            <SelectItem value="dhaid">Dhaid</SelectItem>
                            <SelectItem value="kalba">Kalba</SelectItem>
                            <SelectItem value="madinat">
                              Madinat Zayed
                            </SelectItem>
                            <SelectItem value="liwa">Liwa</SelectItem>
                            <SelectItem value="hatta">Hatta</SelectItem>
                            <SelectItem value="madinat">
                              Madinat Zayed
                            </SelectItem>
                          </>
                        )}
                        {billingDetails.country === "SA" && (
                          <>
                            <SelectItem value="riyadh">Riyadh</SelectItem>
                            <SelectItem value="jeddah">Jeddah</SelectItem>
                            <SelectItem value="mecca">Mecca</SelectItem>
                            <SelectItem value="medina">Medina</SelectItem>
                            <SelectItem value="dammam">Dammam</SelectItem>
                            <SelectItem value="khobar">Khobar</SelectItem>
                            <SelectItem value="tabuk">Tabuk</SelectItem>
                            <SelectItem value="abha">Abha</SelectItem>
                            <SelectItem value="jizan">Jizan</SelectItem>
                            <SelectItem value="khamis">
                              Khamis Mushait
                            </SelectItem>
                            <SelectItem value="taif">Taif</SelectItem>
                            <SelectItem value="buraydah">Buraydah</SelectItem>
                            <SelectItem value="hafr">Hafar Al-Batin</SelectItem>
                            <SelectItem value="najran">Najran</SelectItem>
                            <SelectItem value="qatif">Qatif</SelectItem>
                            <SelectItem value="yabrin">Yabrn</SelectItem>
                          </>
                        )}
                        {billingDetails.country === "US" && (
                          <>
                            <SelectItem value="alabama">Alabama</SelectItem>
                            <SelectItem value="alaska">Alaska</SelectItem>
                            <SelectItem value="arizona">Arizona</SelectItem>
                            <SelectItem value="arkansas">Arkansas</SelectItem>
                            <SelectItem value="california">
                              California
                            </SelectItem>
                            <SelectItem value="colorado">Colorado</SelectItem>
                            <SelectItem value="connecticut">
                              Connecticut
                            </SelectItem>
                            <SelectItem value="delaware">Delaware</SelectItem>
                            <SelectItem value="florida">Florida</SelectItem>
                            <SelectItem value="georgia">Georgia</SelectItem>
                            <SelectItem value="hawaii">Hawaii</SelectItem>
                            <SelectItem value="idaho">Idaho</SelectItem>
                            <SelectItem value="illinois">Illinois</SelectItem>
                            <SelectItem value="indiana">Indiana</SelectItem>
                            <SelectItem value="iowa">Iowa</SelectItem>
                            <SelectItem value="kansas">Kansas</SelectItem>
                            <SelectItem value="kentucky">Kentucky</SelectItem>
                            <SelectItem value="louisiana">Louisiana</SelectItem>
                            <SelectItem value="maine">Maine</SelectItem>
                            <SelectItem value="maryland">Maryland</SelectItem>
                            <SelectItem value="massachusetts">
                              Massachusetts
                            </SelectItem>
                            <SelectItem value="michigan">Michigan</SelectItem>
                            <SelectItem value="minnesota">Minnesota</SelectItem>
                            <SelectItem value="mississippi">
                              Mississippi
                            </SelectItem>
                            <SelectItem value="missouri">Missouri</SelectItem>
                            <SelectItem value="montana">Montana</SelectItem>
                            <SelectItem value="nebraska">Nebraska</SelectItem>
                            <SelectItem value="nevada">Nevada</SelectItem>
                            <SelectItem value="newhampshire">
                              New Hampshire
                            </SelectItem>
                            <SelectItem value="newjersey">
                              New Jersey
                            </SelectItem>
                            <SelectItem value="newmexico">
                              New Mexico
                            </SelectItem>
                            <SelectItem value="newyork">New York</SelectItem>
                            <SelectItem value="northcarolina">
                              North Carolina
                            </SelectItem>
                            <SelectItem value="northdakota">
                              North Dakota
                            </SelectItem>
                            <SelectItem value="ohio">Ohio</SelectItem>
                            <SelectItem value="oklahoma">Oklahoma</SelectItem>
                            <SelectItem value="oregon">Oregon</SelectItem>
                            <SelectItem value="pennsylvania">
                              Pennsylvania
                            </SelectItem>
                            <SelectItem value="rhodeisland">
                              Rhode Island
                            </SelectItem>
                            <SelectItem value="southcarolina">
                              South Carolina
                            </SelectItem>
                            <SelectItem value="southdakota">
                              South Dakota
                            </SelectItem>
                            <SelectItem value="tennessee">Tennessee</SelectItem>
                            <SelectItem value="texas">Texas</SelectItem>
                            <SelectItem value="utah">Utah</SelectItem>
                            <SelectItem value="vermont">Vermont</SelectItem>
                            <SelectItem value="virginia">Virginia</SelectItem>
                            <SelectItem value="washington">
                              Washington
                            </SelectItem>
                            <SelectItem value="westvirginia">
                              West Virginia
                            </SelectItem>
                            <SelectItem value="wisconsin">Wisconsin</SelectItem>
                            <SelectItem value="wyoming">Wyoming</SelectItem>
                            <SelectItem value="districtcolumbia">
                              District of Columbia
                            </SelectItem>
                          </>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
          {/* Payment Details */}
          <Card>
            <CardContent className="p-6">
              <h2 className="text-xl font-semibold mb-4">Payment Details</h2>
              {/* Wallet Balance Display */}
              {(() => {
                const currentBalance =
                  selectedCurrency === "AED"
                    ? walletBalance.AED
                    : selectedCurrency === "SAR"
                      ? walletBalance.SAR
                      : walletBalance.USD;

                const totalDue = (() => {
                  const totals = {
                    proratedUSD: cart.items.reduce(
                      (sum, item) =>
                        sum + item.price.proratedPrice.priceInCents,
                      0,
                    ),
                    proratedAED: cart.items.reduce(
                      (sum, item) => sum + item.price.proratedPrice.priceAED,
                      0,
                    ),
                    proratedSAR: cart.items.reduce(
                      (sum, item) => sum + item.price.proratedPrice.priceSAR,
                      0,
                    ),
                  };
                  const securityDepositTotals = (paymentMethod === "cod" || paymentMethod === "direct_debit") ? { USD: 0, AED: 0, SAR: 0 } : {
                    USD: cart.items.reduce(
                      (sum, item) =>
                        sum +
                        (item.includeSecurityDeposit
                          ? item.price.monthlyPrice.priceInCents
                          : 0),
                      0,
                    ),
                    AED: cart.items.reduce(
                      (sum, item) =>
                        sum +
                        (item.includeSecurityDeposit
                          ? item.price.monthlyPrice.priceAED
                          : 0),
                      0,
                    ),
                    SAR: cart.items.reduce(
                      (sum, item) =>
                        sum +
                        (item.includeSecurityDeposit
                          ? item.price.monthlyPrice.priceSAR
                          : 0),
                      0,
                    ),
                  };

                  return {
                    USD:
                      calculateTotalDueToday(totals.proratedUSD, "USD") +
                      securityDepositTotals.USD,
                    AED:
                      calculateTotalDueToday(totals.proratedAED, "AED") +
                      securityDepositTotals.AED,
                    SAR:
                      calculateTotalDueToday(totals.proratedSAR, "SAR") +
                      securityDepositTotals.SAR,
                  };
                })();

                const currentTotal =
                  selectedCurrency === "AED"
                    ? totalDue.AED
                    : selectedCurrency === "SAR"
                      ? totalDue.SAR
                      : totalDue.USD;

                const canUseWallet = currentBalance > 0;
                const walletCoversTotal = currentBalance >= currentTotal;
      const walletDeduction = useWallet ? Math.min(currentBalance, currentTotal) : 0;
      const remainingAmount = useWallet ? Math.max(0, currentTotal - currentBalance) : currentTotal;

                return currentBalance > 0 ? (
                  <div className="mb-6 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-lg">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center">
                        <Wallet className="h-5 w-5 text-blue-600 mr-2" />
                        <span className="font-medium text-blue-900">
                          Your Wallet Balance
                        </span>
                      </div>
                      <span className="text-lg font-bold text-blue-700">
                        {selectedCurrency === "AED"
                          ? "AED"
                          : selectedCurrency === "SAR"
                            ? "SAR"
                            : "$"}{" "}
                        {currentBalance.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center space-x-2 mb-2">
                      <Switch
                        id="use-wallet"
                        checked={useWallet}
                        onCheckedChange={(checked) => {
                          setUseWallet(checked);
                          mixpanel.track('Wallet Toggle', {
                            wallet_enabled: checked,
                            wallet_balance: currentBalance,
                            currency: selectedCurrency,
                            total_amount: currentTotal
                          });
                        }}

                        disabled={!canUseWallet}
                      />
                      <Label
                        htmlFor="use-wallet"
                        className="text-sm text-gray-700 cursor-pointer"
                      >
                        {walletCoversTotal
                          ? "Pay entire amount from wallet"
                         : `Use wallet balance (${selectedCurrency === "AED" ? "AED" : selectedCurrency === "SAR" ? "SAR" : "$"}${walletDeduction.toFixed(2)} will be deducted)`}
                      </Label>
                    </div>
                    {useWallet && walletDeduction > 0 && (
                      <div className="mt-3 p-3 bg-white rounded border border-blue-300">
                        <div className="flex justify-between text-sm mb-1">
                          <span className="text-gray-600">Total Amount:</span>
                          <span className="font-semibold">
                            {selectedCurrency === "AED" ? "AED" : selectedCurrency === "SAR" ? "SAR" : "$"}
                            {currentTotal.toFixed(2)}
                          </span>
                        </div>
                        <div className="flex justify-between text-sm mb-1 text-green-600">
                          <span>Wallet Deduction:</span>
                          <span className="font-semibold">
                            -{selectedCurrency === "AED" ? "AED" : selectedCurrency === "SAR" ? "SAR" : "$"}
                            {walletDeduction.toFixed(2)}
                          </span>
                        </div>
                        <div className="flex justify-between text-sm pt-2 border-t border-blue-200">
                          <span className="font-semibold text-gray-800">Remaining to Pay:</span>
                          <span className="font-bold text-blue-700">
                            {selectedCurrency === "AED" ? "AED" : selectedCurrency === "SAR" ? "SAR" : "$"}
                            {remainingAmount.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    )}
                    {useWallet && walletCoversTotal && (
                      <p className="text-xs text-green-600 mt-2 flex items-center">
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Your wallet balance covers the entire amount. No
                        additional payment needed!
                      </p>
                    )}
                  </div>
                ) : null;
              })()}
              {/* Promotion Balance Info (informational only, applied to invoices) */}
              {(() => {
                const currentPromoBalance =
                  selectedCurrency === "AED"
                    ? promotionBalance.AED
                    : selectedCurrency === "SAR"
                      ? promotionBalance.SAR
                      : promotionBalance.USD;
                return currentPromoBalance > 0 ? (
                  <div className="mb-6 p-4 bg-gradient-to-r from-purple-50 to-pink-50 border border-purple-200 rounded-lg">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center">
                        <span className="text-purple-600 mr-2">🎁</span>
                        <div>
                          <span className="font-medium text-purple-900 block">
                            Partner Promotion Credit
                          </span>
                          <span className="text-xs text-purple-600">
                            Applied automatically to your monthly invoices
                          </span>
                        </div>
                      </div>
                      <span className="text-lg font-bold text-purple-700">
                        {selectedCurrency === "AED"
                          ? "AED"
                          : selectedCurrency === "SAR"
                            ? "SAR"
                            : "$"}{" "}
                        {currentPromoBalance.toFixed(2)}
                      </span>
                    </div>
                  </div>
                ) : null;
              })()}
              {/* Payment Method Selection */}
              <div className="space-y-4">
                {/* Direct Debit Option — AED only, recommended */}
                {isDirectDebitAvailable && (
                  <div
                    className={`relative border-2 rounded-lg p-5 cursor-pointer transition-all ${
                      paymentMethod === "direct_debit"
                        ? "border-blue-500 bg-blue-50/50 shadow-sm"
                        : "border-gray-200 hover:border-gray-300"
                    }`}
                    onClick={() => {
                      setPaymentMethod("direct_debit");
                      mixpanel.track('Payment Method Selected', {
                        payment_method: 'direct_debit',
                        currency: selectedCurrency,
                      });
                    }}
                  >
                    <div className="absolute -top-3 left-4 bg-blue-600 text-white text-xs font-semibold px-3 py-0.5 rounded-full">
                      RECOMMENDED
                    </div>
                    <div className="flex items-start gap-3">
                      <div className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                        paymentMethod === "direct_debit" ? "border-blue-500" : "border-gray-300"
                      }`}>
                        {paymentMethod === "direct_debit" && (
                          <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                        )}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <Building2 className="h-5 w-5 text-blue-600" />
                          <span className="font-semibold text-gray-900">Direct Debit (UAE Bank Account)</span>
                        </div>
                        <div className="space-y-1.5 mb-3">
                          <div className="flex items-center gap-2 text-sm text-gray-600">
                            <CheckCircle className="h-4 w-4 text-green-500 flex-shrink-0" />
                            <span>No security deposit required</span>
                          </div>
                          <div className="flex items-center gap-2 text-sm text-gray-600">
                            <Zap className="h-4 w-4 text-green-500 flex-shrink-0" />
                            <span>Auto-debited monthly from your bank account</span>
                          </div>
                          <div className="flex items-center gap-2 text-sm text-gray-600">
                            <Shield className="h-4 w-4 text-green-500 flex-shrink-0" />
                            <span>Secured & regulated by UAE Central Bank</span>
                          </div>
                        </div>
                        <p className="text-xs text-gray-500">
                          You'll receive an SMS to sign via UAE Pass. Takes 2 minutes.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Divider between DD and Card */}
                {isDirectDebitAvailable && (
                  <div className="flex items-center gap-3">
                    <div className="flex-1 border-t border-gray-200" />
                    <span className="text-xs text-gray-400 uppercase">or</span>
                    <div className="flex-1 border-t border-gray-200" />
                  </div>
                )}

                {/* Credit/Debit Card Option */}
                <div
                  className={`border-2 rounded-lg p-4 cursor-pointer transition-all ${
                    paymentMethod === "stripe"
                      ? "border-blue-500 bg-blue-50/50 shadow-sm"
                      : "border-gray-200 hover:border-gray-300"
                  }`}
                  onClick={() => {
                    setPaymentMethod("stripe");
                    mixpanel.track('Payment Method Selected', {
                      payment_method: 'stripe',
                      currency: selectedCurrency,
                    });
                  }}
                >
                  <div className="flex items-start gap-3">
                    <div className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                      paymentMethod === "stripe" ? "border-blue-500" : "border-gray-300"
                    }`}>
                      {paymentMethod === "stripe" && (
                        <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                      )}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <CreditCard className="h-5 w-5 text-gray-600" />
                        <span className="font-semibold text-gray-900">Credit / Debit Card</span>
                      </div>
                      {isDirectDebitAvailable && (
                        <p className="text-sm text-amber-600 mt-1">
                          Security deposit of {selectedCurrency?.toUpperCase()}{" "}
                          {cart.items.reduce((sum, item) => sum + item.price.monthlyPrice.priceAED, 0).toLocaleString()}{" "}
                          applies (1 month's rental, refunded at end of contract)
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* COD Option — unchanged, only if enabled */}
                {isCodEnabled && (
                  <div
                    className={`border-2 rounded-lg p-4 cursor-pointer transition-all ${
                      paymentMethod === "cod"
                        ? "border-blue-500 bg-blue-50/50 shadow-sm"
                        : "border-gray-200 hover:border-gray-300"
                    }`}
                    onClick={() => {
                      setPaymentMethod("cod");
                      mixpanel.track('Payment Method Selected', {
                        payment_method: 'cod',
                        currency: selectedCurrency,
                      });
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                        paymentMethod === "cod" ? "border-blue-500" : "border-gray-300"
                      }`}>
                        {paymentMethod === "cod" && (
                          <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                        )}
                      </div>
                      <span className="font-semibold text-gray-900">Cash on Delivery (COD)</span>
                    </div>
                  </div>
                )}
              </div>
              {paymentMethod === "stripe" && (
                <div className="mt-4">
                  {existingCurrency &&
                  selectedCurrency?.toLowerCase() !== existingCurrency ? (
                    <div className="p-4 mb-4 text-center border border-red-200 rounded-lg bg-red-50 text-red-800">
                      <p className="font-medium">Currency Mismatch</p>
                      <p>
                        You have an existing subscription in{" "}
                        {existingCurrency.toUpperCase()}.
                      </p>
                      <p>
                        Please switch to {existingCurrency.toUpperCase()} to
                        continue.
                      </p>
                    </div>
                  ) : (
                    <div className="relative">
                      {!documentsApproved && (
                        <div className="absolute inset-0 z-10 rounded-lg bg-white/70 backdrop-blur-[2px] flex items-center justify-center">
                          <p className="text-sm font-medium text-gray-500">
                            Complete document approval to pay
                          </p>
                        </div>
                      )}
                    <Elements stripe={stripePromise}>
                      <StripePaymentForm
                        amount={cart.total}
                        items={cart.items}
                        billingDetails={billingDetails}
                        useWallet={useWallet}
                        onSuccess={(result) => {
                          console.log("Stripe payment success result:", result);
                          const promotionCode =
                            localStorage.getItem("promotionCode");
                          // Store the primary order ID for rental agreement
                          if (result?.primaryOrderId) {
                            localStorage.setItem(
                              "recentOrderId",
                              result.primaryOrderId.toString(),
                            );
                            console.log(
                              "Stored primaryOrderId:",
                              result.primaryOrderId,
                            );
                          } else if (result?.order?.id) {
                            localStorage.setItem(
                              "recentOrderId",
                              result.order.id.toString(),
                            );
                            console.log("Stored order.id:", result.order.id);
                          } else if (result?.orders?.[0]?.id) {
                            localStorage.setItem(
                              "recentOrderId",
                              result.orders[0].id.toString(),
                            );
                            console.log(
                              "Stored orders[0].id:",
                              result.orders[0].id,
                            );
                          }
                          toast({
                            title: "Order Placed Successfully!",
                            description: promotionCode
                              ? "Your wallet has been credited with promotional months!"
                              : "Redirecting to order confirmation...",
                          });

                          // Clear promotion code after successful order
                          if (promotionCode) {
                            localStorage.removeItem("promotionCode");
                          }

                          setTimeout(() => {
                            setLocation("/order-confirmation");
                          }, 1500);
                        }}
                        onError={(error) => {
                          toast({
                            variant: "destructive",
                            title: "Error",
                            description: error,
                          });
                        }}
                      />
                    </Elements>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Complete Order Button - Show for COD and Direct Debit */}
          {(paymentMethod === "cod" || paymentMethod === "direct_debit") && (
            <Button
              className="w-full mt-6"
              size="lg"
              onClick={handleCheckout}
              disabled={loading || codMutation.isPending || directDebitMutation.isPending || !documentsApproved}
            >
              {loading || codMutation.isPending || directDebitMutation.isPending
                ? "Processing..."
                : paymentMethod === "direct_debit"
                  ? "Continue with Direct Debit"
                  : "Complete Order"}
            </Button>
          )}
        </div>
      </div>
    </MainLayout>
  );
};
export default Checkout;
