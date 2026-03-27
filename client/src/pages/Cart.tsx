import { useState } from "react";
import { Link } from "wouter";
import MainLayout from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  useCart,
  calculateMonthlyPrice,
  calculateProratedPrice,
  calculateTax,
  calculateTotalDueToday,
  TAX_RATES,
} from "@/context/CartContext";
import { useCurrency } from "@/hooks/useCurrency";
import PriceDisplay from "@/components/PriceDisplay";
import ProductImage from "@/components/ProductImages";
import { Trash2, ShoppingBag } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const Cart = () => {
  const { state: cart, dispatch } = useCart();
  const { currency } = useCurrency();

  const handleRemoveItem = (cartItemId: string) => {
    dispatch({ type: "REMOVE_ITEM", payload: cartItemId });
  };

  const handleUpdateDuration = (productId: number, newDuration: string) => {
    dispatch({
      type: "UPDATE_DURATION",
      payload: {
        productId,
        duration: parseInt(newDuration),
      },
    });
  };

  const getItemQuantity = (item: any) => Number(item.quantity) || 1;

  const monthlyTotal = cart.items.reduce(
    (sum, item) => sum + (item.price?.monthlyPrice?.priceInCents || 0),
    0,
  );

  const proratedTotal = cart.items.reduce(
    (sum, item) => sum + (item.price?.proratedPrice?.priceInCents || 0),
    0,
  );

  const taxAmount = calculateTax(proratedTotal, "USD");
  const totalDueToday = calculateTotalDueToday(proratedTotal, "USD");

  console.log("Cart items:", cart.items);
  console.log("Prorated total:", proratedTotal);
  console.log("Tax amount:", taxAmount);
  console.log("Total due today:", totalDueToday);

  if (cart.items.length === 0) {
    return (
      <MainLayout>
        <div className="container mx-auto px-4 py-8">
          <Card>
            <CardContent className="p-6 text-center">
              <ShoppingBag className="h-12 w-12 mx-auto mb-4 text-gray-400" />
              <h2 className="text-xl font-semibold mb-4">Your cart is empty</h2>
              <p className="text-gray-500 mb-6">
                Add some products to your cart and they will show up here
              </p>
              <Link href="/products">
                <Button>Browse Products</Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold mb-8">Shopping Cart</h1>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2">
            <Card>
              <CardContent className="p-6">
                {cart.items.map((item) => (
                  <div
                    key={item.productId}
                    className="flex flex-col md:flex-row items-start md:items-center justify-between py-4 border-b last:border-0"
                  >
                    {(item.imageUrl || item.product?.imageUrl || item.variantId !== 0) && (
                      <div className="w-20 h-20 rounded-lg overflow-hidden bg-gray-100 m-5">
                        <ProductImage
                          src={item.imageUrl || item.product?.imageUrl || ""}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="flex-1">
                      <h3 className="font-semibold mb-1">{item.name}</h3>
                      <div className="space-y-2 mb-2">
                        <div className="flex gap-2">
                          {/* Product Variants */}
                          {/* Only product name if bundle */}
                          {item.product && item.product.variants && (
                            <>
                              <Select
                                value={item.variant.storage}
                                onValueChange={(value) => {
                                  // Find first available variant with selected storage
                                  const availableVariant =
                                    item.product.variants.find(
                                      (v) => v.storage === value,
                                    );

                                  if (availableVariant) {
                                    dispatch({
                                      type: "UPDATE_VARIANT",
                                      payload: {
                                        productId: item.productId,
                                        variant: {
                                          storage: value,
                                          color: availableVariant.color,
                                          condition: availableVariant.condition,
                                        },
                                      },
                                    });
                                  }
                                }}
                              >
                                <SelectTrigger className="w-[120px]">
                                  <SelectValue placeholder="Storage" />
                                </SelectTrigger>
                                <SelectContent>
                                  {Array.from(
                                    new Set(
                                      item.product.variants.map(
                                        (v) => v.storage,
                                      ),
                                    ),
                                  ).map((storage) => (
                                    <SelectItem key={storage} value={storage}>
                                      {storage}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>

                              <Select
                                value={item.variant.color}
                                onValueChange={(value) =>
                                  dispatch({
                                    type: "UPDATE_VARIANT",
                                    payload: {
                                      productId: item.productId,
                                      variant: {
                                        ...item.variant,
                                        color: value,
                                      },
                                    },
                                  })
                                }
                              >
                                <SelectTrigger className="w-[120px]">
                                  <SelectValue placeholder="Color" />
                                </SelectTrigger>
                                <SelectContent>
                                  {Array.from(
                                    new Set(
                                      item.product.variants
                                        .filter(
                                          (v) =>
                                            v.storage === item.variant.storage,
                                        )
                                        .map((v) => v.color),
                                    ),
                                  ).map((color) => (
                                    <SelectItem key={color} value={color}>
                                      {color}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>

                              <Select
                                value={item.variant.condition}
                                onValueChange={(value) =>
                                  dispatch({
                                    type: "UPDATE_VARIANT",
                                    payload: {
                                      productId: item.productId,
                                      variant: {
                                        ...item.variant,
                                        condition: value,
                                      },
                                    },
                                  })
                                }
                              >
                                <SelectTrigger className="w-[120px]">
                                  <SelectValue placeholder="Condition" />
                                </SelectTrigger>
                                <SelectContent>
                                  {Array.from(
                                    new Set(
                                      item.product.variants
                                        .filter(
                                          (v) =>
                                            v.storage ===
                                              item.variant.storage &&
                                            v.color === item.variant.color,
                                        )
                                        .map((v) => v.condition),
                                    ),
                                  ).map((condition) => (
                                    <SelectItem
                                      key={condition}
                                      value={condition}
                                    >
                                      {condition}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </>
                          )}
                        </div>
                      </div>
                      {item.variantId !== 0 && (
                        <div className="flex items-center gap-4 mb-4 md:mb-0">
                          <Select
                            value={String(item.quantity || 1)}
                            onValueChange={(value) => {
                              dispatch({
                                type: "UPDATE_QUANTITY",
                                payload: {
                                  cartItemId: item.cartItemId,
                                  quantity: parseInt(value),
                                },
                              });
                            }}
                          >
                            <SelectTrigger className="w-[100px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {Array.from({ length: 10 }, (_, i) => (
                                <SelectItem
                                  key={i + 1}
                                  value={(i + 1).toString()}
                                >
                                  {i + 1}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Select
                            value={item.duration.toString()}
                            onValueChange={(value) => {
                              const selectedVariant =
                                item.product?.variants.find(
                                  (v) =>
                                    v.storage === item.variant.storage &&
                                    v.color === item.variant.color &&
                                    v.condition === item.variant.condition,
                                );

                              if (selectedVariant) {
                                const duration = parseInt(value);
                                let monthlyPrice;

                                switch (duration) {
                                  case 6:
                                    monthlyPrice = {
                                      priceInCents:
                                        selectedVariant.price6Months,
                                      priceAED: selectedVariant.price6MonthsAED,
                                      priceSAR: selectedVariant.price6MonthsSAR,
                                    };
                                    break;
                                  case 12:
                                    monthlyPrice = {
                                      priceInCents:
                                        selectedVariant.price12Months,
                                      priceAED:
                                        selectedVariant.price12MonthsAED,
                                      priceSAR:
                                        selectedVariant.price12MonthsSAR,
                                    };
                                    break;
                                  default:
                                    monthlyPrice = {
                                      priceInCents:
                                        selectedVariant.price3Months,
                                      priceAED: selectedVariant.price3MonthsAED,
                                      priceSAR: selectedVariant.price3MonthsSAR,
                                    };
                                }

                                const today = new Date();
                                const daysInMonth = new Date(
                                  today.getFullYear(),
                                  today.getMonth() + 1,
                                  0,
                                ).getDate();
                                const remainingDays =
                                  daysInMonth - today.getDate();

                                // Apply quantity to prices
                                const finalMonthlyPrice = {
                                  priceInCents:
                                    monthlyPrice.priceInCents * item.quantity,
                                  priceAED:
                                    monthlyPrice.priceAED * item.quantity,
                                  priceSAR:
                                    monthlyPrice.priceSAR * item.quantity,
                                };

                                const proratedPrice = {
                                  priceInCents: Math.round(
                                    (monthlyPrice.priceInCents *
                                      item.quantity *
                                      remainingDays) /
                                      daysInMonth,
                                  ),
                                  priceAED: Math.round(
                                    (monthlyPrice.priceAED *
                                      item.quantity *
                                      remainingDays) /
                                      daysInMonth,
                                  ),
                                  priceSAR: Math.round(
                                    (monthlyPrice.priceSAR *
                                      item.quantity *
                                      remainingDays) /
                                      daysInMonth,
                                  ),
                                };

                                dispatch({
                                  type: "UPDATE_DURATION",
                                  payload: {
                                    productId: item.productId,
                                    duration,
                                    price: {
                                      monthlyPrice: finalMonthlyPrice,
                                      proratedPrice,
                                    },
                                  },
                                });
                              }
                            }}
                          >
                            <SelectTrigger className="w-[140px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="3">3 Months</SelectItem>
                              <SelectItem value="6">6 Months</SelectItem>
                              <SelectItem value="12">12 Months</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRemoveItem(item.cartItemId)}
                      className="mr-5"
                    >
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                    <div className="text-right mt-4 md:mt-0">
                      <div className="text-sm text-gray-500 mb-1">
                        First Month (Prorated):{" "}
                        <PriceDisplay
                          priceInCents={item.price.proratedPrice.priceInCents}
                          priceAED={item.price.proratedPrice.priceAED}
                          priceSAR={item.price.proratedPrice.priceSAR}
                          period="once"
                        />
                      </div>
                      <div>
                        Monthly:{" "}
                        <PriceDisplay
                          priceInCents={item.price.monthlyPrice.priceInCents}
                          priceAED={item.price.monthlyPrice.priceAED}
                          priceSAR={item.price.monthlyPrice.priceSAR}
                          period="month"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <div>
            <Card>
              <CardContent className="p-6">
                <h2 className="text-xl font-semibold mb-4">Order Summary</h2>
                <div className="space-y-4">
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

                    return securityDepositTotals.USD > 0 ||
                      securityDepositTotals.AED > 0 ||
                      securityDepositTotals.SAR > 0 ? (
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
                        (TAX_RATES[currency as keyof typeof TAX_RATES] || 0) *
                        100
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

                <Link href="/checkout">
                  <Button className="w-full mt-6">Proceed to Checkout</Button>
                </Link>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </MainLayout>
  );
};

export default Cart;
