import { useEffect, useState } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { useCurrency } from "@/hooks/useCurrency";
import { useCart } from "@/context/CartContext";
import {
  CheckCircle2,
  Clock,
  DollarSign,
  MessageSquare,
  Package,
  Send,
  ShoppingCart,
} from "lucide-react";
interface RequestItem {
  id: number;
  productName?: string;
  customProductName?: string;
  quantity: number;
  unitPrice?: number;
  totalPrice?: number;
  duration: number;
}

interface StatusHistory {
  id: number;
  status: string;
  notes?: string;
  createdAt: string;
}

interface Negotiation {
  id: number;
  message: string;
  proposedPrice?: number;
  isFromCustomer: boolean;
  createdAt: string;
}

interface ProductRequest {
  id: number;
  requestNumber: string;
  customerName: string;
  customerEmail: string;
  deviceType: string;
  purpose: string;
  status: string;
  totalPrice?: number;
  currency: string;
  customerNotes?: string;
  createdAt: string;
}

const statusConfig = {
  submitted: { label: "Submitted", color: "bg-blue-500", icon: Package },
  preparing_price: {
    label: "Preparing Price",
    color: "bg-yellow-500",
    icon: Clock,
  },
  price_sent: { label: "Price Sent", color: "bg-purple-500", icon: DollarSign },
  negotiation: {
    label: "In Negotiation",
    color: "bg-orange-500",
    icon: MessageSquare,
  },
  approved: { label: "Approved", color: "bg-green-500", icon: CheckCircle2 },
  checkout_completed: {
    label: "Order Placed",
    color: "bg-emerald-600",
    icon: ShoppingCart,
  },
};

export default function TrackRequest() {
  const { requestNumber } = useParams<{ requestNumber: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { formatPrice } = useCurrency();
  const { dispatch: cartDispatch } = useCart();
  const [negotiationMessage, setNegotiationMessage] = useState("");
  const [proposedPrice, setProposedPrice] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: [`/api/product-requests/${requestNumber}`],
    queryFn: async () => {
      const response = await fetch(`/api/product-requests/${requestNumber}`);
      if (!response.ok) {
        throw new Error("Request not found");
      }
      return response.json();
    },
    enabled: !!requestNumber,
  });

  const negotiateMutation = useMutation({
    mutationFn: async (data: { message: string; proposedPrice?: number }) => {
      const res = await fetch(
        `/api/product-requests/${requestNumber}/negotiate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
      );
      if (!res.ok) throw new Error("Failed to send negotiation");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["/api/product-requests", requestNumber],
      });
      setNegotiationMessage("");
      setProposedPrice("");
      toast({
        title: "Message Sent",
        description: "Your negotiation message has been sent to our team.",
      });
    },
  });

  const approveMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(
        `/api/product-requests/${requestNumber}/approve`,
        {
          method: "POST",
        },
      );
      if (!res.ok) throw new Error("Failed to approve request");
      return res.json();
    },
    onSuccess: (data) => {
      // Clear existing cart first
      cartDispatch({ type: "CLEAR_CART" });

      // Add request items to cart before redirecting
      if (items && items.length > 0) {
        items.forEach((item) => {
          const today = new Date();
          const daysInMonth = new Date(
            today.getFullYear(),
            today.getMonth() + 1,
            0,
          ).getDate();
          const remainingDays = daysInMonth - today.getDate();

          // Determine prices based on currency
          let monthlyPriceInCents = 0;
          let monthlyPriceAED = 0;
          let monthlyPriceSAR = 0;
          let proratedPriceInCents = 0;
          let proratedPriceAED = 0;
          let proratedPriceSAR = 0;

          const unitPrice = item.unitPrice || 0;

          if (request.currency.toLowerCase() === "aed") {
            monthlyPriceAED = unitPrice;
            proratedPriceAED = Math.round(
              (monthlyPriceAED * remainingDays) / daysInMonth,
            );
          } else if (request.currency.toLowerCase() === "sar") {
            monthlyPriceSAR = unitPrice;
            proratedPriceSAR = Math.round(
              (monthlyPriceSAR * remainingDays) / daysInMonth,
            );
          } else {
            monthlyPriceInCents = unitPrice;
            proratedPriceInCents = Math.round(
              (monthlyPriceInCents * remainingDays) / daysInMonth,
            );
          }

          // Create a mock product object that matches the cart structure
          const mockProduct = {
            id: item.id,
            name:
              item.customProductName || item.productName || "Custom Product",
            imageUrl: "",
            variants: [
              {
                id: 0,
                productId: item.id,
                storage: "0",
                color: "custom",
                condition: "used" as const,
                price3Months: unitPrice,
                price6Months: unitPrice,
                price12Months: unitPrice,
                price3MonthsSAR: unitPrice,
                price6MonthsSAR: unitPrice,
                price12MonthsSAR: unitPrice,
                price3MonthsAED: unitPrice,
                price6MonthsAED: unitPrice,
                price12MonthsAED: unitPrice,
                stock: item.quantity || 1,
                createdAt: new Date().toISOString(),
              },
            ],
          };

          cartDispatch({
            type: "ADD_ITEM",
            payload: {
              productId: item.id,
              variantId: 0,
              name:
                item.customProductName || item.productName || "Custom Product",
              imageUrl: "",
              quantity: item.quantity || 1,
              price: {
                monthlyPrice: {
                  priceInCents: monthlyPriceInCents,
                  priceAED: monthlyPriceAED,
                  priceSAR: monthlyPriceSAR,
                },
                proratedPrice: {
                  priceInCents: proratedPriceInCents,
                  priceAED: proratedPriceAED,
                  priceSAR: proratedPriceSAR,
                },
              },
              duration: item.duration || 3,
              variant: {
                storage: "0",
                color: "custom",
                condition: "new",
              },
              includeSecurityDeposit: false,
              securityDepositAmount: 0,
              product: mockProduct,
            },
          });
        });

        // Show success message
        toast({
          title: "Items Added to Cart",
          description: `${items.length} item(s) have been added to your cart`,
        });
      }

      // Small delay to ensure cart is saved to localStorage
      setTimeout(() => {
        if (data.redirectTo) {
          setLocation(data.redirectTo);
        }
      }, 100);
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Card>
          <CardHeader>
            <CardTitle>Request Not Found</CardTitle>
            <CardDescription>
              We couldn't find a request with number: {requestNumber}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const request: ProductRequest = data.request;
  const items: RequestItem[] = data.items;
  const history: StatusHistory[] = data.history;
  const negotiations: Negotiation[] = data.negotiations;

  const currentStatus =
    statusConfig[request.status as keyof typeof statusConfig];
  const StatusIcon = currentStatus?.icon || Package;

  const handleNegotiate = () => {
    const price = proposedPrice ? parseFloat(proposedPrice) : undefined;
    negotiateMutation.mutate({
      message: negotiationMessage,
      proposedPrice: price,
    });
  };

  const handleApprove = () => {
    if (
      confirm(
        "Are you sure you want to approve this pricing and proceed to checkout?",
      )
    ) {
      approveMutation.mutate();
    }
  };

  const statusOrder = [
    'submitted',
    'preparing_price',
    'price_sent',
    'negotiation',
    'approved',
    'checkout_completed',
  ];

  const currentStatusIndex = statusOrder.indexOf(request.status);
  const progressPercentage = ((currentStatusIndex + 1) / statusOrder.length) * 100;

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl">
      {/* Modern Progress Bar */}
      <Card className="mb-6 overflow-hidden">
        <CardContent className="p-6">
          <div className="mb-6">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-medium text-muted-foreground">
                Request Progress
              </h3>
              <Badge className={`${currentStatus?.color} text-white`}>
                <StatusIcon className="w-3 h-3 mr-1" />
                {currentStatus?.label}
              </Badge>
            </div>
            <div className="relative">
              {/* Progress Bar Background */}
              <div className="h-2 bg-secondary rounded-full overflow-hidden">
                <div
                  className={`h-full ${currentStatus?.color} transition-all duration-500 ease-out`}
                  style={{ width: `${progressPercentage}%` }}
                />
              </div>
              
              {/* Status Indicators */}
              <div className="flex justify-between mt-4">
                {statusOrder.map((status, index) => {
                  const statusInfo = statusConfig[status as keyof typeof statusConfig];
                  const StatusIconComponent = statusInfo?.icon || Package;
                  const isCompleted = index <= currentStatusIndex;
                  const isCurrent = index === currentStatusIndex;
                  
                  return (
                    <div key={status} className="flex flex-col items-center flex-1">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 ${
                          isCompleted
                            ? `${statusInfo?.color} text-white shadow-lg scale-110`
                            : 'bg-secondary text-muted-foreground'
                        } ${isCurrent ? 'ring-4 ring-primary/20' : ''}`}
                      >
                        <StatusIconComponent className="w-5 h-5" />
                      </div>
                      <p
                        className={`text-xs mt-2 text-center max-w-[80px] transition-colors ${
                          isCompleted ? 'text-foreground font-medium' : 'text-muted-foreground'
                        }`}
                      >
                        {statusInfo?.label}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Status Timeline - Sticky Left Side */}
        <div className="lg:col-span-1">
          <Card className="lg:sticky lg:top-4">
            <CardHeader>
              <CardTitle>Status Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="relative space-y-4">
                {history.map((item, index) => {
                  const itemStatus =
                    statusConfig[item.status as keyof typeof statusConfig];
                  const ItemIcon = itemStatus?.icon || Package;

                  return (
                    <div key={item.id} className="flex gap-4">
                      {index < history.length - 1 && (
                        <div className="absolute left-5 top-10 w-0.5 h-16 bg-border" />
                      )}
                      <div
                        className={`w-10 h-10 rounded-full ${itemStatus?.color} flex items-center justify-center text-white relative z-10 flex-shrink-0`}
                      >
                        <ItemIcon className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm">{itemStatus?.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(item.createdAt).toLocaleString()}
                        </p>
                        {item.notes && (
                          <p className="text-xs mt-1 text-foreground/80 break-words">
                            {item.notes}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Content Area - Right Side */}
        <div className="lg:col-span-2 space-y-6">
          {/* Header */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-2xl">
                    Request #{request.requestNumber}
                  </CardTitle>
                  <CardDescription className="mt-2">
                    Submitted on {new Date(request.createdAt).toLocaleDateString()}
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
          </Card>

      {/* Product Items */}
          <Card>
            <CardHeader>
              <CardTitle>Requested Items</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between items-start border-b pb-4 last:border-0"
                  >
                    <div className="flex-1">
                      <p className="font-medium">
                        {item.customProductName || item.productName}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Quantity: {item.quantity} × {item.duration} months
                      </p>
                    </div>
                    {item.unitPrice && (
                      <div className="text-right">
                        <p className="font-medium">
                          {formatPrice(item.totalPrice || 0)}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {formatPrice(item.unitPrice)}/month
                        </p>
                      </div>
                    )}
                  </div>
                ))}
                {request.totalPrice && (
                  <>
                    <Separator />
                    <div className="flex justify-between items-center pt-2">
                      <p className="text-lg font-semibold">Total</p>
                      <p className="text-2xl font-bold text-primary">
                        {formatPrice(request.totalPrice)}
                      </p>
                    </div>
                  </>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Negotiations */}
          {negotiations.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Negotiation History</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {negotiations.map((neg) => (
                    <div
                      key={neg.id}
                      className={`p-4 rounded-lg ${
                        neg.isFromCustomer ? "bg-primary/10 ml-8" : "bg-muted mr-8"
                      }`}
                    >
                      <div className="flex justify-between items-start mb-2">
                        <p className="font-medium">
                          {neg.isFromCustomer ? "You" : "Revent Team"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(neg.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <p className="text-sm">{neg.message}</p>
                      {neg.proposedPrice && (
                        <p className="text-sm font-medium mt-2 text-primary">
                          Proposed: {formatPrice(neg.proposedPrice)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Actions */}
          {(request.status === "price_sent" ||
            request.status === "negotiation") && (
            <Card>
              <CardHeader>
                <CardTitle>Take Action</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4">
                  <div>
                    <Label htmlFor="negotiation-message">Message (Optional)</Label>
                    <Textarea
                      id="negotiation-message"
                      placeholder="Any questions or concerns about the pricing?"
                      value={negotiationMessage}
                      onChange={(e) => setNegotiationMessage(e.target.value)}
                      rows={3}
                    />
                  </div>
                  <div>
                    <Label htmlFor="proposed-price">
                      Proposed Price (Optional)
                    </Label>
                    <Input
                      id="proposed-price"
                      type="number"
                      placeholder="Enter your counter offer"
                      value={proposedPrice}
                      onChange={(e) => setProposedPrice(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex gap-3">
                  <Button
                    onClick={handleNegotiate}
                    disabled={!negotiationMessage && !proposedPrice}
                    variant="outline"
                    className="flex-1"
                  >
                    <Send className="w-4 h-4 mr-2" />
                    {request.status === "negotiation"
                      ? "Send Reply"
                      : "Request Negotiation"}
                  </Button>
                  <Button
                    onClick={handleApprove}
                    disabled={approveMutation.isPending}
                    className="flex-1"
                  >
                    <CheckCircle2 className="w-4 h-4 mr-2" />
                    {approveMutation.isPending
                      ? "Processing..."
                      : "Accept Price & Checkout"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {request.status === "approved" && (
            <Card>
              <CardHeader>
                <CardTitle>Ready for Checkout</CardTitle>
                <CardDescription>
                  Your request has been approved. Complete your order now!
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  onClick={() => {
                    // Clear existing cart first
                    cartDispatch({ type: "CLEAR_CART" });

                    // Add request items to cart before redirecting
                    if (items && items.length > 0) {
                      items.forEach((item) => {
                        const today = new Date();
                        const daysInMonth = new Date(
                          today.getFullYear(),
                          today.getMonth() + 1,
                          0,
                        ).getDate();
                        const remainingDays = daysInMonth - today.getDate();

                        // Determine prices based on currency
                        let monthlyPriceInCents = 0;
                        let monthlyPriceAED = 0;
                        let monthlyPriceSAR = 0;
                        let proratedPriceInCents = 0;
                        let proratedPriceAED = 0;
                        let proratedPriceSAR = 0;

                        const unitPrice = item.unitPrice || 0;

                        if (request.currency.toLowerCase() === "aed") {
                          monthlyPriceAED = unitPrice;
                          proratedPriceAED = Math.round(
                            (monthlyPriceAED * remainingDays) / daysInMonth,
                          );
                        } else if (request.currency.toLowerCase() === "sar") {
                          monthlyPriceSAR = unitPrice;
                          proratedPriceSAR = Math.round(
                            (monthlyPriceSAR * remainingDays) / daysInMonth,
                          );
                        } else {
                          monthlyPriceInCents = unitPrice;
                          proratedPriceInCents = Math.round(
                            (monthlyPriceInCents * remainingDays) / daysInMonth,
                          );
                        }

                        // Create a mock product object that matches the cart structure
                        const mockProduct = {
                          id: item.id,
                          name:
                            item.customProductName ||
                            item.productName ||
                            "Custom Product",
                          imageUrl: "",
                          variants: [
                            {
                              id: 0,
                              productId: item.id,
                              storage: "0",
                              color: "custom",
                              condition: "new" as const,
                              price3Months: unitPrice,
                              price6Months: unitPrice,
                              price12Months: unitPrice,
                              price3MonthsSAR: unitPrice,
                              price6MonthsSAR: unitPrice,
                              price12MonthsSAR: unitPrice,
                              price3MonthsAED: unitPrice,
                              price6MonthsAED: unitPrice,
                              price12MonthsAED: unitPrice,
                              stock: item.quantity || 1,
                              createdAt: new Date().toISOString(),
                            },
                          ],
                        };

                        cartDispatch({
                          type: "ADD_ITEM",
                          payload: {
                            productId: item.id,
                            variantId: 0,
                            name:
                              item.customProductName ||
                              item.productName ||
                              "Custom Product",
                            imageUrl: "",
                            price: {
                              monthlyPrice: {
                                priceInCents: monthlyPriceInCents,
                                priceAED: monthlyPriceAED,
                                priceSAR: monthlyPriceSAR,
                              },
                              proratedPrice: {
                                priceInCents: proratedPriceInCents,
                                priceAED: proratedPriceAED,
                                priceSAR: proratedPriceSAR,
                              },
                            },
                            duration: item.duration || 3,
                            quantity: item.quantity || 1,
                            variant: {
                              storage: "0",
                              color: "custom",
                              condition: "new",
                            },
                            includeSecurityDeposit: false,
                            securityDepositAmount: 0,
                            product: mockProduct,
                          },
                        });
                      });

                      // Show success message
                      toast({
                        title: "Items Added to Cart",
                        description: `${items.length} item(s) have been added to your cart`,
                      });
                    }

                    // Small delay to ensure cart is saved to localStorage before redirect
                    setTimeout(() => {
                      setLocation("/checkout");
                    }, 100);
                  }}
                  className="w-full"
                >
                  <ShoppingCart className="w-4 h-4 mr-2" />
                  Proceed to Checkout
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
