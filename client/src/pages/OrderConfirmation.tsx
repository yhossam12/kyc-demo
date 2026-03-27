import { useLocation, useSearch } from "wouter";
import { useEffect, useState } from "react";
import MainLayout from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle2, FileText, AlertCircle, Building2, Shield, Smartphone, Package, HelpCircle } from "lucide-react";
interface OrderConfirmationProps {
  orders?: any[];
}
  const OrderConfirmation = ({ orders }: OrderConfirmationProps) => {
  const [, setLocation] = useLocation();
  const searchString = useSearch();
  const [recentOrderId, setRecentOrderId] = useState<string | null>(null);

  // Parse query params
  const params = new URLSearchParams(searchString);
  const paymentMethodParam = params.get("method");
  const orderIdParam = params.get("orderId");
  const isDirectDebit = paymentMethodParam === "direct_debit";

  useEffect(() => {
    // Get order ID from localStorage for Stripe payments
    const storedOrderId = localStorage.getItem("recentOrderId");
    if (storedOrderId) {
      setRecentOrderId(storedOrderId);
    }
    }, [orders]);
  // Determine the order ID to use
    const orderIdForAgreement = orderIdParam || orders?.[0]?.id || recentOrderId;

  // Direct Debit confirmation view
  if (isDirectDebit) {
    return (
      <MainLayout>
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-2xl mx-auto space-y-6">
            {/* Success Card — Direct Debit */}
            <Card>
              <CardContent className="p-8 text-center">
                <CheckCircle2 className="w-16 h-16 text-green-500 mx-auto mb-4" />
                <h1 className="text-2xl font-bold mb-2">Order #{orderIdForAgreement} Confirmed</h1>
                <p className="text-gray-600 mb-2">
                  Your order has been successfully captured.
                </p>
                <div className="inline-flex items-center gap-1.5 bg-green-50 text-green-700 text-sm font-medium px-3 py-1 rounded-full mb-4">
                  <Shield className="w-3.5 h-3.5" />
                  No security deposit charged
                </div>
              </CardContent>
            </Card>

            {/* Next Steps Card — Direct Debit */}
            <Card className="border-blue-200 bg-blue-50">
              <CardHeader>
                <CardTitle className="flex items-center text-blue-800">
                  <Building2 className="w-5 h-5 mr-2" />
                  What Happens Next
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="flex items-center justify-center w-7 h-7 rounded-full bg-blue-100 text-blue-700 text-sm font-bold flex-shrink-0">1</div>
                  <div>
                    <p className="font-medium text-gray-900 flex items-center gap-1.5">
                      <Smartphone className="w-4 h-4 text-blue-600" />
                      You'll receive an SMS
                    </p>
                    <p className="text-sm text-gray-600">
                      A link will be sent to your registered phone number within the next few minutes.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="flex items-center justify-center w-7 h-7 rounded-full bg-blue-100 text-blue-700 text-sm font-bold flex-shrink-0">2</div>
                  <div>
                    <p className="font-medium text-gray-900 flex items-center gap-1.5">
                      <Shield className="w-4 h-4 text-blue-600" />
                      Sign in via UAE Pass
                    </p>
                    <p className="text-sm text-gray-600">
                      Use your government-verified UAE Pass identity to accept the direct debit agreement. This typically takes 2 minutes.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="flex items-center justify-center w-7 h-7 rounded-full bg-blue-100 text-blue-700 text-sm font-bold flex-shrink-0">3</div>
                  <div>
                    <p className="font-medium text-gray-900 flex items-center gap-1.5">
                      <Package className="w-4 h-4 text-blue-600" />
                      Your devices will be prepared
                    </p>
                    <p className="text-sm text-gray-600">
                      Once the mandate is confirmed, your devices will be prepared for delivery within 48 hours.
                    </p>
                  </div>
                </div>
                <div className="mt-4 p-3 bg-white/60 rounded-lg border border-blue-100">
                  <p className="text-xs text-gray-500 flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5" />
                    Questions? Email us at care@revent.store or WhatsApp us at +971 50 141 6922
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Actions Card */}
            <Card>
              <CardContent className="p-6">
                <Button
                  onClick={() => setLocation("/my-account")}
                  className="w-full"
                  size="lg"
                >
                  View My Orders
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </MainLayout>
    );
  }

  // Default confirmation view (Stripe/COD)
  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-2xl mx-auto space-y-6">
          {/* Success Card */}
          <Card>
            <CardContent className="p-8 text-center">
              <CheckCircle2 className="w-16 h-16 text-green-500 mx-auto mb-4" />
              <h1 className="text-2xl font-bold mb-4">Order Confirmed!</h1>
              <p className="text-gray-600 mb-6">
                Thank you for your order. We will process it shortly.
              </p>
              {orderIdForAgreement && (
                <p className="text-sm text-blue-600 mb-4">
                  Order ID: #{orderIdForAgreement}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Rental Agreement Card */}
          {orderIdForAgreement && (
            <Card className="border-orange-200 bg-orange-50">
              <CardHeader>
                <CardTitle className="flex items-center text-orange-800">
                  <AlertCircle className="w-5 h-5 mr-2" />
                  Important: Sign Your Rental Agreement
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-orange-700 mb-4">
                  To complete your order and begin using your rented devices,
                  you must sign the rental agreement. This is a required step
                  for all device rentals.
                </p>
                <Button
                  onClick={() =>
                    setLocation(
                      `/rental-agreement?orderId=${orderIdForAgreement}`,
                    )
                  }
                  className="w-full bg-orange-600 hover:bg-orange-700"
                  size="lg"
                >
                  <FileText className="w-4 h-4 mr-2" />
                  Sign Rental Agreement Now
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Actions Card */}
          <Card>
            <CardContent className="p-6">
              <div className="flex flex-col sm:flex-row gap-4">
                <Button
                  onClick={() => setLocation("/products")}
                  variant="outline"
                  className="flex-1"
                >
                  Continue Shopping
                </Button>
                <Button
                  onClick={() => setLocation("/my-account")}
                  className="flex-1"
                >
                  View My Orders
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </MainLayout>
  );
};

export default OrderConfirmation;
