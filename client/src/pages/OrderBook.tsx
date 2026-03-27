
import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { useCart } from "@/context/CartContext";
import { useToast } from "@/hooks/use-toast";
import MainLayout from "@/components/layout/MainLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import PriceDisplay from "@/components/PriceDisplay";
import { Package, ShoppingCart, Trash2, Calendar, ArrowRight } from "lucide-react";

interface OrderBookEntry {
  id: number;
  type: "bundle" | "product";
  bundleId?: number;
  bundleName?: string;
  bundleDescription?: string;
  bundleImage?: string;
  productId?: number;
  productName?: string;
  productImage?: string;
  items?: Array<{
    productId: number;
    productName: string;
    quantity: number;
    originalQuantity?: number;
  }>;
  selectedDuration: number;
  pricing: {
    priceInCents: number;
    priceAED: number;
    priceSAR: number;
  };
  addedAt: string;
}

const OrderBook = () => {
  const [orderBookItems, setOrderBookItems] = useState<OrderBookEntry[]>([]);
  const { isAuthenticated } = useAuth();
  const { dispatch } = useCart();
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!isAuthenticated) {
      setLocation("/login?redirect=/order-book");
      return;
    }

    // Load order book from localStorage
    const savedOrderBook = JSON.parse(localStorage.getItem("orderBook") || "[]");
    setOrderBookItems(savedOrderBook);
  }, [isAuthenticated, setLocation]);

  const removeFromOrderBook = (entryId: number) => {
    const updatedOrderBook = orderBookItems.filter(item => item.id !== entryId);
    setOrderBookItems(updatedOrderBook);
    localStorage.setItem("orderBook", JSON.stringify(updatedOrderBook));
    
    toast({
      title: "Removed from Order Book",
      description: "Item has been removed from your order book",
    });
  };

  const moveToCart = (entry: OrderBookEntry) => {
    if (entry.type === "bundle") {
      // For bundles, we need to recreate the bundle structure for the cart
      const today = new Date();
      const daysInMonth = new Date(
        today.getFullYear(),
        today.getMonth() + 1,
        0,
      ).getDate();
      const remainingDays = daysInMonth - today.getDate();

      const proratedPrice = {
        priceInCents: Math.round(
          (entry.pricing.priceInCents * remainingDays) / daysInMonth,
        ),
        priceAED: Math.round(
          (entry.pricing.priceAED * remainingDays) / daysInMonth,
        ),
        priceSAR: Math.round(
          (entry.pricing.priceSAR * remainingDays) / daysInMonth,
        ),
      };

      dispatch({
        type: "ADD_ITEM",
        payload: {
          productId: entry.bundleId!,
          variantId: 0,
          name: `Bundle: ${entry.bundleName}`,
          price: {
            monthlyPrice: entry.pricing,
            proratedPrice: proratedPrice,
          },
          duration: entry.selectedDuration,
          quantity: 1,
          variant: {
            storage: "Bundle",
            color: "Bundle",
            condition: "new",
          },
        },
      });
    }

    // Remove from order book after adding to cart
    removeFromOrderBook(entry.id);

    toast({
      title: "Moved to Cart",
      description: `${entry.bundleName || entry.productName} has been moved to your cart`,
    });

    setLocation("/cart");
  };

  const clearOrderBook = () => {
    setOrderBookItems([]);
    localStorage.removeItem("orderBook");
    toast({
      title: "Order Book Cleared",
      description: "All items have been removed from your order book",
    });
  };

  if (!isAuthenticated) {
    return null;
  }

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-4xl font-bold mb-2">Order Book</h1>
            <p className="text-gray-600">
              Items you've saved for later consideration
            </p>
          </div>
          {orderBookItems.length > 0 && (
            <Button
              variant="outline"
              onClick={clearOrderBook}
              className="text-red-600 border-red-300 hover:bg-red-50"
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Clear All
            </Button>
          )}
        </div>

        {orderBookItems.length === 0 ? (
          <Card className="text-center py-12">
            <CardContent>
              <Package className="h-16 w-16 text-gray-400 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-gray-600 mb-2">
                Your order book is empty
              </h3>
              <p className="text-gray-500 mb-6">
                Save bundles and products you're interested in for easy access later
              </p>
              <div className="space-x-4">
                <Link href="/bundles">
                  <Button>Browse Bundles</Button>
                </Link>
                <Link href="/products">
                  <Button variant="outline">Browse Products</Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {orderBookItems.map((entry) => (
              <Card key={entry.id} className="border border-gray-200 hover:shadow-md transition-shadow">
                <CardHeader className="pb-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <Badge 
                        variant={entry.type === "bundle" ? "default" : "secondary"}
                        className="mb-2"
                      >
                        {entry.type === "bundle" ? "Bundle" : "Product"}
                      </Badge>
                      <CardTitle className="text-lg font-semibold line-clamp-2">
                        {entry.bundleName || entry.productName}
                      </CardTitle>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeFromOrderBook(entry.id)}
                      className="text-red-500 hover:text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Bundle Image */}
                  {(entry.bundleImage || entry.productImage) && (
                    <div className="bg-gray-50 rounded-lg p-4 h-32 flex items-center justify-center">
                      <img
                        src={entry.bundleImage || entry.productImage}
                        alt={entry.bundleName || entry.productName}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                  )}

                  {/* Bundle Items */}
                  {entry.type === "bundle" && entry.items && (
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-gray-700">Includes:</p>
                      <div className="space-y-1">
                        {entry.items.slice(0, 3).map((item, index) => (
                          <div key={index} className="text-xs text-gray-600 flex items-center gap-1">
                            <span className="w-1 h-1 bg-purple-500 rounded-full"></span>
                            {item.quantity}x {item.productName}
                          </div>
                        ))}
                        {entry.items.length > 3 && (
                          <div className="text-xs text-gray-500">
                            +{entry.items.length - 3} more items
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Duration */}
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <Calendar className="h-4 w-4" />
                    <span>{entry.selectedDuration} month{entry.selectedDuration !== 1 ? 's' : ''} rental</span>
                  </div>

                  {/* Pricing */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Monthly Price:</span>
                      <PriceDisplay
                        priceInCents={entry.pricing.priceInCents}
                        priceAED={entry.pricing.priceAED}
                        priceSAR={entry.pricing.priceSAR}
                        period="month"
                        size="sm"
                      />
                    </div>
                  </div>

                  {/* Added Date */}
                  <div className="text-xs text-gray-500">
                    Added {new Date(entry.addedAt).toLocaleDateString()}
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2 pt-2">
                    <Button
                      onClick={() => moveToCart(entry)}
                      className="flex-1 bg-purple-600 hover:bg-purple-700"
                      size="sm"
                    >
                      <ShoppingCart className="mr-2 h-4 w-4" />
                      Move to Cart
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      asChild
                    >
                      <Link href={entry.type === "bundle" ? `/bundles/${entry.bundleId}` : `/products/${entry.productId}`}>
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </MainLayout>
  );
};

export default OrderBook;
