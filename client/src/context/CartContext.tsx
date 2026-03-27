import {
  createContext,
  useContext,
  useReducer,
  ReactNode,
  useEffect,
} from "react";

interface CartItem {
  cartItemId: string;
  productId: number;
  variantId: number;
  name: string;
  imageUrl?: string;
  quantity: number;
  price: {
    monthlyPrice: {
      priceInCents: number;
      priceAED: number;
      priceSAR: number;
    };
    proratedPrice: {
      priceInCents: number;
      priceAED: number;
      priceSAR: number;
    };
  };
  duration: number;
  variant: {
    storage: string;
    color: string;
    condition: string;
  };
  includeSecurityDeposit?: boolean;
  securityDepositAmount?: number;
  product?: {
    imageUrl?: string;
    variants: Array<{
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
    }>;
  };
}

interface CartState {
  items: CartItem[];
}

type CartAction =
  | { type: "ADD_ITEM"; payload: Omit<CartItem, "cartItemId"> }
  | { type: "REMOVE_ITEM"; payload: string }
  | {
      type: "UPDATE_DURATION";
      payload: { productId: number; duration: number; price?: any };
    }
  | {
      type: "UPDATE_VARIANT";
      payload: {
        productId: number;
        variant: { storage: string; color: string; condition: string };
      };
    }
  | { type: "CLEAR_CART" }
  | {
type: "UPDATE_QUANTITY";
    payload: { cartItemId: string; quantity: number };
  }
| { type: "LOAD_CART"; payload: CartState };

const CartContext = createContext<
  | {
      state: CartState;
      dispatch: React.Dispatch<CartAction>;
    }
  | undefined
>(undefined);

export const TAX_RATES = {
  USD: 0.1, // 10%
  AED: 0.05, // 5%
  SAR: 0.15, // 15%
} as const;

export type TaxRates = typeof TAX_RATES;

export const calculateProratedPrice = (
  monthlyPrice: number,
  quantity: number = 1,
) => {
  const today = new Date();
  const daysInMonth = new Date(
    today.getFullYear(),
    today.getMonth() + 1,
    0,
  ).getDate();
  const remainingDays = daysInMonth - today.getDate();
  return Math.round((monthlyPrice * remainingDays) / daysInMonth);
};

export const calculateTax = (amount: number, currency: string) => {
  const taxRate =
    TAX_RATES[currency.toUpperCase() as keyof typeof TAX_RATES] || 0;
  return Math.round(amount * taxRate * 100) / 100;
};

export const calculateTotalDueToday = (
  proratedAmount: number,
  currency: string,
) => {
  const tax = calculateTax(proratedAmount, currency.toUpperCase());
  return proratedAmount + tax;
};

export const calculateMonthlyPrice = (
  basePrice: number,
  quantity: number = 1,
) => {
  return basePrice * quantity;
};

const cartReducer = (state: CartState, action: CartAction): CartState => {
  switch (action.type) {
    case "ADD_ITEM":
      const basePrice = action.payload.price;
      return {
        ...state,
        items: [
          ...state.items,
          {
            ...action.payload,
            cartItemId: crypto.randomUUID(),
            quantity: action.payload.quantity || 1,
            price: {
              monthlyPrice: {
                priceInCents: basePrice.monthlyPrice.priceInCents,
                priceAED: basePrice.monthlyPrice.priceAED,
                priceSAR: basePrice.monthlyPrice.priceSAR,
              },
              proratedPrice: {
                priceInCents: basePrice.proratedPrice.priceInCents,
                priceAED: basePrice.proratedPrice.priceAED,
                priceSAR: basePrice.proratedPrice.priceSAR,
              },
            },
          },
        ],
      };
    case "REMOVE_ITEM":
      return {
        ...state,
        items: state.items.filter((item) => item.cartItemId !== action.payload),
      };
    case "UPDATE_DURATION":
      return {
        ...state,
        items: state.items.map((item) =>
          item.productId === action.payload.productId
            ? {
                ...item,
                duration: action.payload.duration,
                price: action.payload.price || item.price,
              }
            : item,
        ),
      };
    case "UPDATE_VARIANT":
      return {
        ...state,
        items: state.items.map((item) => {
          if (item.productId === action.payload.productId) {
            const selectedVariant = item.product?.variants.find(
              (v) =>
                v.storage === action.payload.variant.storage &&
                v.color === action.payload.variant.color &&
                v.condition === action.payload.variant.condition,
            );

            if (selectedVariant) {
              let monthlyPrice, proratedPrice;
              const today = new Date();
              const daysInMonth = new Date(
                today.getFullYear(),
                today.getMonth() + 1,
                0,
              ).getDate();
              const remainingDays = daysInMonth - today.getDate();

              switch (item.duration) {
                case 6:
                  monthlyPrice = {
                    priceInCents: selectedVariant.price6Months,
                    priceAED: selectedVariant.price6MonthsAED,
                    priceSAR: selectedVariant.price6MonthsSAR,
                  };
                  break;
                case 12:
                  monthlyPrice = {
                    priceInCents: selectedVariant.price12Months,
                    priceAED: selectedVariant.price12MonthsAED,
                    priceSAR: selectedVariant.price12MonthsSAR,
                  };
                  break;
                default:
                  monthlyPrice = {
                    priceInCents: selectedVariant.price3Months,
                    priceAED: selectedVariant.price3MonthsAED,
                    priceSAR: selectedVariant.price3MonthsSAR,
                  };
              }

              // Apply quantity to the prices
              const finalMonthlyPrice = {
                priceInCents: monthlyPrice.priceInCents * item.quantity,
                priceAED: monthlyPrice.priceAED * item.quantity,
                priceSAR: monthlyPrice.priceSAR * item.quantity,
              };

              proratedPrice = {
                priceInCents: Math.round(
                  (monthlyPrice.priceInCents * item.quantity * remainingDays) /
                    daysInMonth,
                ),
                priceAED: Math.round(
                  (monthlyPrice.priceAED * item.quantity * remainingDays) /
                    daysInMonth,
                ),
                priceSAR: Math.round(
                  (monthlyPrice.priceSAR * item.quantity * remainingDays) /
                    daysInMonth,
                ),
              };

              return {
                ...item,
                variant: action.payload.variant,
                price: {
                  monthlyPrice: finalMonthlyPrice,
                  proratedPrice,
                },
              };
            }
          }
          return item;
        }),
      };
    case "CLEAR_CART":
      return {
        ...state,
        items: [],
      };
    case "UPDATE_QUANTITY":
      return {
        ...state,
        items: state.items.map((item) => {
          if (item.cartItemId === action.payload.cartItemId) {
            const quantity = action.payload.quantity;
            const selectedVariant = item.product?.variants.find(
              (v) =>
                v.storage === item.variant.storage &&
                v.color === item.variant.color &&
                v.condition === item.variant.condition,
            );

            if (selectedVariant) {
              let baseMonthlyPrice;
              const today = new Date();
              const daysInMonth = new Date(
                today.getFullYear(),
                today.getMonth() + 1,
                0,
              ).getDate();
              const remainingDays = daysInMonth - today.getDate();

              switch (item.duration) {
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

              const proratedPrice = {
                priceInCents: Math.round(
                  (baseMonthlyPrice.priceInCents * quantity * remainingDays) /
                    daysInMonth,
                ),
                priceAED: Math.round(
                  (baseMonthlyPrice.priceAED * quantity * remainingDays) /
                    daysInMonth,
                ),
                priceSAR: Math.round(
                  (baseMonthlyPrice.priceSAR * quantity * remainingDays) /
                    daysInMonth,
                ),
              };

              return {
                ...item,
                quantity,
                price: {
                  monthlyPrice,
                  proratedPrice,
                },
              };
            }
          }
          return item;
        }),
      };
      case "LOAD_CART":
      // Ensure we return a new object reference to trigger re-render
      return {
        ...action.payload,
        items: [...(action.payload.items || [])],
      };
    default:
      return state;
  }
};

export const CartProvider = ({ children }: { children: ReactNode }) => {
  const [state, dispatch] = useReducer(cartReducer, { items: [] }, () => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("cart");
      const parsed = saved ? JSON.parse(saved) : { items: [] };
      //console.log("Cart loaded from localStorage:", parsed);
      return parsed;
    }
    return { items: [] };
  });

  useEffect(() => {
    //console.log("Cart state updated:", state);
    if (state.items.length > 0) {
      localStorage.setItem("cart", JSON.stringify(state));
    } else {
      localStorage.removeItem("cart");
    }
    // Sync cart to backend if user is logged in
  const syncCartToBackend = async () => {
      const token = localStorage.getItem("authToken");
      if (token) {
        try {
          const promotionCode = localStorage.getItem("promotionCode");
          await fetch("/api/user/sync-cart", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              cart: state,
              promotionCode: promotionCode || null,
            }),
          });
        } catch (error) {
          console.error("Error syncing cart to backend:", error);
        }
      }
    };

    syncCartToBackend();
  }, [state]);
  return (
    <CartContext.Provider value={{ state, dispatch }}>
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
};
