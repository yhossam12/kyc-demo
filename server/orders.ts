import express from "express";
type Request = express.Request;
type Response = express.Response;
import { storage } from "./storage";
import { stripe } from "./stripe";
import jwt from "jsonwebtoken";
import {
  sendOrderConfirmationEmail,
  sendAdminOrderNotificationEmail,
} from "./emailService"; // Import email service
// Define AuthRequest to include user information
export async function createOrder(req: Request, res: Response) {
  try {
    // Get the authorization header
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({ message: "Authentication required" });
    }

    // Verify token and decode user information
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
      id: number;
      username: string;
      isAdmin: boolean;
    };

    const { items, billingDetails, paymentMethod = "cod", currency } = req.body;

    if (!items?.length || !billingDetails) {
      return res
        .status(400)
        .json({ message: "Missing required order details" });
    }

    // Verify required documents are approved
    const userDocuments = await storage.getDocumentsByUser(decoded.id);
    const requiredDocTypes = ["id_card_front", "id_card_back", "trade_license"];
    const missingOrUnapproved = requiredDocTypes.filter(
      (docType) =>
        !userDocuments.some(
          (doc: any) => doc.documentType === docType && doc.status === "approved"
        )
    );
    if (missingOrUnapproved.length > 0) {
      return res.status(403).json({
        message:
          "Your ID Card (front & back) and Trade License must all be approved before placing an order.",
        missingDocuments: missingOrUnapproved,
      });
    }

    const totalAmount = items.reduce((sum: number, item: any) => {
      const proratedPrice =
        currency.toLowerCase() === "aed"
          ? item.price?.proratedPrice?.priceAED || 0
          : currency.toLowerCase() === "sar"
            ? item.price?.proratedPrice?.priceSAR || 0
            : item.price?.proratedPrice?.priceInCents || 0;
      return sum + proratedPrice;
    }, 0);

    const TAX_RATES = {
      usd: 0.1,
      aed: 0.05,
      sar: 0.15,
    };

    const taxRate = TAX_RATES[currency.toLowerCase()] || 0;
    const taxAmount = Math.round(totalAmount * taxRate);
    const totalWithTax = totalAmount + taxAmount;

    // Store tax information in the order
    const orderData = {
      tax_rate: taxRate,
      tax_amount: taxAmount,
      total_with_tax: totalWithTax,
      userId: decoded.id,
      items: typeof items === "string" ? items : JSON.stringify(items),
      billingDetails:
        typeof billingDetails === "string"
          ? billingDetails
          : JSON.stringify(billingDetails),
      status: "pending",
      paymentMethod,
      paymentStatus: "pending",
      totalAmount: Math.round(itemProratedAmount * 100) / 100,
      currency: currency.toLowerCase(),
      createdAt: new Date(),
    };

    console.log("📦 Creating order with data:", orderData);
    const order = await storage.createOrder(orderData);
    console.log("✅ Order created successfully:", order);
    // Track promotion usage if promotion code was used
    const promotionCode = req.body.promotionCode || req.session?.promotionCode;
    if (promotionCode) {
      try {
        const promotion = await storage.getPromotionBySlug(promotionCode);
        const discountMonth = promotion?.freeMonths || 0;
        await storage.trackPromotionUsage({
          promotionSlug: promotionCode,
          userId: decoded.id,
          orderId: order.id,
          discountMonth: discountMonth,
        });
      } catch (promoError) {
        console.error("⚠️ Error tracking promotion usage:", promoError);
        // Don't fail the order if promotion tracking fails
      }
    }
    // Send order confirmation email (after successful order creation)
    try {
      const orderDetails = {
        id: order.id,
        totalAmount: totalAmount,
        status: order.status,
        currency: currency,
        items: items,
      };

      await sendOrderConfirmationEmail(billingDetails.email, orderDetails);
      console.log(
        `📧 Order confirmation email sent to ${billingDetails.email}`,
      );
      // Send admin notification email
      try {
        const user = await storage.getUser(decoded.id);
        const customerDetails = {
          name: user?.name || "Unknown",
          email: user?.email || billingDetails.email,
          username: user?.username || "Unknown",
          phone: user?.phone || "No phone",
        };

        await sendAdminOrderNotificationEmail(
          {
            ...order,
            items: items,
            totalAmount: totalAmount,
            currency: currency,
          },
          customerDetails,
        );
        console.log(`📧 Admin notification sent for order ${order.id}`);
      } catch (adminEmailError) {
        console.error(
          "❌ Failed to send admin order notification:",
          adminEmailError,
        );
      }
      // Send rental agreement reminder email after order creation
      setTimeout(
        async () => {
          try {
            // Check if agreement is still not signed after 30 minutes
            const existingAgreement = await storage.getRentalAgreementByOrder(
              order.id,
            );
            if (!existingAgreement) {
              const user = await storage.getUser(decoded.id);
              if (user && user.email) {
                const { sendRentalAgreementReminderEmail } = await import(
                  "./emailService"
                );
                await sendRentalAgreementReminderEmail(user.email, {
                  orderId: order.id,
                  userName: user.name || user.username,
                  totalAmount: totalAmount,
                  currency: currency,
                  items: items,
                });
                console.log(
                  `📧 Rental agreement reminder sent to ${user.email} for order ${order.id}`,
                );
              }
            }
          } catch (reminderError) {
            console.error(
              "❌ Failed to send rental agreement reminder:",
              reminderError,
            );
          }
        },
        30 * 60 * 1000,
      ); // 30 minutes delay
    } catch (emailError) {
      console.error("❌ Failed to send order confirmation email:", emailError);
    }

    res.status(201).json(order);
  } catch (error) {
    console.error("Order creation error:", error);
    res.status(500).json({ message: "Error creating order" });
  }
}

export async function getOrderById(req: Request, res: Response) {
  try {
    // Get the authorization header
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({ message: "Authentication required" });
    }

    // Verify token and decode user information
    jwt.verify(token, process.env.JWT_SECRET!);

    const orderId = Number(req.params.id);
    const order = await storage.getOrder(orderId);

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    res.json(order);
  } catch (error) {
    console.error("Get order error:", error);
    res.status(500).json({ message: "Error fetching order" });
  }
}

export async function updateOrder(req: Request, res: Response) {
  try {
    // Get the authorization header
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({ message: "Authentication required" });
    }

    // Verify token and decode user information
    jwt.verify(token, process.env.JWT_SECRET!);

    const orderId = Number(req.params.id);
    const order = await storage.updateOrder(orderId, req.body);

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    res.json(order);
  } catch (error) {
    console.error("Update order error:", error);
    res.status(500).json({ message: "Error updating order" });
  }
}

export async function deleteOrder(req: Request, res: Response) {
  try {
    // Get the authorization header
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({ message: "Authentication required" });
    }

    // Verify token and decode user information
    jwt.verify(token, process.env.JWT_SECRET!);

    const orderId = Number(req.params.id);
    await storage.deleteOrder(orderId);
    res.status(204).send();
  } catch (error) {
    console.error("Delete order error:", error);
    res.status(500).json({ message: "Error deleting order" });
  }
}

export async function getUserOrders(req: Request, res: Response) {
  try {
    // Get the authorization header
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({ message: "Authentication required" });
    }

    // Verify token and decode user information
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
      id: number;
      username: string;
      isAdmin: boolean;
    };

    const orders = await storage.getUserOrders(decoded.id);
    res.json(orders);
  } catch (error) {
    console.error("Get user orders error:", error);
    res.status(500).json({ message: "Error fetching orders" });
  }
}

export async function handleCODOrder(req: Request, res: Response) {
  try {
    // Get the authorization header
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({ message: "Authentication required" });
    }

    // Calculate next billing date (1st of next month)
    const today = new Date();
    const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);

    // Verify token and decode user information
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
      id: number;
      username: string;
      isAdmin: boolean;
    };

    const { items, billingDetails, currency, promotionCode, useWallet } =
      req.body;
    const userId = decoded.id;

    if (!userId) {
      return res.status(401).json({ message: "Authentication required" });
    }

    if (!items?.length || !billingDetails) {
      return res
        .status(400)
        .json({ message: "Missing required order details" });
    }

    // Tax rates
    const TAX_RATES = {
      usd: 0.1,
      aed: 0.05,
      sar: 0.15,
    };

    const taxRate = TAX_RATES[currency.toLowerCase()];

    // Helper function to calculate item pricing
    const calculateItemPricing = (item: any) => {
      let itemProratedAmount = 0;
      let itemMonthlyAmount = 0;
      let itemSecurityDeposit = 0;
      if (currency.toLowerCase() === "aed") {
        itemProratedAmount = item.price?.proratedPrice?.priceAED || 0;
        itemMonthlyAmount = item.price?.monthlyPrice?.priceAED || 0;
        itemSecurityDeposit = 0;
      } else if (currency.toLowerCase() === "sar") {
        itemProratedAmount = item.price?.proratedPrice?.priceSAR || 0;
        itemMonthlyAmount = item.price?.monthlyPrice?.priceSAR || 0;
        itemSecurityDeposit = 0;
      } else {
        itemProratedAmount = item.price?.proratedPrice?.priceInCents || 0;
        itemMonthlyAmount = item.price?.monthlyPrice?.priceInCents || 0;
        itemSecurityDeposit = 0;
      }

      return { itemProratedAmount, itemMonthlyAmount, itemSecurityDeposit };
    };
    // Get user's wallet balance for the selected currency
    const user = await storage.getUser(userId);
    let walletBalance = 0;
    if (currency.toLowerCase() === "aed") {
      walletBalance = user?.walletBalanceAED || 0;
    } else if (currency.toLowerCase() === "sar") {
      walletBalance = user?.walletBalanceSAR || 0;
    } else {
      walletBalance = user?.walletBalance || 0;
    }
    console.log(`💰 User wallet balance: ${walletBalance} ${currency}`);
    console.log(`💰 Use wallet flag: ${useWallet}`);
    // Calculate total amount to determine wallet deduction
    const totalOrderAmount = items.reduce((sum: number, item: any) => {
      const { itemProratedAmount, itemSecurityDeposit } =
        calculateItemPricing(item);
      const baseAmount = itemProratedAmount + itemSecurityDeposit;
      const itemTotalWithTax =
        Math.round(baseAmount * (1 + taxRate) * 100) / 100;
      return sum + itemTotalWithTax;
    }, 0);
    console.log(`💰 Total order amount: ${totalOrderAmount} ${currency}`);
    // Calculate wallet deduction
    let walletDeduction = 0;
    if (useWallet && walletBalance > 0) {
      walletDeduction = Math.min(walletBalance, totalOrderAmount);

      console.log(`💰 Wallet deduction amount: ${walletDeduction} ${currency}`);
      let initialWalletTxn = null;
      // Deduct from wallet BEFORE creating orders
      await storage.updateUserWalletBalance(userId, -walletDeduction, currency);
      // Create wallet transaction
      initialWalletTxn = await storage.createWalletTransaction(
        userId,
        walletDeduction,
        "debit",
        `Payment for COD order - ${items.length} item(s)`,
        currency,
      );

      console.log(
        `✅ Deducted ${walletDeduction} ${currency} from user ${userId}'s wallet`,
      );
    }

    // Calculate amount to be paid via COD (after wallet deduction)
    const amountToBePaidCOD = Math.max(0, totalOrderAmount - walletDeduction);
    console.log(
      `💰 Amount to be paid via COD: ${amountToBePaidCOD} ${currency}`,
    );
    // Create separate orders for each product in the cart
    const createdOrders = [];

    for (const item of items) {
      const { itemProratedAmount, itemMonthlyAmount, itemSecurityDeposit } =
        calculateItemPricing(item);

      // Calculate tax for this individual item
      const baseAmount = itemProratedAmount + itemSecurityDeposit;
      const itemTaxAmount = Math.round(baseAmount * taxRate * 100) / 100;
      const itemTotalWithTax =
        Math.round(baseAmount * (1 + taxRate) * 100) / 100;

      console.log(`COD Order calculation for item ${item.name}:`);
      console.log("Item prorated amount:", itemProratedAmount);
      console.log("Item monthly amount:", itemMonthlyAmount);
      console.log("Item tax amount:", itemTaxAmount);
      console.log("Item total with tax:", itemTotalWithTax);
      // Calculate this item's portion of wallet deduction
      const itemWalletDeduction =
        walletDeduction > 0
          ? Math.round(
              (itemTotalWithTax / totalOrderAmount) * walletDeduction * 100,
            ) / 100
          : 0;
      // Create individual order for this item
      const orderData = {
        userId,
        items: JSON.stringify([item]), // Single item per order
        billingDetails: JSON.stringify(billingDetails),
        paymentStatus: walletDeduction >= totalOrderAmount ? "paid" : "pending",
        paymentMethod: walletDeduction >= totalOrderAmount ? "wallet" : "cod",
        totalAmount: Math.round(itemProratedAmount * 100) / 100,
        currency: currency.toLowerCase(),
        nextBillingDate: nextMonth,
        remainingPayments: item.duration,
        monthlyAmount: Math.round(itemMonthlyAmount),
        rentalDuration: item.duration,
        tax_rate: taxRate,
        tax_amount: Math.round(itemTaxAmount),
        total_with_tax: Math.round(itemTotalWithTax),
        securityDepositRequired: false,
        securityDepositAmount: 0,
        securityDepositPaid: false,
        securityDepositRefunded: false,
        stripePaymentMethodId: null,
        stripeCustomerId: null,
        stripeSubscriptionId: null,
        stripePriceId: null,
        stripeSubscriptionItemId: null,
        createdAt: new Date(),
      };

      const order = await storage.createOrder(orderData);
      createdOrders.push(order);

      console.log(`✅ Created COD order ${order.id} for product: ${item.name}`);
    }
    // Create wallet transaction with order IDs after all orders are created
    if (walletDeduction > 0) {
      const orderIds = createdOrders.map(o => o.id).join(', ');
      await storage.updateWalletTransactionDescription(
        initialWalletTxn.id, // Assuming createWalletTransaction returns the transaction object with an ID
        `Payment for order(s) ${orderIds} - ${items.length} item(s)`,
      );
      console.log(`✅ Updated wallet transaction for orders ${orderIds}`);
    }
    // Calculate totals for email and response
    const totalAmount = createdOrders.reduce((sum, order) => {
      return sum + parseFloat(order.totalAmount.toString());
    }, 0);

    // Send order confirmation email for all orders
    try {
      const orderDetails = {
        id: createdOrders[0].id, // Use first order ID for reference
        totalAmount: totalAmount,
        status: "pending",
        currency: currency,
        items: items,
        orderCount: createdOrders.length,
      };

      await sendOrderConfirmationEmail(billingDetails.email, orderDetails);
      console.log(
        `📧 Order confirmation email sent to ${billingDetails.email} for ${createdOrders.length} COD orders`,
      );
      // Send admin notification email for COD orders
      try {
        const user = await storage.getUser(userId);
        const customerDetails = {
          name: user?.name || "Unknown",
          email: user?.email || billingDetails.email,
          username: user?.username || "Unknown",
          phone: user?.phone || "No phone",
        };
        await sendAdminOrderNotificationEmail(
          {
            ...createdOrders[0],
            items: items,
            totalAmount: totalAmount,
            currency: currency,
            orderCount: createdOrders.length,
          },
          customerDetails,
        );
        console.log(
          `📧 Admin notification sent for order ${createdOrders[0].id}`,
        );
      } catch (adminEmailError) {
        console.error(
          "❌ Failed to send admin order notification:",
          adminEmailError,
        );
      }
      // Send rental agreement reminder email after COD order creation
      setTimeout(
        async () => {
          try {
            // Check if agreement is still not signed after 30 minutes
            const existingAgreement = await storage.getRentalAgreementByOrder(
              createdOrders[0].id,
            );
            if (!existingAgreement) {
              const user = await storage.getUser(userId);
              if (user && user.email) {
                const { sendRentalAgreementReminderEmail } = await import(
                  "./emailService"
                );
                await sendRentalAgreementReminderEmail(user.email, {
                  orderId: createdOrders[0].id,
                  userName: user.name || user.username,
                  totalAmount: totalAmount,
                  currency: currency,
                  items: items,
                });
                console.log(
                  `📧 Rental agreement reminder sent to ${user.email} for COD order ${createdOrders[0].id}`,
                );
              }
            }
          } catch (reminderError) {
            console.error(
              "❌ Failed to send rental agreement reminder:",
              reminderError,
            );
          }
        },
        30 * 60 * 1000,
      ); // 30 minutes delay
    } catch (emailError) {
      console.error("❌ Failed to send order confirmation email:", emailError);
    }

    // Handle promotion registration if valid promotion code exists
    if (promotionCode) {
      try {
        console.log(`🎁 Processing promotion code: ${promotionCode}`);
        const promotion = await storage.getPromotionBySlug(promotionCode);

        if (promotion && promotion.isActive) {
          const now = new Date();

          // Validate promotion is not expired
          if (promotion.expiryDate && new Date(promotion.expiryDate) >= now) {
            // Check if freeMonths is defined and valid
            if (!promotion.freeMonths || promotion.freeMonths <= 0) {
              console.log(
                `⚠️ Promotion ${promotionCode} has invalid freeMonths: ${promotion.freeMonths}. Skipping.`,
              );
            } else {
              // Save promotion details to each order for per-order billing discount
              for (const order of createdOrders) {
                await storage.updateOrder(order.id, {
                  promotionSlug: promotionCode,
                  promotionFreeMonths: promotion.freeMonths,
                  promotionMonthsUsed: 0,
                });

                // Track promotion usage for audit
                await storage.trackPromotionUsage({
                  promotionSlug: promotionCode,
                  userId: decoded.id,
                  orderId: order.id,
                  discountMonth: promotion.freeMonths,
                });
              }

              // Audit wallet transaction (informational only — not a spendable balance)
              await storage.createWalletTransaction(
                decoded.id,
                promotion.freeMonths,
                "credit",
                `Promotion registered: ${promotion.partnerName} — ${promotion.freeMonths} months free (Stripe credits applied at billing)`,
                currency,
              );

              console.log(
                `✅ Promotion registered for ${createdOrders.length} order(s) — ${promotion.freeMonths} free months via ${promotion.partnerName}`,
              );
            }
          } else {
            console.log(`⚠️ Promotion expired: ${promotionCode}`);
          }
        } else {
          console.log(`⚠️ Invalid or inactive promotion: ${promotionCode}`);
        }
      } catch (promotionError) {
        console.error("⚠️ Error processing promotion:", promotionError);
        // Don't fail the order if promotion processing fails
      }
    }

    res.status(201).json({
      success: true,
      message: `${createdOrders.length} order(s) created successfully`,
      orders: createdOrders,
      walletDeduction: walletDeduction,
      amountToBePaid: amountToBePaidCOD,
      paymentFullyCovered: walletDeduction >= totalOrderAmount,
    });
  } catch (error) {
    console.error("❌ Error creating COD order:", error);
    res.status(500).json({ message: "Failed to create order" });
  }
}

export async function handleDirectDebitOrder(req: Request, res: Response) {
  try {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const today = new Date();
    const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);

    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
      id: number;
      username: string;
      isAdmin: boolean;
    };

    const { items, billingDetails, currency, promotionCode, useWallet } =
      req.body;
    const userId = decoded.id;

    if (!userId) {
      return res.status(401).json({ message: "Authentication required" });
    }

    if (!items?.length || !billingDetails) {
      return res
        .status(400)
        .json({ message: "Missing required order details" });
    }

    // Direct debit is AED only
    if (currency?.toLowerCase() !== "aed") {
      return res
        .status(400)
        .json({ message: "Direct debit is only available for AED orders" });
    }

    const TAX_RATES = {
      usd: 0.1,
      aed: 0.05,
      sar: 0.15,
    };

    const taxRate = TAX_RATES[currency.toLowerCase() as keyof typeof TAX_RATES];

    const calculateItemPricing = (item: any) => {
      const itemProratedAmount = item.price?.proratedPrice?.priceAED || 0;
      const itemMonthlyAmount = item.price?.monthlyPrice?.priceAED || 0;
      const itemSecurityDeposit = 0; // No security deposit for direct debit
      return { itemProratedAmount, itemMonthlyAmount, itemSecurityDeposit };
    };

    // Get user's wallet balance for AED
    const user = await storage.getUser(userId);
    let walletBalance = user?.walletBalanceAED || 0;

    console.log(`💰 [DD] User wallet balance: ${walletBalance} ${currency}`);
    console.log(`💰 [DD] Use wallet flag: ${useWallet}`);

    const totalOrderAmount = items.reduce((sum: number, item: any) => {
      const { itemProratedAmount, itemSecurityDeposit } =
        calculateItemPricing(item);
      const baseAmount = itemProratedAmount + itemSecurityDeposit;
      const itemTotalWithTax =
        Math.round(baseAmount * (1 + taxRate) * 100) / 100;
      return sum + itemTotalWithTax;
    }, 0);

    console.log(`💰 [DD] Total order amount: ${totalOrderAmount} ${currency}`);

    // Calculate wallet deduction
    let walletDeduction = 0;
    let initialWalletTxn: any = null;
    if (useWallet && walletBalance > 0) {
      walletDeduction = Math.min(walletBalance, totalOrderAmount);

      console.log(`💰 [DD] Wallet deduction amount: ${walletDeduction} ${currency}`);

      await storage.updateUserWalletBalance(userId, -walletDeduction, currency);
      initialWalletTxn = await storage.createWalletTransaction(
        userId,
        walletDeduction,
        "debit",
        `Payment for Direct Debit order - ${items.length} item(s)`,
        currency,
      );

      console.log(
        `✅ [DD] Deducted ${walletDeduction} ${currency} from user ${userId}'s wallet`,
      );
    }

    const amountToBePaidDD = Math.max(0, totalOrderAmount - walletDeduction);
    console.log(
      `💰 [DD] Amount to be paid via Direct Debit: ${amountToBePaidDD} ${currency}`,
    );

    // Create separate orders for each product in the cart
    const createdOrders = [];

    for (const item of items) {
      const { itemProratedAmount, itemMonthlyAmount, itemSecurityDeposit } =
        calculateItemPricing(item);

      const baseAmount = itemProratedAmount + itemSecurityDeposit;
      const itemTaxAmount = Math.round(baseAmount * taxRate * 100) / 100;
      const itemTotalWithTax =
        Math.round(baseAmount * (1 + taxRate) * 100) / 100;

      console.log(`[DD] Order calculation for item ${item.name}:`);
      console.log("Item prorated amount:", itemProratedAmount);
      console.log("Item monthly amount:", itemMonthlyAmount);
      console.log("Item tax amount:", itemTaxAmount);
      console.log("Item total with tax:", itemTotalWithTax);

      const orderData = {
        userId,
        items: JSON.stringify([item]),
        billingDetails: JSON.stringify(billingDetails),
        paymentStatus: walletDeduction >= totalOrderAmount ? "paid" : "pending",
        paymentMethod: walletDeduction >= totalOrderAmount ? "wallet" : "direct_debit",
        totalAmount: Math.round(itemProratedAmount * 100) / 100,
        currency: currency.toLowerCase(),
        nextBillingDate: nextMonth,
        remainingPayments: item.duration,
        monthlyAmount: Math.round(itemMonthlyAmount),
        rentalDuration: item.duration,
        tax_rate: taxRate,
        tax_amount: Math.round(itemTaxAmount),
        total_with_tax: Math.round(itemTotalWithTax),
        securityDepositRequired: false,
        securityDepositAmount: 0,
        securityDepositPaid: false,
        securityDepositRefunded: false,
        stripePaymentMethodId: null,
        stripeCustomerId: null,
        stripeSubscriptionId: null,
        stripePriceId: null,
        stripeSubscriptionItemId: null,
        directDebitStatus: "dd_captured",
        createdAt: new Date(),
      };

      const order = await storage.createOrder(orderData);
      createdOrders.push(order);

      console.log(`✅ Created Direct Debit order ${order.id} for product: ${item.name}`);
    }

    // Update wallet transaction with order IDs
    if (walletDeduction > 0 && initialWalletTxn) {
      const orderIds = createdOrders.map((o) => o.id).join(", ");
      await storage.updateWalletTransactionDescription(
        initialWalletTxn.id,
        `Payment for order(s) ${orderIds} - ${items.length} item(s)`,
      );
      console.log(`✅ [DD] Updated wallet transaction for orders ${orderIds}`);
    }

    // Calculate totals for email and response
    const totalAmount = createdOrders.reduce((sum, order) => {
      return sum + parseFloat(order.totalAmount.toString());
    }, 0);

    // Send order confirmation email
    try {
      const orderDetails = {
        id: createdOrders[0].id,
        totalAmount: totalAmount,
        status: "pending",
        currency: currency,
        items: items,
        orderCount: createdOrders.length,
        paymentMethod: "direct_debit",
        orders: createdOrders,
      };

      await sendOrderConfirmationEmail(billingDetails.email, orderDetails);
      console.log(
        `📧 [DD] Order confirmation email sent to ${billingDetails.email} for ${createdOrders.length} Direct Debit orders`,
      );

      // Send admin notification email
      try {
        const adminUser = await storage.getUser(userId);
        const customerDetails = {
          name: adminUser?.name || "Unknown",
          email: adminUser?.email || billingDetails.email,
          username: adminUser?.username || "Unknown",
          phone: adminUser?.phone || "No phone",
        };
        await sendAdminOrderNotificationEmail(
          {
            ...createdOrders[0],
            items: items,
            totalAmount: totalAmount,
            currency: currency,
            orderCount: createdOrders.length,
          },
          customerDetails,
        );
        console.log(
          `📧 [DD] Admin notification sent for order ${createdOrders[0].id}`,
        );
      } catch (adminEmailError) {
        console.error(
          "❌ [DD] Failed to send admin order notification:",
          adminEmailError,
        );
      }

      // Send rental agreement reminder after 30 minutes
      setTimeout(
        async () => {
          try {
            const existingAgreement = await storage.getRentalAgreementByOrder(
              createdOrders[0].id,
            );
            if (!existingAgreement) {
              const reminderUser = await storage.getUser(userId);
              if (reminderUser && reminderUser.email) {
                const { sendRentalAgreementReminderEmail } = await import(
                  "./emailService"
                );
                await sendRentalAgreementReminderEmail(reminderUser.email, {
                  orderId: createdOrders[0].id,
                  userName: reminderUser.name || reminderUser.username,
                  totalAmount: totalAmount,
                  currency: currency,
                  items: items,
                });
                console.log(
                  `📧 [DD] Rental agreement reminder sent to ${reminderUser.email} for order ${createdOrders[0].id}`,
                );
              }
            }
          } catch (reminderError) {
            console.error(
              "❌ [DD] Failed to send rental agreement reminder:",
              reminderError,
            );
          }
        },
        30 * 60 * 1000,
      );
    } catch (emailError) {
      console.error("❌ [DD] Failed to send order confirmation email:", emailError);
    }

    // Handle promotion registration
    if (promotionCode) {
      try {
        console.log(`🎁 [DD] Processing promotion code: ${promotionCode}`);
        const promotion = await storage.getPromotionBySlug(promotionCode);

        if (promotion && promotion.isActive) {
          const now = new Date();

          if (promotion.expiryDate && new Date(promotion.expiryDate) >= now) {
            if (!promotion.freeMonths || promotion.freeMonths <= 0) {
              console.log(
                `⚠️ [DD] Promotion ${promotionCode} has invalid freeMonths: ${promotion.freeMonths}. Skipping.`,
              );
            } else {
              for (const order of createdOrders) {
                await storage.updateOrder(order.id, {
                  promotionSlug: promotionCode,
                  promotionFreeMonths: promotion.freeMonths,
                  promotionMonthsUsed: 0,
                });

                await storage.trackPromotionUsage({
                  promotionSlug: promotionCode,
                  userId: decoded.id,
                  orderId: order.id,
                  discountMonth: promotion.freeMonths,
                });
              }

              await storage.createWalletTransaction(
                decoded.id,
                promotion.freeMonths,
                "credit",
                `Promotion registered: ${promotion.partnerName} — ${promotion.freeMonths} months free (applied at billing)`,
                currency,
              );

              console.log(
                `✅ [DD] Promotion registered for ${createdOrders.length} order(s) — ${promotion.freeMonths} free months via ${promotion.partnerName}`,
              );
            }
          } else {
            console.log(`⚠️ [DD] Promotion expired: ${promotionCode}`);
          }
        } else {
          console.log(`⚠️ [DD] Invalid or inactive promotion: ${promotionCode}`);
        }
      } catch (promotionError) {
        console.error("⚠️ [DD] Error processing promotion:", promotionError);
      }
    }

    res.status(201).json({
      success: true,
      message: `${createdOrders.length} Direct Debit order(s) created successfully`,
      orders: createdOrders,
      walletDeduction: walletDeduction,
      amountToBePaid: amountToBePaidDD,
      paymentFullyCovered: walletDeduction >= totalOrderAmount,
    });
  } catch (error) {
    console.error("❌ Error creating Direct Debit order:", error);
    res.status(500).json({ message: "Failed to create order" });
  }
}

// Helper function to get the next billing date
function getNextBillingDate(): Date {
  const today = new Date();
  const nextMonth = new Date(
    today.getFullYear(),
    today.getMonth() + 1,
    today.getDate(),
  );
  return nextMonth;
}
export async function processPayment(req: Request, res: Response) {
  try {
    const {
      paymentMethodId,
      amount,
      items,
      billingDetails,
      saveCard,
      currency,
      setupSubscription,
      monthlyAmount,
      rentalDuration,
      useWallet,
    } = req.body;

    // Get user from token
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
      id: number;
      username: string;
    };

    // Create or get Stripe customer
    let stripeCustomerId = await storage.getStripeCustomerId(decoded.id);

    if (!stripeCustomerId) {
      const customer = await stripe.customers.create({
        email: billingDetails.email,
        name: billingDetails.fullName,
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
        payment_method: paymentMethodId,
      });
      stripeCustomerId = customer.id;
      await storage.updateUserStripeCustomerId(decoded.id, customer.id);
    }
    // Get user's wallet balance
    const user = await storage.getUser(decoded.id);
    let walletBalance = 0;
    if (currency.toLowerCase() === "aed") {
      walletBalance = user?.walletBalanceAED || 0;
    } else if (currency.toLowerCase() === "sar") {
      walletBalance = user?.walletBalanceSAR || 0;
    } else {
      walletBalance = user?.walletBalance || 0;
    }
    // Create payment intent for prorated amount
    const TAX_RATES = {
      usd: 0.1,
      aed: 0.05,
      sar: 0.15,
    };
    const taxRate = TAX_RATES[currency.toLowerCase()];
    const proratedAmountInCents = Math.round(parseFloat(amount) * 100);
    // Calculate total security deposit for all items
    const securityDepositTotal = items.reduce((sum: number, item: any) => {
      if (!item.includeSecurityDeposit) return sum;

      let depositAmount = 0;
      if (currency.toLowerCase() === "aed") {
        depositAmount = item.price?.monthlyPrice?.priceAED || 0;
      } else if (currency.toLowerCase() === "sar") {
        depositAmount = item.price?.monthlyPrice?.priceSAR || 0;
      } else {
        depositAmount = item.price?.monthlyPrice?.priceInCents || 0;
      }
      return sum + depositAmount;
    }, 0);

    const securityDepositInCents = Math.round(securityDepositTotal * 100);
    const taxAmount = Math.round(proratedAmountInCents * taxRate);
    const totalWithTaxBeforeWallet =
      proratedAmountInCents + taxAmount + securityDepositInCents;
    // Calculate wallet deduction
    let walletDeduction = 0;
    let walletDeductionInCents = 0;
    let initialWalletTxn = null;
    if (useWallet && walletBalance > 0) {
      const totalInMainCurrency = totalWithTaxBeforeWallet / 100;
      walletDeduction = Math.min(walletBalance, totalInMainCurrency);
      walletDeductionInCents = Math.round(walletDeduction * 100);

      console.log(`💰 User wallet balance: ${walletBalance} ${currency}`);
      console.log(`💰 Wallet deduction: ${walletDeduction} ${currency}`);
    }

    // Calculate amount to charge via Stripe (after wallet deduction)
    const totalWithTax = Math.max(
      0,
      totalWithTaxBeforeWallet - walletDeductionInCents,
    );

    console.log(
      "Creating payment intent with prorated amount:",
      proratedAmountInCents,
    );
    console.log("Tax amount:", taxAmount);
    console.log("Total before wallet:", totalWithTaxBeforeWallet);
    console.log("Wallet deduction:", walletDeductionInCents);
    console.log("Total to charge:", totalWithTax);

    // Deduct from wallet if applicable
    if (walletDeduction > 0) {
      const walletDeductions = Math.round(walletDeduction);
      await storage.updateUserWalletBalance(
        decoded.id,
        -walletDeductions,
        currency,
      );

      // Create wallet transaction
      initialWalletTxn = await storage.createWalletTransaction(
        decoded.id,
        walletDeductions,
        "debit",
        `Payment for order - ${items.length} item(s)`,
        currency,
      );
      console.log(
        `✅ Deducted ${walletDeductions} ${currency} from user ${decoded.id}'s wallet`,
      );
    }
    let paymentIntent = null;
    let paymentIntentId = null;
    // Only create payment intent if there's an amount to charge
    if (totalWithTax > 0) {
       console.log(`💳 Creating Stripe payment intent for ${totalWithTax / 100} ${currency}`);
      // Check if this is an existing payment method (saved card)
      const isExistingCard = await storage
        .getPaymentMethodsByUser(decoded.id)
        .then((methods) =>
          methods.some(
            (method) => method.stripePaymentMethodId === paymentMethodId,
          ),
        );
      paymentIntent = await stripe.paymentIntents.create({
        amount: totalWithTax,
        currency: currency.toLowerCase(),
        customer: stripeCustomerId,
        payment_method: paymentMethodId,
        confirm: true,
        off_session: isExistingCard,
        return_url: `${
          process.env.APP_URL || "http://localhost:5000"
        }/order-confirmation?session_id={CHECKOUT_SESSION_ID}`,
        setup_future_usage: isExistingCard
          ? undefined
          : saveCard
            ? "off_session"
            : undefined,
        automatic_payment_methods: {
          enabled: true,
          allow_redirects: isExistingCard ? "never" : "always",
        },
        metadata: {
          type: "prorated_payment",
          monthlyAmount: monthlyAmount,
          isExistingCard: isExistingCard.toString(),
          securityDepositAmount: (securityDepositInCents/100).toString(),
          walletDeduction: (walletDeductionInCents/100).toString(),
        },
      });

      if (paymentIntent.status === "succeeded") {
        paymentIntentId = paymentIntent.id;
        console.log(`✅ Stripe payment succeeded: ${paymentIntentId}`);
      } else if (paymentIntent.status === "requires_action") {
        // 3DS authentication required
        return res.status(200).json({
          requiresAction: true,
          paymentIntentClientSecret: paymentIntent.client_secret,
          paymentIntentId: paymentIntent.id,
        });
      } else {
        return res.status(400).json({
          error: "Payment failed",
          status: paymentIntent.status,
        });
      }
      } else {
      // Wallet covered full amount, no payment intent needed
      paymentIntentId = `wallet_payment_${Date.now()}`;
      console.log(`💰 Full payment covered by wallet (${walletDeduction} ${currency}) - no Stripe charge needed`);
      }
    // Proceed with order creation only if payment succeeded or wallet covered
         if (paymentIntentId) {
      // Save payment method if requested
      if (saveCard) {
        try {
          // Check if payment method already exists
          const existingMethods = await storage.getPaymentMethodsByUser(
            decoded.id,
          );
          const methodExists = existingMethods.some(
            (method) => method.stripePaymentMethodId === paymentMethodId,
          );
          if (!methodExists) {
            // Only save if it's a new payment method
            const paymentMethod =
              await stripe.paymentMethods.retrieve(paymentMethodId);

            if (paymentMethod.card) {
              await storage.createPaymentMethod({
                userId: decoded.id,
                stripePaymentMethodId: paymentMethodId,
                last4: paymentMethod.card.last4,
                brand: paymentMethod.card.brand,
                expMonth: paymentMethod.card.exp_month,
                expYear: paymentMethod.card.exp_year,
                isDefault: true,
              });
            }
          }
        } catch (pmError) {
          console.error("Failed to save payment method:", pmError);
        }
      }
      // Check if customer already has an active subscription
      let subscriptionId = null;
      if (setupSubscription) {
        const existingSubscriptions = await stripe.subscriptions.list({
          customer: stripeCustomerId,
          status: "active",
          limit: 1,
        });
        if (existingSubscriptions.data.length > 0) {
          subscriptionId = existingSubscriptions.data[0].id;
          console.log("Using existing subscription:", subscriptionId);
        }
      }
      // Create separate orders for each product in the cart
      const createdOrders = [];
      for (const item of items) {
        let itemSubscriptionId = subscriptionId;
        let stripePriceId = null;
        let stripeSubscriptionItemId = null;

        // Calculate item monthly amount based on currency (NOT prorated)
        let itemMonthlyAmount = 0;
        if (currency.toLowerCase() === "usd") {
          itemMonthlyAmount = item.price?.monthlyPrice?.priceInCents || 0;
        } else if (currency.toLowerCase() === "aed") {
          itemMonthlyAmount = item.price?.monthlyPrice?.priceAED || 0;
        } else if (currency.toLowerCase() === "sar") {
          itemMonthlyAmount = item.price?.monthlyPrice?.priceSAR || 0;
        }
        // IMPORTANT: Calculate monthly recurring amount with tax for subscription
        // This is the amount that will be charged every month going forward
        const monthlyAmountInCents = Math.round(itemMonthlyAmount * 100);
        const monthlyAmountWithTax = Math.round(
          monthlyAmountInCents * (1 + taxRate),
        );

        console.log(`📊 Subscription pricing for ${item.name}:`);
        console.log(`   - Monthly base: ${itemMonthlyAmount} ${currency}`);
        console.log(`   - Monthly in cents: ${monthlyAmountInCents}`);
        console.log(`   - Tax rate: ${(taxRate * 100).toFixed(1)}%`);
        console.log(
          `   - Monthly with tax: ${monthlyAmountWithTax / 100} ${currency}`,
        );
        // Create subscription item for this product if subscription is requested
        if (setupSubscription) {
          try {
            // Create product and price for this specific item
            const product = await stripe.products.create({
              name: `${item.name} x${item.quantity || 1} (incl. tax)`,
              metadata: {
                productId: item.productId.toString(),
                variantId: item.variantId?.toString() || "0",
                duration: item.duration.toString(),
              },
            });

            const price = await stripe.prices.create({
              product: product.id,
              currency: currency.toLowerCase(),
              unit_amount: monthlyAmountWithTax,
              recurring: {
                interval: "month",
              },
              metadata: {
                orderId: decoded.id.toString(),
                productId: item.productId.toString(),
                type: "monthly_rental",
                monthlyBaseAmount: itemMonthlyAmount.toString(),
                taxRate: taxRate.toString(),
              },
            });
            stripePriceId = price.id;

            if (itemSubscriptionId) {
              // Add to existing subscription
              const subscriptionItem = await stripe.subscriptionItems.create({
                subscription: itemSubscriptionId,
                price: price.id,
                proration_behavior: "none",
                metadata: {
                  orderId: decoded.id.toString(),
                  productId: item.productId.toString(),
                },
              });
              stripeSubscriptionItemId = subscriptionItem.id;
              console.log(
                `Added item ${item.name} to existing subscription:`,
                itemSubscriptionId,
              );
            } else {
              // Create new subscription for the first item
              const customBillingDay = billingDetails.billingDay || 1;
              const nextBillingDate =
                calculateNextBillingDateWithDay(customBillingDay);

              const subscription = await stripe.subscriptions.create({
                customer: stripeCustomerId,
                items: [{ price: price.id }],
                default_payment_method: paymentMethodId,
                billing_cycle_anchor: nextBillingDate.getTime() / 1000,
                collection_method: "charge_automatically",
                proration_behavior: "none",
                metadata: {
                  orderId: decoded.id.toString(),
                  productId: item.productId.toString(),
                },
              });

              itemSubscriptionId = subscription.id;
              subscriptionId = subscription.id; // Set for subsequent items
              stripeSubscriptionItemId = subscription.items.data[0].id;
              console.log(
                `Created new subscription for ${item.name}:`,
                itemSubscriptionId,
              );
            }
          } catch (subscriptionError) {
            console.error(
              `Failed to create subscription for item ${item.name}:`,
              subscriptionError,
            );
          }
        }

        // Calculate prorated amount for this item
        let itemProratedAmount = 0;
        if (currency.toLowerCase() === "aed") {
          itemProratedAmount = item.price?.proratedPrice?.priceAED || 0;
        } else if (currency.toLowerCase() === "sar") {
          itemProratedAmount = item.price?.proratedPrice?.priceSAR || 0;
        } else {
          itemProratedAmount = item.price?.proratedPrice?.priceInCents || 0;
        }
        let itemTaxAmount, itemTotalWithTax;
        if (currency.toLowerCase() === "usd") {
          // For USD, itemProratedAmount is in cents (integer)
          itemTaxAmount = Math.round(itemProratedAmount * taxRate);
          itemTotalWithTax = itemProratedAmount + itemTaxAmount;
        } else {
          // For AED and SAR, itemProratedAmount is in base currency units
          itemTaxAmount = Math.round(itemProratedAmount * taxRate * 100) / 100;
          itemTotalWithTax =
            Math.round((itemProratedAmount + itemTaxAmount) * 100) / 100;
        }

        const customBillingDay = billingDetails.billingDay || 1;
        const nextBillingDate =
          calculateNextBillingDateWithDay(customBillingDay);
        // Calculate security deposit for this item
        let itemSecurityDeposit = 0;
        if (item.includeSecurityDeposit) {
          if (currency.toLowerCase() === "aed") {
            itemSecurityDeposit = item.price?.monthlyPrice?.priceAED || 0;
          } else if (currency.toLowerCase() === "sar") {
            itemSecurityDeposit = item.price?.monthlyPrice?.priceSAR || 0;
          } else {
            itemSecurityDeposit = item.price?.monthlyPrice?.priceInCents || 0;
          }
        }
        const orderData = {
          userId: decoded.id,
          items: JSON.stringify([item]), // Single item per order
          billingDetails: JSON.stringify(billingDetails),
          status: "confirmed",
          paymentStatus: "paid",
          paymentMethod: totalWithTax === 0 ? "wallet" : "stripe",
          totalAmount: Math.round(itemProratedAmount * 100) / 100,
          currency,
          stripePaymentMethodId: paymentMethodId,
          stripeCustomerId,
          stripePaymentIntentId: paymentIntentId,
          stripeSubscriptionId: itemSubscriptionId,
          stripePriceId: stripePriceId,
          stripeSubscriptionItemId: stripeSubscriptionItemId,
          monthlyAmount: itemMonthlyAmount,
          rentalDuration: item.duration,
          remainingPayments: item.duration,
          nextBillingDate: nextBillingDate,
          billingDay: customBillingDay,
          createdAt: new Date(),
          tax_rate: taxRate,
          tax_amount: itemTaxAmount,
          total_with_tax: itemTotalWithTax,
          securityDepositRequired: item.includeSecurityDeposit || false,
          securityDepositAmount: Math.round(itemSecurityDeposit),
          securityDepositPaid: item.includeSecurityDeposit || false,
          securityDepositRefunded: false,
        };

        const order = await storage.createOrder(orderData);
        createdOrders.push(order);

        console.log(`✅ Created order ${order.id} for product: ${item.name}`);
        console.log(
          `💰 Security deposit: ${item.includeSecurityDeposit ? itemSecurityDeposit : 0} ${currency}`,
        );
      }
           // Create wallet transaction with order IDs after all orders are created
             if (walletDeduction > 0 && initialWalletTxn) {
             const orderIds = createdOrders.map(o => o.id).join(', ');
             await storage.updateWalletTransactionDescription(
               initialWalletTxn.id,
               `Payment for order(s) ${orderIds} - ${items.length} item(s)`,
             );
             console.log(`✅ Updated wallet transaction for orders ${orderIds}`);
           }
      // Handle promotion registration if valid promotion code exists
      const promotionCode = req.body.promotionCode;
      console.log(
        `🎁 Checking for promotion code in request body:`,
        promotionCode,
      );

      if (promotionCode) {
        try {
          console.log(
            `🎁 Processing promotion code: ${promotionCode} for Stripe order`,
          );
          const promotion = await storage.getPromotionBySlug(promotionCode);

          if (!promotion) {
            console.log(`⚠️ Promotion ${promotionCode} not found in database`);
          } else {
            console.log(`✅ Found promotion:`, {
              id: promotion.id,
              partnerName: promotion.partnerName,
              freeMonths: promotion.freeMonths,
              isActive: promotion.isActive,
              expiryDate: promotion.expiryDate,
            });
          }

          if (
            promotion &&
            promotion.isActive &&
            new Date(promotion.expiryDate) > new Date()
          ) {
            // Check if freeMonths is valid
            if (!promotion.freeMonths || promotion.freeMonths <= 0) {
              console.log(
                `⚠️ Promotion ${promotionCode} has invalid freeMonths: ${promotion.freeMonths}. Skipping.`,
              );
            } else {
              // Save promotion details to each order for per-order billing discount
              for (const order of createdOrders) {
                await storage.updateOrder(order.id, {
                  promotionSlug: promotionCode,
                  promotionFreeMonths: promotion.freeMonths,
                  promotionMonthsUsed: 0,
                });

                // Track promotion usage for audit
                await storage.trackPromotionUsage({
                  promotionSlug: promotionCode,
                  userId: decoded.id,
                  orderId: order.id,
                  discountMonth: promotion.freeMonths,
                });
              }

              // Increment total uses
              await storage.incrementPromotionUses(promotion.id);

              // Audit wallet transaction (informational only)
              await storage.createWalletTransaction(
                decoded.id,
                promotion.freeMonths,
                "credit",
                `Promotion registered: ${promotion.partnerName} — ${promotion.freeMonths} months free (Stripe credits applied at billing)`,
                currency,
              );

              console.log(
                `✅ Promotion registered for ${createdOrders.length} order(s) — ${promotion.freeMonths} free months via ${promotion.partnerName}`,
              );
            }
          } else {
            console.log(
              `⚠️ Promotion ${promotionCode} is invalid, inactive, or expired`,
            );
          }
        } catch (promoError) {
          console.error("⚠️ Error processing promotion:", promoError);
          // Don't fail the order if promotion processing fails
        }
      } else {
        console.log(`ℹ️ No promotion code provided in request`);
      }
      // Send order confirmation email for all orders
      try {
        const { sendOrderConfirmationEmail } = await import("./emailService");

        const orderDetails = {
          id: createdOrders[0].id, // Use first order ID for reference
          totalAmount: amount,
          status: "confirmed",
          currency: currency,
          items: items,
          orderCount: createdOrders.length,
        };

        await sendOrderConfirmationEmail(billingDetails.email, orderDetails);
        console.log(
          `📧 Order confirmation email sent to ${billingDetails.email} for ${createdOrders.length} orders`,
        );
      } catch (emailError) {
        console.error(
          "❌ Failed to send order confirmation email:",
          emailError,
        );
      }
      // Send admin notification email for Stripe orders
      try {
        const user = await storage.getUser(decoded.id);
        const customerDetails = {
          name: user?.name || billingDetails.fullName || "Unknown",
          email: user?.email || billingDetails.email,
          username: user?.username || "Unknown",
          phone: user?.phone || billingDetails.phone || "No phone",
        };
        const orderDetails = {
          id: createdOrders[0].id, // Use first order ID for reference
          totalAmount: parseFloat(amount),
          paymentMethod: "stripe",
          paymentStatus: "paid",
          currency: currency,
          items: items,
          status: createdOrders[0].status,
          createdAt: createdOrders[0].createdAt,
        };
        const { sendAdminOrderNotificationEmail } = await import(
          "./emailService"
        );
        await sendAdminOrderNotificationEmail(orderDetails, customerDetails);
        console.log(
          `✅ Admin notification sent successfully for Stripe order ${createdOrders[0].id}`,
        );
      } catch (adminEmailError) {
        console.error(
          "❌ Failed to send admin order notification for Stripe order:",
          adminEmailError,
        );
      }

      return res.status(201).json({
        orders: createdOrders,
        message: `Payment processed and ${createdOrders.length} order(s) created successfully`,
        subscriptionId: subscriptionId,
        primaryOrderId: createdOrders[0].id,
        walletDeduction: walletDeduction,
        amountCharged: totalWithTax / 100,
        paymentFullyCovered: totalWithTax === 0,
      });
    } else if (paymentIntent.status === "requires_action") {
      // 3DS authentication required
      return res.status(200).json({
        requiresAction: true,
        paymentIntentClientSecret: paymentIntent.client_secret,
        paymentIntentId: paymentIntent.id,
      });
    } else {
      return res.status(400).json({
        error: "Payment failed",
        status: paymentIntent.status,
      });
    }
  } catch (error: any) {
    console.error("Payment processing error:", error);
    res.status(500).json({
      error: error.message || "Payment failed",
      details: error.type === "StripeCardError" ? error.message : undefined,
    });
  }
}

function calculateNextBillingDateWithDay(billingDay: number = 1): Date {
  const date = new Date();
  date.setMonth(date.getMonth() + 1);
  date.setDate(billingDay);
  // If the billing day doesn't exist in the target month (e.g., Feb 31st),
  // set it to the last day of that month
  if (date.getDate() !== billingDay) {
    date.setDate(0); // Go to last day of previous month (which is our target month)
  }
  date.setHours(0, 0, 0, 0); // Set time to midnight
  return date;
}
// Confirm 3DS payment and create orders after successful authentication
export async function Confirm3dsPayment(req: Request, res: Response) {
  try {
    const {
      paymentMethodId: requestPaymentMethodId,
      amount,
      items,
      billingDetails,
      saveCard = true,
      currency,
      setupSubscription = true,
      monthlyAmount,
      rentalDuration,
      paymentIntentId, // Ensure paymentIntentId is destructured from the request body
    } = req.body;

    console.log("🔐 Confirming 3DS payment and creating orders...");
    console.log("Payment Intent ID:", paymentIntentId);

    // Get user from token
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
      id: number;
      username: string;
    };
    if (!paymentIntentId) {
      return res.status(400).json({ message: "Payment Intent ID is required" });
    }

    // Retrieve and verify the payment intent
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
    console.log("💳 Retrieved Payment Intent:", {
      id: paymentIntent.id,
      status: paymentIntent.status,
      amount: paymentIntent.amount,
    });
    if (paymentIntent.status !== "succeeded") {
      return res.status(400).json({
        message: "Payment verification failed",
        status: paymentIntent.status,
      });
    }

    console.log("✅ Payment verified successfully:", paymentIntent.id);

    // Get customer and payment method from the payment intent
    const stripeCustomerId = paymentIntent.customer as string;
    const paymentMethodId =
      requestPaymentMethodId || (paymentIntent.payment_method as string);

    console.log("💳 Payment Method ID:", paymentMethodId);
    // Tax rates
    const TAX_RATES = {
      usd: 0.1,
      aed: 0.05,
      sar: 0.15,
    };

    const taxRate = TAX_RATES[currency.toLowerCase()];

    // Check if customer already has an active subscription
    let subscriptionId = null;
    const existingSubscriptions = await stripe.subscriptions.list({
      customer: stripeCustomerId,
      status: "active",
      limit: 1,
    });
    if (existingSubscriptions.data.length > 0) {
      subscriptionId = existingSubscriptions.data[0].id;
      console.log("Using existing subscription:", subscriptionId);
    }
    // Save payment method if requested
    if (saveCard) {
      try {
        // Check if payment method already exists
        const existingMethods = await storage.getPaymentMethodsByUser(
          decoded.id,
        );
        const methodExists = existingMethods.some(
          (method) => method.stripePaymentMethodId === paymentMethodId,
        );
        if (!methodExists) {
          // Only save if it's a new payment method
          const paymentMethod =
            await stripe.paymentMethods.retrieve(paymentMethodId);

          if (paymentMethod.card) {
            await storage.createPaymentMethod({
              userId: decoded.id,
              stripePaymentMethodId: paymentMethodId,
              last4: paymentMethod.card.last4,
              brand: paymentMethod.card.brand,
              expMonth: paymentMethod.card.exp_month,
              expYear: paymentMethod.card.exp_year,
              isDefault: true,
            });
          }
        }
      } catch (pmError) {
        console.error("Failed to save payment method:", pmError);
      }
    }
    // Create separate orders for each product in the cart
    const createdOrders = [];
    for (const item of items) {
      let itemSubscriptionId = subscriptionId;
      let stripePriceId = null;
      let stripeSubscriptionItemId = null;

      // Calculate item monthly amount based on currency (NOT prorated)
      let itemMonthlyAmount = 0;
      if (currency.toLowerCase() === "usd") {
        itemMonthlyAmount = item.price?.monthlyPrice?.priceInCents || 0;
      } else if (currency.toLowerCase() === "aed") {
        itemMonthlyAmount = item.price?.monthlyPrice?.priceAED || 0;
      } else if (currency.toLowerCase() === "sar") {
        itemMonthlyAmount = item.price?.monthlyPrice?.priceSAR || 0;
      }
      // IMPORTANT: Calculate monthly recurring amount with tax for subscription
      // This is the amount that will be charged every month going forward
      const monthlyAmountInCents = Math.round(itemMonthlyAmount * 100);
      const monthlyAmountWithTax = Math.round(
        monthlyAmountInCents * (1 + taxRate),
      );

      console.log(`📊 Subscription pricing for ${item.name}:`);
      console.log(`   - Monthly base: ${itemMonthlyAmount} ${currency}`);
      console.log(`   - Monthly in cents: ${monthlyAmountInCents}`);
      console.log(`   - Tax rate: ${(taxRate * 100).toFixed(1)}%`);
      console.log(
        `   - Monthly with tax: ${monthlyAmountWithTax / 100} ${currency}`,
      );
      // Create subscription item for this product if subscription is requested
      if (setupSubscription) {
        try {
          // Create product and price for this specific item
          const product = await stripe.products.create({
            name: `${item.name} x${item.quantity || 1} (incl. tax)`,
            metadata: {
              productId: item.productId.toString(),
              variantId: item.variantId?.toString() || "0",
              duration: item.duration.toString(),
            },
          });

          const price = await stripe.prices.create({
            product: product.id,
            currency: currency.toLowerCase(),
            unit_amount: monthlyAmountWithTax,
            recurring: {
              interval: "month",
            },
            metadata: {
              orderId: decoded.id.toString(),
              productId: item.productId.toString(),
              type: "monthly_rental",
              monthlyBaseAmount: itemMonthlyAmount.toString(),
              taxRate: taxRate.toString(),
            },
          });
          stripePriceId = price.id;

          if (itemSubscriptionId) {
            // Add to existing subscription
            const subscriptionItem = await stripe.subscriptionItems.create({
              subscription: itemSubscriptionId,
              price: price.id,
              proration_behavior: "none",
              metadata: {
                orderId: decoded.id.toString(),
                productId: item.productId.toString(),
              },
            });
            stripeSubscriptionItemId = subscriptionItem.id;
            console.log(
              `Added item ${item.name} to existing subscription:`,
              itemSubscriptionId,
            );
          } else {
            // Create new subscription for the first item
            const customBillingDay = billingDetails.billingDay || 1;
            const nextBillingDate =
              calculateNextBillingDateWithDay(customBillingDay);

            const subscription = await stripe.subscriptions.create({
              customer: stripeCustomerId,
              items: [{ price: price.id }],
              default_payment_method: paymentMethodId,
              billing_cycle_anchor: nextBillingDate.getTime() / 1000,
              collection_method: "charge_automatically",
              proration_behavior: "none",
              metadata: {
                orderId: decoded.id.toString(),
                productId: item.productId.toString(),
              },
            });

            itemSubscriptionId = subscription.id;
            subscriptionId = subscription.id; // Set for subsequent items
            stripeSubscriptionItemId = subscription.items.data[0].id;
            console.log(
              `Created new subscription for ${item.name}:`,
              itemSubscriptionId,
            );
          }
        } catch (subscriptionError) {
          console.error(
            `Failed to create subscription for item ${item.name}:`,
            subscriptionError,
          );
        }
      }

      // Calculate prorated amount for this item
      let itemProratedAmount = 0;
      if (currency.toLowerCase() === "aed") {
        itemProratedAmount = item.price?.proratedPrice?.priceAED || 0;
      } else if (currency.toLowerCase() === "sar") {
        itemProratedAmount = item.price?.proratedPrice?.priceSAR || 0;
      } else {
        itemProratedAmount = item.price?.proratedPrice?.priceInCents || 0;
      }
      let itemTaxAmount, itemTotalWithTax;
      if (currency.toLowerCase() === "usd") {
        // For USD, itemProratedAmount is in cents (integer)
        itemTaxAmount = Math.round(itemProratedAmount * taxRate);
        itemTotalWithTax = itemProratedAmount + itemTaxAmount;
      } else {
        // For AED and SAR, itemProratedAmount is in base currency units
        itemTaxAmount = Math.round(itemProratedAmount * taxRate * 100) / 100;
        itemTotalWithTax =
          Math.round((itemProratedAmount + itemTaxAmount) * 100) / 100;
      }

      const customBillingDay = billingDetails.billingDay || 1;
      const nextBillingDate = calculateNextBillingDateWithDay(customBillingDay);
      // Calculate security deposit for this item
      let itemSecurityDeposit = 0;
      if (item.includeSecurityDeposit) {
        if (currency.toLowerCase() === "aed") {
          itemSecurityDeposit = item.price?.monthlyPrice?.priceAED || 0;
        } else if (currency.toLowerCase() === "sar") {
          itemSecurityDeposit = item.price?.monthlyPrice?.priceSAR || 0;
        } else {
          itemSecurityDeposit = item.price?.monthlyPrice?.priceInCents || 0;
        }
      }
      const orderData = {
        userId: decoded.id,
        items: JSON.stringify([item]), // Single item per order
        billingDetails: JSON.stringify(billingDetails),
        status: "confirmed",
        paymentStatus: "paid",
        paymentMethod: "stripe",
        totalAmount: Math.round(itemProratedAmount * 100) /100,
        currency,
        stripePaymentMethodId: paymentMethodId,
        stripeCustomerId,
        stripePaymentIntentId: paymentIntent.id,
        stripeSubscriptionId: itemSubscriptionId,
        stripePriceId: stripePriceId,
        stripeSubscriptionItemId: stripeSubscriptionItemId,
        monthlyAmount: itemMonthlyAmount,
        rentalDuration: item.duration,
        remainingPayments: item.duration,
        nextBillingDate: nextBillingDate,
        billingDay: customBillingDay,
        createdAt: new Date(),
        tax_rate: taxRate,
        tax_amount: itemTaxAmount,
        total_with_tax: itemTotalWithTax,
        securityDepositRequired: item.includeSecurityDeposit || false,
        securityDepositAmount: Math.round(itemSecurityDeposit),
        securityDepositPaid: item.includeSecurityDeposit || false,
        securityDepositRefunded: false,
      };

      console.log(
        `💾 Saving order with Payment Intent ID: ${paymentIntent.id}`,
      );
      const order = await storage.createOrder(orderData);
      createdOrders.push(order);
      console.log(`✅ Created order ${order.id} for product: ${item.name}`);
      console.log(
        `💰 Security deposit: ${item.includeSecurityDeposit ? itemSecurityDeposit : 0} ${currency}`,
      );
    }
    // Handle promotion registration if valid promotion code exists
    const promotionCode = req.body.promotionCode;
    console.log(
      `🎁 Checking for promotion code in request body:`,
      promotionCode,
    );
    if (promotionCode) {
      try {
        console.log(
          `🎁 Processing promotion code: ${promotionCode} for Stripe order`,
        );
        const promotion = await storage.getPromotionBySlug(promotionCode);
        if (!promotion) {
          console.log(`⚠️ Promotion ${promotionCode} not found in database`);
        } else {
          console.log(`✅ Found promotion:`, {
            id: promotion.id,
            partnerName: promotion.partnerName,
            freeMonths: promotion.freeMonths,
            isActive: promotion.isActive,
            expiryDate: promotion.expiryDate,
          });
        }

        if (
          promotion &&
          promotion.isActive &&
          new Date(promotion.expiryDate) > new Date()
        ) {
          // Check if freeMonths is valid
          if (!promotion.freeMonths || promotion.freeMonths <= 0) {
            console.log(
              `⚠️ Promotion ${promotionCode} has invalid freeMonths: ${promotion.freeMonths}. Skipping.`,
            );
          } else {
            // Save promotion details to each order for per-order billing discount
            for (const order of createdOrders) {
              await storage.updateOrder(order.id, {
                promotionSlug: promotionCode,
                promotionFreeMonths: promotion.freeMonths,
                promotionMonthsUsed: 0,
              });

              // Track promotion usage for audit
              await storage.trackPromotionUsage({
                promotionSlug: promotionCode,
                userId: decoded.id,
                orderId: order.id,
                discountMonth: promotion.freeMonths,
              });
            }

            // Increment total uses
            await storage.incrementPromotionUses(promotion.id);

            // Audit wallet transaction (informational only)
            await storage.createWalletTransaction(
              decoded.id,
              promotion.freeMonths,
              "credit",
              `Promotion registered: ${promotion.partnerName} — ${promotion.freeMonths} months free (Stripe credits applied at billing)`,
              currency,
            );

            console.log(
              `✅ Promotion registered for ${createdOrders.length} order(s) — ${promotion.freeMonths} free months via ${promotion.partnerName}`,
            );
          }
        } else {
          console.log(
            `⚠️ Promotion ${promotionCode} is invalid, inactive, or expired`,
          );
        }
      } catch (promoError) {
        console.error("⚠️ Error processing promotion:", promoError);
        // Don't fail the order if promotion processing fails
      }
    } else {
      console.log(`ℹ️ No promotion code provided in request`);
    }
    // Send order confirmation email for all orders
    try {
      const { sendOrderConfirmationEmail } = await import("./emailService");

      const orderDetails = {
        id: createdOrders[0].id, // Use first order ID for reference
        totalAmount: amount,
        status: "confirmed",
        currency: currency,
        items: items,
        orderCount: createdOrders.length,
      };

      await sendOrderConfirmationEmail(billingDetails.email, orderDetails);
      console.log(
        `📧 Order confirmation email sent to ${billingDetails.email} for ${createdOrders.length} orders`,
      );
    } catch (emailError) {
      console.error("❌ Failed to send order confirmation email:", emailError);
    }
    // Send admin notification email for Stripe orders
    try {
      const user = await storage.getUser(decoded.id);
      const customerDetails = {
        name: user?.name || billingDetails.fullName || "Unknown",
        email: user?.email || billingDetails.email,
        username: user?.username || "Unknown",
        phone: user?.phone || billingDetails.phone || "No phone",
      };
      const orderDetails = {
        id: createdOrders[0].id, // Use first order ID for reference
        totalAmount: parseFloat(amount),
        paymentMethod: "stripe",
        paymentStatus: "paid",
        currency: currency,
        items: items,
        status: createdOrders[0].status,
        createdAt: createdOrders[0].createdAt,
      };
      const { sendAdminOrderNotificationEmail } = await import(
        "./emailService"
      );
      await sendAdminOrderNotificationEmail(orderDetails, customerDetails);
      console.log(
        `✅ Admin notification sent successfully for Stripe order ${createdOrders[0].id}`,
      );
    } catch (adminEmailError) {
      console.error(
        "❌ Failed to send admin order notification for Stripe order:",
        adminEmailError,
      );
    }

    console.log("✅ Successfully created orders after 3DS verification");

    return res.status(201).json({
      success: true,
      orders: createdOrders,
      message: `Payment verified and ${createdOrders.length} order(s) created successfully`,
      subscriptionId: subscriptionId,
      primaryOrderId: createdOrders[0].id,
      walletDeduction: walletDeduction,
      amountCharged: totalWithTax / 100,
      paymentFullyCovered: totalWithTax === 0,
    });
  } catch (error: any) {
    console.error("❌ Error confirming 3DS payment:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Failed to confirm payment",
      details: error.type === "StripeCardError" ? error.message : undefined,
    });
  }
}

export async function createCheckoutSession(req: Request, res: Response) {
  try {
    // Get the authorization header
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({ message: "Authentication required" });
    }

    // Verify token and decode user information
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
      id: number;
      username: string;
      isAdmin: boolean;
    };

    const { items, billingDetails, currency, promotionCode } = req.body;
    const userId = decoded.id;

    if (!userId) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const TAX_RATES = {
      usd: 0.1,
      aed: 0.05,
      sar: 0.15,
    };

    const totalAmount = items.reduce((sum: number, item: any) => {
      const proratedPrice =
        currency.toLowerCase() === "aed"
          ? item.price?.proratedPrice?.priceAED || 0
          : currency.toLowerCase() === "sar"
            ? item.price?.proratedPrice?.priceSAR || 0
            : item.price?.proratedPrice?.priceInCents || 0;
      return sum + proratedPrice;
    }, 0);

    const taxRate = TAX_RATES[currency.toLowerCase()] || 0;
    const taxAmount = Math.round(totalAmount * taxRate);
    const totalWithTax = totalAmount + taxAmount;

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: items.map((item: any) => ({
        price_data: {
          currency: currency.toLowerCase(),
          product_data: {
            name: item.name,
            description: item.description || undefined,
          },
          unit_amount:
            currency.toLowerCase() === "aed"
              ? item.price.proratedPrice.priceAED
              : currency.toLowerCase() === "sar"
                ? item.price.proratedPrice.priceSAR
                : item.price.proratedPrice.priceInCents,
        },
        quantity: 1,
      })),
      mode: "payment",
      success_url: `${process.env.APP_URL || "http://localhost:5000"}/order-confirmation?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.APP_URL || "http://localhost:5000"}/checkout`,
      metadata: {
        userId,
        orderData: JSON.stringify({
          items,
          billingDetails,
          totalAmount: items.reduce(
            (sum: number, item: any) =>
              sum + item.price.proratedPrice.priceInCents,
            0,
          ),
          totalAmountAed: items.reduce(
            (sum: number, item: any) => sum + item.price.proratedPrice.priceAED,
            0,
          ),
          totalAmountSar: items.reduce(
            (sum: number, item: any) => sum + item.price.proratedPrice.priceSAR,
            0,
          ),
          taxRate: taxRate,
          taxAmount: taxAmount,
          totalWithTax: totalWithTax,
          promotionCode: promotionCode || "",
        }),
      },
    });

    res.json({ sessionId: session.id });
  } catch (error) {
    console.error("Stripe session error:", error);
    res.status(500).json({ error: "Error creating checkout session" });
  }
}
