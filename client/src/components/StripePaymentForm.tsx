import { useState, useEffect } from "react";
import { CardElement, useStripe, useElements } from "@stripe/react-stripe-js";
import { Button } from "./ui/button";
import { useCurrency } from "@/hooks/useCurrency";
import { apiRequest } from "@/lib/queryClient";
import { useCart } from "@/context/CartContext";
import { useToast } from "@/hooks/use-toast";
import mixpanel from "mixpanel-browser";
interface PaymentFormProps {
  amount: number;
  items: any[];
  billingDetails: any;
  useWallet: boolean;
  onSuccess: (result?: any) => void;
  onError: (error: string) => void;
}
export const StripePaymentForm = ({
  amount,
  items,
  billingDetails,
  useWallet,
  onSuccess,
  onError,
}: PaymentFormProps) => {
  const stripe = useStripe();
  const elements = useElements();
  const { currency } = useCurrency();
  const [isProcessing, setIsProcessing] = useState(false);
  const [savedCards, setSavedCards] = useState<any[]>([]);
  const [selectedCard, setSelectedCard] = useState<string>("");
  const [showNewCard, setShowNewCard] = useState(false);
  const [convertCODToStripe, setConvertCODToStripe] = useState(false);
  const [codOrders, setCodOrders] = useState<any[]>([]);
  const { dispatch } = useCart();
  const { toast } = useToast();

  useEffect(() => {
    // Fetch saved cards and COD orders when component mounts
    const fetchData = async () => {
      try {
        // Fetch saved cards
        const cardsResponse = await apiRequest("GET", "/api/payment-methods");
        if (cardsResponse.ok) {
          const cards = await cardsResponse.json();
          setSavedCards(cards);
          if (cards.length > 0) {
            setSelectedCard(cards[0].stripePaymentMethodId);
          } else {
            setShowNewCard(true);
          }
        }

        // Fetch COD orders only when in payment method mode (amount === 0)
        if (amount === 0) {
          const ordersResponse = await apiRequest("GET", "/api/user/orders");
          if (ordersResponse.ok) {
            const orders = await ordersResponse.json();
            const activeCodOrders = orders.filter(
              (order: any) => 
                order.paymentMethod === "cod" && 
                order.status !== "completed" && 
                order.status !== "cancelled" &&
                order.remainingPayments > 0
            );
            setCodOrders(activeCodOrders);
          }
        }
      } catch (error) {
        console.error("Error fetching data:", error);
      }
    };
    fetchData();
  }, [amount]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!stripe || !elements) {
      return;
    }
    // Track payment initiation
    mixpanel.track('Payment Initiated', {
      payment_method: 'stripe',
      amount: amount,
      currency: currency,
      is_saving_card: amount === 0,
      using_saved_card: !showNewCard && selectedCard,
      items_count: items.length
    });
    // Validate billing details before processing (except for amount === 0 which is just saving a card)
    if (amount !== 0) {
      if (!billingDetails.fullName?.trim()) {
        toast({
          variant: "destructive",
          title: "Missing Information",
          description: "Please enter your full name",
        });
        return;
      }

      if (!billingDetails.email?.trim()) {
        toast({
          variant: "destructive",
          title: "Missing Information",
          description: "Please enter your email address",
        });
        return;
      }

      if (!billingDetails.phone?.trim()) {
        toast({
          variant: "destructive",
          title: "Missing Information",
          description: "Please enter your phone number",
        });
        return;
      }

      if (!billingDetails.address?.trim()) {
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
    }
    setIsProcessing(true);

    try {
      // If we're in payment methods section (amount === 0), only save the card
      if (amount === 0) {
        const cardElement = elements.getElement(CardElement);
        if (!cardElement) {
          onError("Card element not found");
          return;
        }

        const result = await stripe.createPaymentMethod({
          type: "card",
          card: cardElement,
        });

        if (result.error) {
          onError(result.error.message);
          return;
        }

        const savePaymentMethod = await apiRequest("POST", "/api/save-payment-method", {
          paymentMethodId: result.paymentMethod.id,
          updateExistingSubscriptions: true, // Automatically update existing subscriptions
          convertCODToStripe: convertCODToStripe,
        });

        if (!savePaymentMethod.ok) {
          throw new Error("Failed to save card");
        }

        onSuccess();
        return;
      }

      // Handle payment processing
      let paymentMethodId;
      let isUsingSavedCard = false;

      if (!showNewCard && selectedCard) {
        // Use existing card
        paymentMethodId = selectedCard;
        isUsingSavedCard = true;
      } else {
        // Create new payment method only if using a new card
        const cardElement = elements.getElement(CardElement);
        if (!cardElement) {
          onError("Card element not found");
          return;
        }

        const result = await stripe.createPaymentMethod({
          type: "card",
          card: cardElement,
          billing_details: {
            name: billingDetails.fullName,
            email: billingDetails.email,
            phone: billingDetails.phone?.startsWith("+")
              ? billingDetails.phone
              : `+${billingDetails.phone}`,
            address: {
              city: billingDetails.city,
              country: billingDetails.country,
              line1: billingDetails.address,
              state: billingDetails.city,
              postal_code: null,
            },
          },
        });

        if (result.error) {
          onError(result.error.message);
          return;
        }
        paymentMethodId = result.paymentMethod.id;
        isUsingSavedCard = false;
      }

      const currencyCode = currency.toLowerCase();
      const totalAmount = items.reduce((sum, item) => {
        switch (currency) {
          case "AED":
            return sum + (item.price?.proratedPrice?.priceAED || 0);
          case "SAR":
            return sum + (item.price?.proratedPrice?.priceSAR || 0);
          default:
            return sum + (item.price?.proratedPrice?.priceInCents || 0);
        }
      }, 0);
      const monthlyAmount = items[0]?.price?.monthlyPrice?.priceInCents || 0;
      // Get promotion code from localStorage
      const promotionCode = localStorage.getItem('promotionCode');
      console.log('📦 Promotion code from localStorage:', promotionCode);
      
      const response = await apiRequest("POST", "/api/process-payment", {
        paymentMethodId: paymentMethodId,
        amount: totalAmount,
        items,
        billingDetails,
        saveCard: true,
        currency: currencyCode,
        monthlyAmount,
        rentalDuration: items[0]?.duration || 0,
        status: "pending",
        paymentMethod: "stripe",
        setupSubscription: true,
        isUsingSavedCard: isUsingSavedCard,
        promotionCode: promotionCode || undefined,
        useWallet: useWallet,
      });
      
      if (response.ok) {
        const result = await response.json();
        
        // Handle different payment scenarios
        if (result.requiresAction && result.paymentIntentClientSecret) {
        // Handle 3DS authentication if required
          console.log("🔐 3DS authentication required, opening verification...");
          mixpanel.track('3DS Authentication Required', {
            payment_method: 'stripe',
            amount: amount,
            currency: currency
          });
          const { error, paymentIntent } = await stripe.confirmCardPayment(
            result.paymentIntentClientSecret
          );

          if (error) {
            console.error("❌ 3DS authentication failed:", error);
            throw new Error(error.message);
          }

          if (paymentIntent.status === "succeeded") {
            console.log("✅ 3DS authentication successful, confirming with server...");
            mixpanel.track('3DS Authentication Succeeded', {
              payment_method: 'stripe',
              payment_intent_id: paymentIntent.id,
              amount: amount,
              currency: currency
            });
            // Payment succeeded - now create orders on server
            // Get promotion code from localStorage for 3DS confirmation
            const promotionCodeFor3DS = localStorage.getItem('promotionCode');
            console.log('📦 Promotion code for 3DS confirmation:', promotionCodeFor3DS);
            const confirmResponse = await apiRequest("POST", "/api/confirm-3ds-payment", {
              paymentIntentId: paymentIntent.id,
              paymentMethodId: paymentIntent.payment_method,
              items,
              billingDetails,
              currency: currencyCode,
              monthlyAmount,
              rentalDuration: items[0]?.duration || 0,
              saveCard: true, // Enable card saving
              setupSubscription: true, // Enable subscription creation
              promotionCode: promotionCodeFor3DS || undefined,
              useWallet: useWallet,
            });
            if (!confirmResponse.ok) {
              const errorData = await confirmResponse.json();
              throw new Error(errorData.message || "Failed to confirm payment with server");
            }

            const confirmResult = await confirmResponse.json();

            // Store order ID for rental agreement
            if (confirmResult.primaryOrderId) {
              localStorage.setItem("recentOrderId", confirmResult.primaryOrderId.toString());
              console.log("📝 Stored order ID for rental agreement:", confirmResult.primaryOrderId);
            }

            console.log("✅ Orders created successfully after 3DS:", confirmResult);
            mixpanel.track('Order Completed', {
              payment_method: 'stripe',
              currency: currency,
              amount: amount,
              items_count: items.length,
              order_ids: confirmResult.orders?.map((o: any) => o.id).join(','),
              required_3ds: true,
              promotion_code: localStorage.getItem('promotionCode') || null
            });
            // Clear cart after successful 3DS payment
            dispatch({ type: "CLEAR_CART" });
            // Trigger success callback with the confirmation result
            onSuccess(confirmResult);
            return;
          } else {
            throw new Error(`Payment verification incomplete. Status: ${paymentIntent.status}`);
          }
        } else if (result.error && result.error.includes("requires_action")) {
          // Handle case where off_session payment requires action
          throw new Error("Your saved card requires additional authentication. Please use a new card or contact support.");
        } else if (result.orders) {
          // Direct success without 3DS
          console.log("💳 Payment successful without 3DS:", result);

          // Store order ID for rental agreement
          if (result.primaryOrderId) {
            localStorage.setItem("recentOrderId", result.primaryOrderId.toString());
          }
        }

        // Store order ID for rental agreement access
        if (result.order?.id) {
          localStorage.setItem("recentOrderId", result.order.id.toString());
          console.log("Stored order ID in localStorage:", result.order.id);
        } else if (result.orders?.[0]?.id) {
          localStorage.setItem("recentOrderId", result.orders[0].id.toString());
          console.log(
            "Stored order ID in localStorage from orders array:",
            result.orders[0].id,
          );
        }
        // Clear cart after successful payment
        dispatch({ type: "CLEAR_CART" });
        onSuccess(result);
      } else {
        throw new Error("Payment failed");
      }
    } catch (err: any) {
      console.error("Payment Error:", err);
      mixpanel.track('Payment Error', {
        payment_method: 'stripe',
        error_message: err.message,
        error_type: err.response?.data?.error || 'unknown',
        currency: currency,
        amount: amount
      });
      let errorMessage =
        err.response?.data?.error ||
        err.response?.data?.details ||
        err.message ||
        "Payment failed";

      // Get detailed error message if available
      if (err.response?.data?.details?.message) {
        errorMessage = err.response.data.details.message;
      }
      // Check for various error conditions
      if (
        errorMessage.includes("cannot combine currencies") ||
        errorMessage.includes("cannot use multiple currencies")
      ) {
        onError(
          "You cannot use multiple currencies in the same account. Please use the same currency (USD) as your existing subscription.",
        );
      } else if (err.response?.data?.details?.message) {
        // Show detailed error from server
        onError(err.response.data.details.message);
      } else if (err.response?.status === 500) {
        onError(`Payment processed but subscription failed: ${errorMessage}`);
      } else {
        onError(errorMessage || "An error occurred during payment processing");
      }
      // Handle partial success case
      if (err.response?.data?.paymentSucceeded) {
        toast({
          variant: "warning",
          title: "Partial Success",
          description:
            "Payment processed but subscription setup failed. Please contact support.",
        });
        onSuccess();
      }
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {savedCards.length > 0 && !showNewCard && (
        <div className="space-y-3">
          <h3 className="font-medium">Saved Cards</h3>
          <div className="flex flex-col gap-2">
            {savedCards.map((card, index) => (
              <label
                key={`${card.stripePaymentMethodId}-${index}`}
                className="flex items-center space-x-2 p-2 border rounded"
              >
                <input
                  type="radio"
                  name="savedCard"
                  value={card.stripePaymentMethodId}
                  checked={selectedCard === card.stripePaymentMethodId}
                  onChange={(e) => setSelectedCard(e.target.value)}
                />
                <div className="flex flex-col">
                  <span className="font-medium">
                    {card.brand.charAt(0).toUpperCase() + card.brand.slice(1)}{" "}
                    •••• {card.last4}
                  </span>
                  <span className="text-sm text-gray-500">
                    Expires {card.expMonth.toString().padStart(2, "0")}/
                    {card.expYear}
                  </span>
                </div>
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowNewCard(true)}
            className="text-sm text-blue-600 hover:text-blue-800"
          >
            Use a new card
          </button>
        </div>
      )}

      {(showNewCard || savedCards.length === 0) && (
        <div className="p-3 border rounded-md">
          <CardElement
            options={{
              style: {
                base: {
                  fontSize: "16px",
                  color: "#424770",
                  "::placeholder": {
                    color: "#aab7c4",
                  },
                },
                invalid: {
                  color: "#9e2146",
                },
              },
              hidePostalCode: true,
            }}
          />
        </div>
      )}

      {/* COD Conversion Checkbox - only show when adding payment method and there are COD orders */}
      {amount === 0 && codOrders.length > 0 && (
        <div className="space-y-3 p-4 border rounded-md bg-blue-50">
          <div className="flex items-center space-x-2">
            <input
              type="checkbox"
              id="convertCOD"
              checked={convertCODToStripe}
              onChange={(e) => setConvertCODToStripe(e.target.checked)}
              className="rounded"
            />
            <label htmlFor="convertCOD" className="text-sm font-medium">
              Convert my {codOrders.length} active COD order{codOrders.length > 1 ? 's' : ''} to Stripe subscription{codOrders.length > 1 ? 's' : ''}
            </label>
          </div>
          <div className="text-xs text-gray-600">
            <p>This will:</p>
            <ul className="list-disc list-inside ml-2">
              <li>Convert all your active COD orders to use this card for automatic monthly billing</li>
              <li>Create Stripe subscriptions for seamless payments</li>
              <li>Maintain your current billing schedule</li>
              <li>No additional charges will be made immediately</li>
            </ul>
          </div>
          {convertCODToStripe && (
            <div className="bg-yellow-50 p-2 rounded text-xs text-yellow-800">
              <strong>Orders to be converted:</strong>
              <ul className="mt-1">
                {codOrders.map((order) => {
                  const items = typeof order.items === 'string' ? JSON.parse(order.items) : order.items;
                  return (
                    <li key={order.id}>
                      Order #{order.id} - {items[0]?.name} ({order.remainingPayments} payments remaining)
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      <Button
        type="submit"
        className="w-full"
        disabled={!stripe || isProcessing}
      >
        {isProcessing
          ? amount === 0
            ? "Saving..."
            : "Processing..."
          : amount === 0
            ? "Save Card"
            : "Complete Order"}
      </Button>
    </form>
  );
};