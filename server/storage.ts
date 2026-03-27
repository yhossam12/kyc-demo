import { drizzle } from "drizzle-orm/postgres-js";
import {
  eq,
  desc,
  and,
  isNotNull,
  sql,
  inArray,
  or,
  asc,
  gte,
  lte,
  ne,
} from "drizzle-orm";
import postgres from "postgres";
import {
  users,
  products,
  blogPosts,
  documentUploads,
  deviceSerialNumbers,
  DEVICE_SERIAL_INACTIVE_STATUSES,
  productVariants,
  settings,
  themeSettings,
  orders,
  paymentMethods,
  agreementTerms,
  rentalAgreements,
  quotations,
  type User,
  type InsertUser,
  type Product,
  type InsertProduct,
  type BlogPost,
  type InsertBlogPost,
  type DocumentUpload,
  type InsertDocumentUpload,
  type LanguageString,
  type InsertLanguageString,
  type DeviceSerialNumber,
  type ThemeSettings,
  type PaymentMethod,
  type AgreementTerms,
  type InsertAgreementTerms,
  type RentalAgreement,
  type InsertRentalAgreement,
  type Order,
  type Setting,
  productBundles,
  bundleItems,
  billingAddresses,
  companyInformation,
  returnRequests,
  wallet_transactions,
  bundleCategories,
  employees,
  invoices,
  adminRoles, // Import new tables
  adminPermissions,
  userRoles,
  userAgreementAcceptance,
  promotions,
  promotionUses,
  productRequests,
  productRequestItems,
  productRequestStatusHistory,
  productRequestNegotiations,
  urlRedirects,
  type InsertPromotion,
  type InsertPromotionUse,
  type Promotion,
  type PromotionUse,
} from "@shared/schema";
if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL environment variable is required");
}
// Initialize postgres client
const queryClient = postgres(process.env.DATABASE_URL, {
  max: 10,
  idle_timeout: 20,
  connect_timeout: 10,
  query_timeout: 30000,
  max_lifetime: 1800,
});
// Create drizzle database instance
const db = drizzle(queryClient);

// Test database connection
queryClient`SELECT 1`
  .then(() => {
    console.log("✅ Database connected successfully");
  })
  .catch((error) => {
    console.error("❌ Database connection error:", error);
  });

export class Storage {
  // Product Requests
  async createProductRequest(data: any) {
    const [request] = await this.db
      .insert(productRequests)
      .values(data)
      .returning();
    return request;
  }

  async createProductRequestItem(data: any) {
    const [item] = await this.db
      .insert(productRequestItems)
      .values(data)
      .returning();
    return item;
  }

  async createProductRequestStatusHistory(data: any) {
    const [history] = await this.db
      .insert(productRequestStatusHistory)
      .values(data)
      .returning();
    return history;
  }

  async createProductRequestNegotiation(data: any) {
    const [negotiation] = await this.db
      .insert(productRequestNegotiations)
      .values(data)
      .returning();
    return negotiation;
  }

  async getProductRequestByNumber(requestNumber: string) {
    const [request] = await this.db
      .select()
      .from(productRequests)
      .where(eq(productRequests.requestNumber, requestNumber));
    return request;
  }

  async getActiveProductRequestByEmail(email: string) {
    const [request] = await this.db
      .select()
      .from(productRequests)
      .where(
        and(
          sql`LOWER(${productRequests.customerEmail}) = LOWER(${email})`,
          inArray(productRequests.status, ['asking', 'submitted', 'quoted', 'negotiating', 'price_sent', 'approved'])
        )
      )
      .orderBy(desc(productRequests.createdAt))
      .limit(1);
    return request;
  }

  async getProductRequest(id: number) {
    const [request] = await this.db
      .select()
      .from(productRequests)
      .where(eq(productRequests.id, id));
    return request;
  }

  async getAllProductRequests(status?: string, search?: string) {
    let query = this.db.select().from(productRequests);

    if (status && status !== "all") {
      query = query.where(eq(productRequests.status, status));
    }
    // Add search logic if needed
    return await query.orderBy(desc(productRequests.createdAt));
  }

  async getProductRequestItems(requestId: number) {
    return await this.db
      .select({
        id: productRequestItems.id,
        requestId: productRequestItems.requestId,
        productId: productRequestItems.productId,
        productName: products.name,
        customProductName: productRequestItems.customProductName,
        quantity: productRequestItems.quantity,
        unitPrice: productRequestItems.unitPrice,
        totalPrice: productRequestItems.totalPrice,
        duration: productRequestItems.duration,
        storage: productRequestItems.storage,
        color: productRequestItems.color,
        condition: productRequestItems.condition,
        adminNotes: productRequestItems.adminNotes,
        createdAt: productRequestItems.createdAt,
      })
      .from(productRequestItems)
      .leftJoin(products, eq(productRequestItems.productId, products.id))
      .where(eq(productRequestItems.requestId, requestId));
  }

  async getProductRequestStatusHistory(requestId: number) {
    return await this.db
      .select()
      .from(productRequestStatusHistory)
      .where(eq(productRequestStatusHistory.requestId, requestId))
      .orderBy(desc(productRequestStatusHistory.createdAt));
  }

  async getProductRequestNegotiations(requestId: number) {
    return await this.db
      .select()
      .from(productRequestNegotiations)
      .where(eq(productRequestNegotiations.requestId, requestId))
      .orderBy(desc(productRequestNegotiations.createdAt));
  }

  async updateProductRequestStatus(id: number, status: string) {
    const [updated] = await this.db
      .update(productRequests)
      .set({ status, updatedAt: new Date() })
      .where(eq(productRequests.id, id))
      .returning();
    return updated;
  }

  async updateProductRequest(id: number, data: any) {
    const [updated] = await this.db
      .update(productRequests)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(productRequests.id, id))
      .returning();
    return updated;
  }

  async updateProductRequestItemPricing(id: number, data: any) {
    const [updated] = await this.db
      .update(productRequestItems)
      .set(data)
      .where(eq(productRequestItems.id, id))
      .returning();
    return updated;
  }
  // User operations
  async getUser(id: number): Promise<User | undefined> {
    const result = await db.select().from(users).where(eq(users.id, id));
    return result[0];
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const result = await db
      .select()
      .from(users)
      .where(eq(users.username, username));
    return result[0];
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const result = await db
      .select()
      .from(users)
      .where(sql`LOWER(${users.email}) = LOWER(${email})`);
    return result[0];
  }

  async getUserById(id: number): Promise<User | undefined> {
    const result = await db.select().from(users).where(eq(users.id, id));
    return result[0];
  }

  async createUser(user: InsertUser): Promise<User> {
    const result = await db.insert(users).values(user).returning();
    return result[0];
  }

  async getUsers(): Promise<User[]> {
    return db.select().from(users);
  }

  async getAllUsers(): Promise<User[]> {
    return db.select().from(users);
  }

  async updateUser(
    id: number,
    userData: Partial<User>,
  ): Promise<User | undefined> {
    return db.transaction(async (tx) => {
      console.log(`Updating user ${id} with all data:`, userData);

      // Extract billing and company information
      const {
        billingFullName,
        billingMobileNumber,
        billingAddress,
        billingCity,
        billingCountry,
        businessName,
        vatNumber,
        authorisedSignatoryName,
        authorisedSignatoryEmail,
        authorisedSignatoryDesignation,
        ccEmail,
        businessSize,
        ...userOnlyData
      } = userData;

      console.log(`User-only data:`, userOnlyData);
      console.log(`Billing data:`, {
        billingFullName,
        billingMobileNumber,
        billingAddress,
        billingCity,
        billingCountry,
      });
      console.log(`Company data:`, {
        businessName,
        vatNumber,
        authorisedSignatoryName,
        authorisedSignatoryEmail,
        authorisedSignatoryDesignation,
        ccEmail,
        businessSize,
      });

      // Update user table with proper field handling
      const updateData = {
        ...userOnlyData,
        updatedAt: new Date(),
      };

      const [updatedUser] = await tx
        .update(users)
        .set(updateData)
        .where(eq(users.id, id))
        .returning();

      //console.log(`Updated user in database:`, updatedUser);

      // Update billing address if provided
      if (
        billingFullName ||
        billingMobileNumber ||
        billingAddress ||
        billingCity ||
        billingCountry
      ) {
        const billingData = {
          ...(billingFullName !== undefined && { fullName: billingFullName }),
          ...(billingMobileNumber !== undefined && {
            mobileNumber: billingMobileNumber,
          }),
          ...(billingAddress !== undefined && { address: billingAddress }),
          ...(billingCity !== undefined && { city: billingCity }),
          ...(billingCountry !== undefined && { country: billingCountry }),
          updatedAt: new Date(),
        };

        try {
          // Try to update existing billing address
          const existingBilling = await tx
            .select()
            .from(billingAddresses)
            .where(eq(billingAddresses.userId, id))
            .limit(1);

          if (existingBilling.length > 0) {
            await tx
              .update(billingAddresses)
              .set(billingData)
              .where(eq(billingAddresses.userId, id));
            console.log(`Updated billing address for user ${id}`);
          } else {
            // Create new billing address
            await tx.insert(billingAddresses).values({
              userId: id,
              fullName: billingFullName || "",
              mobileNumber: billingMobileNumber || "",
              address: billingAddress || "",
              city: billingCity || "",
              country: billingCountry || "",
              createdAt: new Date(),
              updatedAt: new Date(),
            });
            console.log(`Created new billing address for user ${id}`);
          }
        } catch (billingError) {
          console.error("Error updating billing address:", billingError);
        }
      }

      // Update company information if provided
      if (
        businessName !== undefined ||
        vatNumber !== undefined ||
        authorisedSignatoryName !== undefined ||
        authorisedSignatoryEmail !== undefined ||
        authorisedSignatoryDesignation !== undefined ||
        ccEmail !== undefined ||
        businessSize !== undefined
      ) {
        const companyData = {
          ...(businessName !== undefined && { businessName }),
          ...(vatNumber !== undefined && { vatNumber }),
          ...(authorisedSignatoryName !== undefined && {
            authorisedSignatoryName,
          }),
          ...(authorisedSignatoryEmail !== undefined && {
            authorisedSignatoryEmail,
          }),
          ...(authorisedSignatoryDesignation !== undefined && {
            authorisedSignatoryDesignation,
          }),
          ...(ccEmail !== undefined && { ccEmail }),
          ...(businessSize !== undefined && { businessSize }),
          updatedAt: new Date(),
        };

        try {
          // Try to update existing company information
          const existingCompany = await tx
            .select()
            .from(companyInformation)
            .where(eq(companyInformation.userId, id))
            .limit(1);

          if (existingCompany.length > 0) {
            await tx
              .update(companyInformation)
              .set(companyData)
              .where(eq(companyInformation.userId, id));
            console.log(`Updated company information for user ${id}`);
          } else if (businessName) {
            // Create new company information only if businessName is provided
            await tx.insert(companyInformation).values({
              userId: id,
              businessName: businessName || "",
              vatNumber: vatNumber || null,
              authorisedSignatoryName: authorisedSignatoryName || null,
              authorisedSignatoryEmail: authorisedSignatoryEmail || null,
              authorisedSignatoryDesignation:
                authorisedSignatoryDesignation || null,
              ccEmail: ccEmail || null,
              businessSize: businessSize || null,
              createdAt: new Date(),
              updatedAt: new Date(),
            });
            console.log(`Created new company information for user ${id}`);
          }
        } catch (companyError) {
          console.error("Error updating company information:", companyError);
        }
      }

      console.log(`Final user update completed for user ${id}`);
      return updatedUser;
    });
  }

  async deleteUser(id: number): Promise<boolean> {
    try {
      // Start a transaction to handle all related data
      return await this.db.transaction(async (tx) => {
        // First, check if user exists
        const user = await tx.select().from(users).where(eq(users.id, id));
        if (user.length === 0) {
          return false;
        }

        // Delete related data first to avoid foreign key constraints

        // Delete user's documents
        try {
          await tx
            .delete(documentUploads)
            .where(eq(documentUploads.userId, id));
          console.log(`Deleted documents for user ${id}`);
        } catch (error) {
          console.log("No documents to delete for user", id);
        }

        // Delete user's device serial numbers
        try {
          await tx
            .delete(deviceSerialNumbers)
            .where(eq(deviceSerialNumbers.userId, id));
          console.log(`Deleted device serial numbers for user ${id}`);
        } catch (error) {
          console.log("No device serial numbers to delete for user", id);
        }

        // Delete user's orders
        try {
          await tx.delete(orders).where(eq(orders.userId, id));
          console.log(`Deleted orders for user ${id}`);
        } catch (error) {
          console.log("No orders to delete for user", id);
        }

        // Delete user's payment methods
        try {
          await tx.delete(paymentMethods).where(eq(paymentMethods.userId, id));
          console.log(`Deleted payment methods for user ${id}`);
        } catch (error) {
          console.log("No payment methods to delete for user", id);
        }

        // Delete user's rental agreements
        try {
          await tx
            .delete(rentalAgreements)
            .where(eq(rentalAgreements.userId, id));
          console.log(`Deleted rental agreements for user ${id}`);
        } catch (error) {
          console.log("No rental agreements to delete for user", id);
        }

        // Delete user's return requests
        try {
          await tx.delete(returnRequests).where(eq(returnRequests.userId, id));
          console.log(`Deleted return requests for user ${id}`);
        } catch (error) {
          console.log("No return requests to delete for user", id);
        }

        // Delete user's billing addresses
        try {
          await tx
            .delete(billingAddresses)
            .where(eq(billingAddresses.userId, id));
          console.log(`Deleted billing addresses for user ${id}`);
        } catch (error) {
          console.log("No billing addresses to delete for user", id);
        }

        // Delete user's company information
        try {
          await tx
            .delete(companyInformation)
            .where(eq(companyInformation.userId, id));
          console.log(`Deleted company information for user ${id}`);
        } catch (error) {
          console.log("No company information to delete for user", id);
        }

        // Delete user's wallet transactions
        try {
          await tx
            .delete(wallet_transactions)
            .where(eq(wallet_transactions.userId, id));
          console.log(`Deleted wallet transactions for user ${id}`);
        } catch (error) {
          console.log("No wallet transactions to delete for user", id);
        }
        // Delete user agreement acceptance records
        try {
          await tx
            .delete(agreementAcceptance)
            .where(eq(agreementAcceptance.userId, id));
          console.log(
            `Deleted user agreement acceptance records for user ${id}`,
          );
        } catch (error) {
          console.log(
            "No user agreement acceptance records to delete for user",
            id,
          );
        }

        // Finally, delete the user
        await tx.delete(users).where(eq(users.id, id));

        console.log(`User ${id} and all related data deleted successfully`);
        return true;
      });
    } catch (error) {
      console.error("Error deleting user:", error);
      return false;
    }
  }

  // Billing Address methods
  async createBillingAddress(data: {
    userId: number;
    fullName: string;
    mobileNumber: string;
    address: string;
    city: string;
    country: string;
  }) {
    const [billingAddress] = await this.db
      .insert(billingAddresses)
      .values(data)
      .returning();
    return billingAddress;
  }

  async updateBillingAddress(
    userId: number,
    data: {
      fullName?: string;
      mobileNumber?: string;
      address?: string;
      city?: string;
      country?: string;
    },
  ) {
    const [billingAddress] = await this.db
      .update(billingAddresses)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(billingAddresses.userId, userId))
      .returning();
    return billingAddress;
  }
  async getBillingAddress(userId: number) {
    const [billingAddress] = await this.db
      .select()
      .from(billingAddresses)
      .where(eq(billingAddresses.userId, userId));
    return billingAddress;
  }
  // Company Information methods
  async createCompanyInformation(data: {
    userId: number;
    businessName: string;
    vatNumber?: string;
    authorisedSignatoryName?: string;
    authorisedSignatoryEmail?: string;
    authorisedSignatoryDesignation?: string;
    ccEmail?: string;
    businessSize?: string;
  }) {
    const [companyInfo] = await this.db
      .insert(companyInformation)
      .values(data)
      .returning();
    return companyInfo;
  }

  async updateCompanyInformation(
    userId: number,
    data: {
      businessName?: string;
      vatNumber?: string;
      authorisedSignatoryName?: string;
      authorisedSignatoryEmail?: string;
      authorisedSignatoryDesignation?: string;
      ccEmail?: string;
      businessSize?: string;
    },
  ) {
    const [companyInfo] = await this.db
      .update(companyInformation)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(companyInformation.userId, userId))
      .returning();
    return companyInfo;
  }

  async getCompanyInformation(userId: number) {
    const [companyInfo] = await this.db
      .select()
      .from(companyInformation)
      .where(eq(companyInformation.userId, userId));
    return companyInfo;
  }
  async createManualInvoice(data: {
    id: string;
    userId: number;
    month: string;
    year: number;
    items: string;
    totalAmount: number;
    currency: string;
    status: string;
    paymentMethod: string;
    description?: string;
    createdBy: number;
    generatedAt: Date;
  }) {
    const [invoice] = await this.db.insert(invoices).values(data).returning();
    return invoice;
  }

  async payManualInvoice(invoiceId: string, paymentIntentId: string) {
    const [invoice] = await this.db
      .update(invoices)
      .set({
        status: "paid",
        paidAt: new Date(),
      })
      .where(eq(invoices.id, invoiceId))
      .returning();
    return invoice;
  }
  // Get invoice by share token
  async GetInvoiceByShareToken(token: string) {
    const [invoice] = await this.db
      .select()
      .from(invoices)
      .where(eq(invoices.shareToken, token))
      .limit(1);
    return invoice;
  }
  // Update invoice with share token
  async updateInvoiceWithShareToken(invoiceId: string, shareToken: string) {
    const [invoice] = await this.db
      .update(invoices)
      .set({
        shareToken: shareToken,
        shareTokenExpiry: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
      })
      .where(eq(invoices.id, invoiceId))
      .returning();
    return invoice;
  }
  async getInvoice(invoiceId: string) {
    const [invoice] = await this.db
      .select()
      .from(invoices)
      .where(eq(invoices.id, invoiceId))
      .limit(1);
    return invoice;
  }
  //
  async verifyUser(id: number): Promise<User | undefined> {
    const result = await db
      .update(users)
      .set({ isVerified: true })
      .where(eq(users.id, id))
      .returning();
    return result[0];
  }

  async updateUserStripeInfo(
    id: number,
    stripeCustomerId: string,
  ): Promise<User | undefined> {
    const result = await db
      .update(users)
      .set({ stripeCustomerId })
      .where(eq(users.id, id))
      .returning();
    return result[0];
  }
  // create promotion
  async getWalletTransactions(): Promise<any[]> {
    const result = await this.db
      .select({
        id: wallet_transactions.id,
        userId: wallet_transactions.userId,
        amount: wallet_transactions.amount,
        type: wallet_transactions.type,
        description: wallet_transactions.description,
        createdAt: wallet_transactions.createdAt,
        userName: users.name,
        userEmail: users.email,
      })
      .from(wallet_transactions)
      .leftJoin(users, eq(wallet_transactions.userId, users.id))
      .orderBy(desc(wallet_transactions.createdAt));

    return result;
  }

  async createWalletTransaction(
    userId: number,
    amount: number,
    type: "credit" | "debit",
    description: string,
    currency?: string,
  ): Promise<any> {
    const [record] = await this.db
      .insert(wallet_transactions)
      .values({
        userId: userId,
        amount: amount,
        type: type,
        description: description,
        currency: currency || "USD",
        createdAt: new Date(),
      })
      .returning();

    return record;
  }
  async updateWalletTransactionDescription(
    transactionId: number,
    description: string,
  ): Promise<any> {
    const [record] = await this.db
      .update(wallet_transactions)
      .set({ description })
      .where(eq(wallet_transactions.id, transactionId))
      .returning();

    return record;
  }
  // Product operations
  async getProduct(id: number): Promise<Product | undefined> {
    const result = await db.select().from(products).where(eq(products.id, id));
    const variants = await db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, id));
    const product = result[0];
    if (product) {
      return { ...product, variants };
    }
    return undefined;
  }

  async getProducts(): Promise<Product[]> {
    return db.select().from(products);
  }
  async getProductBySlug(slug: string): Promise<Product | undefined> {
    const result = await db
      .select()
      .from(products)
      .where(eq(products.slug, slug));
    const product = result[0];
    if (product) {
      const variants = await db
        .select()
        .from(productVariants)
        .where(eq(productVariants.productId, product.id));
      return { ...product, variants };
    }
    return undefined;
  }
  async createProduct(product: InsertProduct) {
    return db.transaction(async (tx) => {
      // First create the base product
      // Generate slug from product name
      const slug = product.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
      const baseProduct = {
        name: product.name,
        description: product.description,
        imageUrl: product.imageUrl,
        sku: product.sku,
        slug: slug,
        categoryId: product.categoryId,
        status: product.status,
        isPopular: product.isPopular,
        isNew: product.isNew,
        // Use first variant's prices as default product prices
        price3Months: product.variants[0].price3Months,
        price6Months: product.variants[0].price6Months,
        price12Months: product.variants[0].price12Months,
        price3MonthsSAR: product.variants[0].price3MonthsSAR || 0,
        price6MonthsSAR: product.variants[0].price6MonthsSAR || 0,
        price12MonthsSAR: product.variants[0].price12MonthsSAR || 0,
        price3MonthsAED: product.variants[0].price3MonthsAED || 0,
        price6MonthsAED: product.variants[0].price6MonthsAED || 0,
        price12MonthsAED: product.variants[0].price12MonthsAED || 0,
        stock: product.variants[0].stock,
      };

      const [createdProduct] = await tx
        .insert(products)
        .values(baseProduct)
        .returning();

      // Then create all variants
      if (product.variants && product.variants.length > 0) {
        await Promise.all(
          product.variants.map((variant) =>
            tx.insert(productVariants).values({
              productId: createdProduct.id,
              storage: variant.storage,
              condition: variant.condition,
              color: variant.color,
              price3Months: variant.price3Months,
              price6Months: variant.price6Months,
              price12Months: variant.price12Months,
              price3MonthsSAR: variant.price3MonthsSAR || 0,
              price6MonthsSAR: variant.price6MonthsSAR || 0,
              price12MonthsSAR: variant.price12MonthsSAR || 0,
              price3MonthsAED: variant.price3MonthsAED || 0,
              price6MonthsAED: variant.price6MonthsAED || 0,
              price12MonthsAED: variant.price12MonthsAED || 0,
              stock: variant.stock,
            }),
          ),
        );
      }

      return createdProduct;
    });
  }

  async updateProduct(
    id: number,
    productData: Partial<Product>,
  ): Promise<Product | undefined> {
    return db.transaction(async (tx) => {
      // Update base product
      const baseProduct = {
        name: productData.name,
        description: productData.description,
        imageUrl: productData.imageUrl,
        sku: productData.sku,
        categoryId: productData.categoryId,
        status: productData.status,
        isPopular: productData.isPopular,
        isNew: productData.isNew,
        price3Months: productData.variants?.[0].price3Months,
        price6Months: productData.variants?.[0].price6Months,
        price12Months: productData.variants?.[0].price12Months,
        price3MonthsSAR: productData.variants?.[0].price3MonthsSAR,
        price6MonthsSAR: productData.variants?.[0].price6MonthsSAR,
        price12MonthsSAR: productData.variants?.[0].price12MonthsSAR,
        price3MonthsAED: productData.variants?.[0].price3MonthsAED,
        price6MonthsAED: productData.variants?.[0].price6MonthsAED,
        price12MonthsAED: productData.variants?.[0].price12MonthsAED,
        stock: productData.variants?.[0].stock,
      };

      const [updatedProduct] = await tx
        .update(products)
        .set(baseProduct)
        .where(eq(products.id, id))
        .returning();

      // Delete existing variants
      await tx.delete(productVariants).where(eq(productVariants.productId, id));

      // Insert new variants
      if (productData.variants) {
        await Promise.all(
          productData.variants.map((variant) =>
            tx.insert(productVariants).values({
              productId: id,
              ...variant,
            }),
          ),
        );
      }

      return updatedProduct;
    });
  }

  async deleteProduct(id: number): Promise<boolean> {
    await db.delete(products).where(eq(products.id, id));
    return true;
  }
  async getProductVariants(productId: number) {
    return db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, productId));
  }
  // Blog operations
  async getBlogPost(id: number) {
    try {
      const [post] = await db
        .select()
        .from(blogPosts)
        .where(eq(blogPosts.id, id))
        .limit(1);
      return post || null;
    } catch (error) {
      console.error("Error fetching blog post:", error);
      return null;
    }
  }

  async getBlogPostBySlug(slug: string) {
    try {
      const [post] = await db
        .select()
        .from(blogPosts)
        .where(eq(blogPosts.slug, slug))
        .limit(1);
      return post || null;
    } catch (error) {
      console.error("Error fetching blog post by slug:", error);
      return null;
    }
  }

  async getBlogPosts(): Promise<BlogPost[]> {
    const posts = await db.select().from(blogPosts);
    return posts;
  }

  async createBlogPost(post: InsertBlogPost): Promise<BlogPost> {
    // Generate slug if not provided
    const slug =
      post.slug ||
      post.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");

    const postWithSlug = { ...post, slug };
    const result = await db.insert(blogPosts).values(postWithSlug).returning();
    return result[0];
  }

  async updateBlogPost(
    id: number,
    blogPostUpdate: Partial<BlogPost>,
  ): Promise<BlogPost | undefined> {
    // Generate slug if title is being updated and slug is not provided
    if (blogPostUpdate.title && !blogPostUpdate.slug) {
      blogPostUpdate.slug = blogPostUpdate.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
    }

    const result = await db
      .update(blogPosts)
      .set(blogPostUpdate)
      .where(eq(blogPosts.id, id))
      .returning();
    return result[0];
  }

  async deleteBlogPost(id: number): Promise<boolean> {
    await db.delete(blogPosts).where(eq(blogPosts.id, id));
    return true;
  }

  // Document operations
  async createDocumentUpload(
    doc: InsertDocumentUpload,
  ): Promise<DocumentUpload> {
    const result = await db.insert(documentUploads).values(doc).returning();
    return result[0];
  }

  async getDocumentsByUser(userId: number): Promise<DocumentUpload[]> {
    return db
      .select()
      .from(documentUploads)
      .where(eq(documentUploads.userId, userId));
  }

  async getDocumentById(id: number): Promise<DocumentUpload | undefined> {
    const result = await db
      .select()
      .from(documentUploads)
      .where(eq(documentUploads.id, id));
    return result[0];
  }

  async updateDocument(
    id: number,
    updateData: Partial<DocumentUpload>,
  ): Promise<DocumentUpload | null> {
    try {
      const [updated] = await this.db
        .update(documentUploads)
        .set(updateData)
        .where(eq(documentUploads.id, id))
        .returning();

      return updated || null;
    } catch (error) {
      console.error("Error updating document:", error);
      throw error;
    }
  }

  async updateDocumentStatus(
    id: number,
    status: string,
    adminNotes?: string,
    adminUsername?: string,
    expiryDate?: Date,
    deleteFile: boolean = false,
  ): Promise<DocumentUpload | null> {
    try {
      // Get the document first to access file path
      const [document] = await this.db
        .select()
        .from(documentUploads)
        .where(eq(documentUploads.id, id))
        .limit(1);

      if (!document) {
        return null;
      }

      const updateData: any = {
        status,
        actionBy: adminUsername,
      };

      if (status === "approved") {
        updateData.approvalDate = new Date();
        if (expiryDate) {
          updateData.expiryDate = expiryDate;
        }
      } else if (status === "rejected" && adminNotes) {
        updateData.rejectionReason = adminNotes;
      }

      if (adminNotes) {
        updateData.adminNotes = adminNotes;
      }

      const [updated] = await this.db
        .update(documentUploads)
        .set(updateData)
        .where(eq(documentUploads.id, id))
        .returning();

      // Delete file from Object Storage if requested (e.g., when rejecting)
      if (deleteFile && document.filePath && status === "rejected") {
        try {
          const { deleteFile: deleteFromStorage } = await import(
            "./objectStorage"
          );
          await deleteFromStorage(document.filePath);
          console.log(
            `✅ Deleted rejected document file from Object Storage: ${document.filePath}`,
          );
        } catch (deleteError) {
          console.error(
            `⚠️ Failed to delete file ${document.filePath} from Object Storage:`,
            deleteError,
          );
          // Don't fail the status update if file deletion fails
        }
      }

      return updated || null;
    } catch (error) {
      console.error("Error updating document status:", error);
      throw error;
    }
  }
  async getExpiringDocuments(
    startDate: Date,
    endDate: Date,
  ): Promise<DocumentUpload[]> {
    try {
      const documents = await this.db
        .select()
        .from(documentUploads)
        .where(
          and(
            eq(documentUploads.status, "approved"),
            gte(documentUploads.expiryDate, startDate),
            lte(documentUploads.expiryDate, endDate),
            isNotNull(documentUploads.expiryDate),
          ),
        )
        .orderBy(asc(documentUploads.expiryDate));

      return documents;
    } catch (error) {
      console.error("Error fetching expiring documents:", error);
      return [];
    }
  }
  async getExpiredDocuments(currentDate: Date): Promise<DocumentUpload[]> {
    try {
      const documents = await this.db
        .select()
        .from(documentUploads)
        .where(
          and(
            eq(documentUploads.status, "approved"),
            lte(documentUploads.expiryDate, currentDate),
            isNotNull(documentUploads.expiryDate),
          ),
        )
        .orderBy(asc(documentUploads.expiryDate));

      return documents;
    } catch (error) {
      console.error("Error fetching expired documents:", error);
      return [];
    }
  }
  // create promotion
  async createPromotion(data: InsertPromotion): Promise<Promotion | undefined> {
    try {
      console.log("Creating promotion with data:", data);
      const [promotion] = await db.insert(promotions).values(data).returning();
      console.log("Promotion created successfully:", promotion);
      return promotion;
    } catch (error) {
      console.error("Error creating promotion in database:", error);
      throw error;
    }
  }
  // get promotions
  async getPromotions(): Promise<Promotion[]> {
    return db.select().from(promotions);
  }
  // get promotion by id
  async getPromotionById(id: number): Promise<Promotion | undefined> {
    const result = await db
      .select()
      .from(promotions)
      .where(eq(promotions.id, id));
    return result[0];
  }
  async getActivePromotionByPartner(partnerName: string) {
    const now = new Date();
    const [promotion] = await this.db
      .select()
      .from(promotions)
      .where(
        and(
          eq(promotions.partnerName, partnerName),
          eq(promotions.isActive, 1),
          gte(promotions.expiryDate, now),
        ),
      )
      .limit(1);
    return promotion;
  }
  // get promotion by slug
  async getPromotionBySlug(slug: string): Promise<Promotion | undefined> {
    const result = await db
      .select()
      .from(promotions)
      .where(eq(promotions.partnerSlug, slug));
    return result[0];
  }
  // update promotion
  async updatePromotion(
    id: number,
    data: Partial<Promotion>,
  ): Promise<Promotion | undefined> {
    const result = await db
      .update(promotions)
      .set(data)
      .where(eq(promotions.id, id))
      .returning();
    return result[0];
  }
  // delete promotion
  async deletePromotion(id: number): Promise<boolean> {
    await db.delete(promotions).where(eq(promotions.id, id));
    return true;
  }
  // Increment total uses
  async incrementPromotionUses(id: number): Promise<void> {
    try {
      const promotion = await this.getPromotionById(id);
      if (!promotion) {
        console.log(`Promotion ${id} not found`);
        return;
      }

      await db
        .update(promotions)
        .set({
          totalUses: promotion.totalUses + 1,
          updatedAt: new Date(),
        })
        .where(eq(promotions.id, id));

      console.log(`✅ Incremented promotion uses for promotion ${id}`);
    } catch (error) {
      console.error("⚠️ Error incrementing promotion uses:", error);
      throw error;
    }
  }

  // Record usage
  async recordPromotionUsage(
    data: InsertPromotionUse,
  ): Promise<PromotionUse | undefined> {
    try {
      const [usage] = await db
        .insert(promotionUses)
        .values({
          promotionId: data.promotionId,
          userId: data.userId || null,
          orderId: data.orderId || null,
          discountMonth: data.discountMonth,
          usedAt: new Date(),
        })
        .returning();

      console.log(
        `✅ Recorded promotion usage for promotion ${data.promotionId}`,
      );
      return usage;
    } catch (error) {
      console.error("⚠️ Error recording promotion usage:", error);
      throw error;
    }
  }
  // Track promotion usage
  async trackPromotionUsage(data: {
    promotionSlug: string;
    userId: number | null;
    orderId: number;
    discountMonth: number;
  }): Promise<void> {
    try {
      // Find promotion by slug
      const promotion = await this.getPromotionBySlug(data.promotionSlug);

      if (!promotion || !promotion.isActive) {
        console.log(`Promotion ${data.promotionSlug} not found or inactive`);
        return;
      }
      // Increment total uses
      await db
        .update(promotions)
        .set({
          totalUses: promotion.totalUses + 1,
          updatedAt: new Date(),
        })
        .where(eq(promotions.id, promotion.id));

      // Record individual usage
      await db.insert(promotionUses).values({
        promotionId: promotion.id,
        userId: data.userId,
        orderId: data.orderId,
        discountMonth: data.discountMonth,
        usedAt: new Date(),
      });

      console.log(
        `✅ Tracked promotion usage for ${data.promotionSlug}, Order: ${data.orderId}, Offer Months: ${data.discountMonth}`,
      );
    } catch (error) {
      console.error("⚠️ Error tracking promotion usage:", error);
      throw error;
    }
  }
  // Language operations
  async getLanguageStrings(languageCode: string): Promise<LanguageString[]> {
    return db
      .select()
      .from(languageStrings)
      .where(eq(languageStrings.languageCode, languageCode));
  }

  async createLanguageString(
    langString: InsertLanguageString,
  ): Promise<LanguageString> {
    const result = await db
      .insert(languageStrings)
      .values(langString)
      .returning();
    return result[0];
  }

  async updateLanguageString(
    id: number,
    value: string,
  ): Promise<LanguageString | undefined> {
    const result = await db
      .update(languageStrings)
      .set({ stringValue: value, updatedAt: new Date() })
      .where(eq(languageStrings.id, id))
      .returning();
    return result[0];
  }

  async deleteLanguageString(id: number): Promise<boolean> {
    await db.delete(languageStrings).where(eq(languageStrings.id, id));
    return true;
  }
  // Device Serial Number operations
  async getDevicesByOrderId(orderId: number, userId: number) {
    console.log(`Getting devices for order ${orderId} and user ${userId}`);
    const allSerials = await storage.getAllDeviceSerialNumbers();
    console.log(`Total serials in database: ${allSerials.length}`);

    const orderDevices = allSerials.filter((serial) => {
      const matchesOrder = serial.orderId === orderId;
      const matchesUser = serial.userId === userId;
      const isRelevantForReturn = [
        "with-client",
        "assigned",
        "pending_return",
      ].includes(serial.status);

      if (matchesOrder && matchesUser) {
        console.log(
          `Order device found: ID=${serial.id}, Status=${serial.status}, Serial=${serial.serialNumber}, Relevant=${isRelevantForReturn}`,
        );
      }

      return matchesOrder && matchesUser && isRelevantForReturn;
    });

    // Enrich with product information
    const enrichedDevices = await Promise.all(
      orderDevices.map(async (device) => {
        const product = device.productId
          ? await storage.getProduct(device.productId)
          : null;
        return {
          ...device,
          productName: product?.name || "Unknown Product",
        };
      }),
    );

    console.log(
      `Found ${enrichedDevices.length} devices for order ${orderId}:`,
      enrichedDevices.map((d) => ({
        id: d.id,
        serialNumber: d.serialNumber,
        status: d.status,
        productId: d.productId,
        productName: d.productName,
      })),
    );
    return enrichedDevices;
  }

  async getSerialsByOrderId(orderId: number) {
    const allSerials = await this.getAllDeviceSerialNumbers();
    return allSerials.filter((serial) => serial.orderId === orderId);
  }

  async getDeviceSerialNumbersByUser(userId: number): Promise<any[]> {
    const result = await db
      .select({
        id: deviceSerialNumbers.id,
        userId: deviceSerialNumbers.userId,
        productId: deviceSerialNumbers.productId,
        rentalId: deviceSerialNumbers.rentalId,
        serialNumber: deviceSerialNumbers.serialNumber,
        assignedDate: deviceSerialNumbers.assignedDate,
        status: deviceSerialNumbers.status,
        notes: deviceSerialNumbers.notes,
        user: {
          name: users.name,
          username: users.username,
        },
        product: {
          name: products.name,
        },
      })
      .from(deviceSerialNumbers)
      .leftJoin(users, eq(deviceSerialNumbers.userId, users.id))
      .leftJoin(products, eq(deviceSerialNumbers.productId, products.id))
      .where(eq(deviceSerialNumbers.userId, userId))
      .orderBy(desc(deviceSerialNumbers.assignedDate));

    return result;
  }

  async getAllDeviceSerialNumbers(): Promise<any[]> {
    try {
      const result = await db
        .select({
          id: deviceSerialNumbers.id,
          userId: deviceSerialNumbers.userId,
          productId: deviceSerialNumbers.productId,
          orderId: deviceSerialNumbers.orderId,
          serialNumber: deviceSerialNumbers.serialNumber,
          assignedDate: deviceSerialNumbers.assignedDate,
          status: deviceSerialNumbers.status,
          notes: deviceSerialNumbers.notes,
          assignedToEmployee: deviceSerialNumbers.assignedToEmployee,
          employeeEmail: deviceSerialNumbers.employeeEmail,
          employeeAddress: deviceSerialNumbers.employeeAddress,
          employeeAssignedDate: deviceSerialNumbers.employeeAssignedDate,
          expectedReturnDate: deviceSerialNumbers.expectedReturnDate,
          actualReturnDate: deviceSerialNumbers.actualReturnDate,
          user: {
            name: users.name,
            username: users.username,
          },
          product: {
            name: products.name,
          },
        })
        .from(deviceSerialNumbers)
        .leftJoin(users, eq(deviceSerialNumbers.userId, users.id))
        .leftJoin(products, eq(deviceSerialNumbers.productId, products.id))
        .orderBy(desc(deviceSerialNumbers.assignedDate));

      return result;
    } catch (error) {
      console.error("Error in getAllDeviceSerialNumbers:", error);
      // If column doesn't exist, return empty array for now
      return [];
    }
  }

  async updateDeviceSerialNumberStatus(
    id: number,
    status: string,
    notes?: string,
  ): Promise<DeviceSerialNumber | null> {
    try {
      const [updated] = await this.db
        .update(deviceSerialNumbers)
        .set({
          status,
          notes,
          actualReturnDate: status === "returned" ? new Date() : undefined,
        })
        .where(eq(deviceSerialNumbers.id, id))
        .returning();

      return updated || null;
    } catch (error) {
      console.error("Error updating device serial number status:", error);
      return null;
    }
  }

  async updateDeviceSerialNumberWithEmployeeInfo(
    id: number,
    status: string,
    employeeName: string,
    employeeEmail?: string | null,
    employeeAddress?: string | null,
    expectedReturnDate?: Date | null,
    notes?: string,
  ): Promise<DeviceSerialNumber | null> {
    try {
      const [updated] = await this.db
        .update(deviceSerialNumbers)
        .set({
          status,
          assignedToEmployee: employeeName,
          employeeEmail: employeeEmail,
          employeeAddress: employeeAddress,
          employeeAssignedDate: new Date(),
          expectedReturnDate: expectedReturnDate,
          notes,
        })
        .where(eq(deviceSerialNumbers.id, id))
        .returning();

      return updated || null;
    } catch (error) {
      console.error(
        "Error updating device serial number with employee info:",
        error,
      );
      return null;
    }
  }
  async getDeviceSerialNumber(id: number): Promise<DeviceSerialNumber | null> {
    try {
      const [device] = await this.db
        .select()
        .from(deviceSerialNumbers)
        .where(eq(deviceSerialNumbers.id, id));

      return device || null;
    } catch (error) {
      console.error("Error fetching device serial number:", error);
      return null;
    }
  }

  async isSerialNumberInUseOnActiveOrder(serialNumber: string): Promise<{ inUse: boolean; existingOrderId?: number; existingStatus?: string }> {
    try {
      const existingSerials = await db
        .select({
          id: deviceSerialNumbers.id,
          orderId: deviceSerialNumbers.orderId,
          status: deviceSerialNumbers.status,
        })
        .from(deviceSerialNumbers)
        .where(eq(deviceSerialNumbers.serialNumber, serialNumber));

      if (existingSerials.length === 0) {
        return { inUse: false };
      }

      // Use centralized inactive status list from schema
      // pending_return is still active because return is not yet complete
      const inactiveStatuses: readonly string[] = DEVICE_SERIAL_INACTIVE_STATUSES;
      
      // Check ALL matching records - if ANY has an active status, the serial is in use
      for (const serial of existingSerials) {
        const isInactive = inactiveStatuses.includes(serial.status);
        
        if (!isInactive) {
          console.log(`Serial ${serialNumber} is already in use on order ${serial.orderId} with status ${serial.status}`);
          return { inUse: true, existingOrderId: serial.orderId, existingStatus: serial.status };
        }
      }
      
      // All existing records are inactive, serial can be reused
      console.log(`Serial ${serialNumber} exists but all records are in inactive status, can be reused`);
      return { inUse: false };
    } catch (error) {
      console.error("Error checking serial number usage:", error);
      // Fail closed - treat errors as "in use" to prevent potential duplicates
      throw new Error(`Failed to verify serial number availability: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async createDeviceSerialNumber(
    data: InsertDeviceSerialNumber,
  ): Promise<DeviceSerialNumber> {
    console.log("Creating device serial number with data:", data);

    const usageCheck = await this.isSerialNumberInUseOnActiveOrder(data.serialNumber);
    if (usageCheck.inUse) {
      throw new Error(`Serial number ${data.serialNumber} is already assigned to order #${usageCheck.existingOrderId} with status "${usageCheck.existingStatus}"`);
    }

    const result = await db
      .insert(deviceSerialNumbers)
      .values(data)
      .returning();
    console.log("Created device serial number:", result[0]);
    return result[0];
  }

  async updateStripeSubscriptionItemPrice(
    order: any,
    newMonthlyAmount: number,
    useProration: boolean = true,
    updatedByAdminName?: string,
  ): Promise<void> {
    try {
      console.log(
        `🔄 Updating Stripe subscription item price for order ${order.id}, proration: ${useProration}, updatedBy: ${updatedByAdminName || 'unknown'}`,
      );
      if (!order.stripeSubscriptionItemId) {
        console.error(
          `❌ Order ${order.id} does not have a stripeSubscriptionItemId`,
        );
        throw new Error(
          `Order ${order.id} does not have a Stripe subscription item`,
        );
      }
      const { stripe } = await import("./stripe");

      // Calculate the new price with tax
      const taxRate = parseFloat(order.taxRate || "0");
      const amountWithTax = Math.round(newMonthlyAmount * (1 + taxRate) * 100); // Convert to cents

      // Build product name with admin info
      const updatedByInfo = updatedByAdminName ? ` (Updated by: ${updatedByAdminName})` : '';
      const productName = `Order ${order.id} - ${newMonthlyAmount} ${order.currency.toUpperCase()}/month (incl. tax)${updatedByInfo}`;

      // Create a new Stripe price for the updated amount
      const newStripePrice = await stripe.prices.create({
        currency: order.currency.toLowerCase(),
        unit_amount: amountWithTax,
        recurring: {
          interval: "month",
        },
        product_data: {
          name: productName,
          metadata: {
            orderId: order.id.toString(),
            subscriptionItemId: order.stripeSubscriptionItemId,
            originalAmount: newMonthlyAmount.toString(),
            taxRate: taxRate.toString(),
            updatedBy: updatedByAdminName || 'unknown',
            updatedAt: new Date().toISOString(),
          },
        },
        metadata: {
          orderId: order.id.toString(),
          subscriptionItemId: order.stripeSubscriptionItemId,
          type: "updated_rental",
          originalAmount: newMonthlyAmount.toString(),
          updatedBy: updatedByAdminName || 'unknown',
        },
      });

      console.log(
        `📝 Created new Stripe price for order ${order.id}: ${newStripePrice.id}`,
      );

      // Update the subscription item to use the new price
      const updateParams: any = {
        price: newStripePrice.id,
      };

      if (useProration) {
        updateParams.proration_behavior = "always_invoice";
      } else {
        updateParams.proration_behavior = "none";

        await stripe.subscriptionItems.update(
          order.stripeSubscriptionItemId,
          updateParams,
        );

        // Update the order with the new Stripe price ID
        await this.updateOrder(order.id, {
          stripePriceId: newStripePrice.id,
          monthlyAmount: newMonthlyAmount,
        });
      }
    } catch (error) {
      console.error(
        `❌ Error updating Stripe subscription item price for order ${order.id}:`,
        error,
      );
      throw error;
    }
  }

  get db() {
    return db;
  }

  // Quotation management methods
  async createQuotation(data: any) {
    const quotationData = {
      ...data,
      items: JSON.stringify(data.items),
      validUntil: data.validUntil ? new Date(data.validUntil) : null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const [quotation] = await this.db
      .insert(quotations)
      .values(quotationData)
      .returning();

    return quotation;
  }

  async getQuotations() {
    const results = await this.db
      .select({
        ...quotations,
        createdByName: users.name,
        createdByUsername: users.username,
      })
      .from(quotations)
      .leftJoin(users, eq(quotations.createdBy, users.id))
      .orderBy(quotations.createdAt);

    return results.map((quotation) => ({
      ...quotation,
      items: JSON.parse(quotation.items),
    }));
  }

  async getQuotation(id: number) {
    const [quotation] = await this.db
      .select({
        ...quotations,
        createdByName: users.name,
        createdByUsername: users.username,
      })
      .from(quotations)
      .leftJoin(users, eq(quotations.createdBy, users.id))
      .where(eq(quotations.id, id));

    if (!quotation) return null;

    return {
      ...quotation,
      items: JSON.parse(quotation.items),
    };
  }

  async updateQuotation(id: number, data: any) {
    const updateData = {
      ...data,
      items: data.items ? JSON.stringify(data.items) : undefined,
      validUntil: data.validUntil ? new Date(data.validUntil) : null,
      updatedAt: new Date(),
    };

    const [quotation] = await this.db
      .update(quotations)
      .set(updateData)
      .where(eq(quotations.id, id))
      .returning();

    return quotation;
  }

  async deleteQuotation(id: number) {
    await this.db.delete(quotations).where(eq(quotations.id, id));
  }

  async createBundle(bundleData: any) {
    return this.db.transaction(async (tx) => {
      // Create the bundle first
      const [bundle] = await tx
        .insert(productBundles)
        .values({
          name: bundleData.name,
          description: bundleData.description,
          imageUrl: bundleData.imageUrl,
          categoryId: bundleData.categoryId,
          status: bundleData.status,
          discountType: bundleData.discountType,
          discountValue: bundleData.discountValue,
          price3Months: bundleData.price3Months,
          price6Months: bundleData.price6Months,
          price12Months: bundleData.price12Months,
          price3MonthsAED: bundleData.price3MonthsAED,
          price6MonthsAED: bundleData.price6MonthsAED,
          price12MonthsAED: bundleData.price12MonthsAED,
          price3MonthsSAR: bundleData.price3MonthsSAR,
          price6MonthsSAR: bundleData.price6MonthsSAR,
          price12MonthsSAR: bundleData.price12MonthsSAR,
          isFeatured: bundleData.isFeatured,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();

      // Add bundle items if they exist
      if (bundleData.items && bundleData.items.length > 0) {
        const itemsToInsert = bundleData.items.map((item: any) => ({
          bundleId: bundle.id,
          productId: item.productId,
          variantId: item.variantId || null,
          quantity: item.quantity || 1,
          createdAt: new Date(),
        }));

        await tx.insert(bundleItems).values(itemsToInsert);
      }

      return bundle;
    });
  }

  async getBundles() {
    try {
      const results = await this.db
        .select()
        .from(productBundles)
        .leftJoin(
          bundleCategories,
          eq(productBundles.categoryId, bundleCategories.id),
        )
        .leftJoin(bundleItems, eq(productBundles.id, bundleItems.bundleId))
        .leftJoin(products, eq(bundleItems.productId, products.id))
        .orderBy(desc(productBundles.createdAt));

      // Group by bundle and include items and category
      const bundleMap = new Map();

      for (const row of results) {
        const bundle = row.product_bundles;
        if (!bundleMap.has(bundle.id)) {
          bundleMap.set(bundle.id, {
            ...bundle,
            category: row.bundle_categories || null,
            items: [],
          });
        }

        if (row.bundle_items && row.products) {
          bundleMap.get(bundle.id).items.push({
            ...row.bundle_items,
            product: row.products,
          });
        }
      }

      return Array.from(bundleMap.values());
    } catch (error) {
      console.error("Error fetching bundles:", error);
      throw error;
    }
  }

  async getBundle(id: number) {
    try {
      const bundle = await db
        .select()
        .from(productBundles)
        .where(eq(productBundles.id, id))
        .limit(1);

      if (bundle.length === 0) {
        return null;
      }

      // Get items for this bundle
      const items = await this.getBundleItems(id);

      return {
        ...bundle[0],
        items,
      };
    } catch (error) {
      console.error("Error fetching bundle:", error);
      throw error;
    }
  }

  async getBundleItems(bundleId: number) {
    const items = await this.db
      .select({
        id: bundleItems.id,
        bundleId: bundleItems.bundleId,
        productId: bundleItems.productId,
        variantId: bundleItems.variantId,
        quantity: bundleItems.quantity,
        product: {
          id: products.id,
          name: products.name,
          description: products.description,
          imageUrl: products.imageUrl,
          imagePath: products.imagePath,
          sku: products.sku,
        },
      })
      .from(bundleItems)
      .innerJoin(products, eq(bundleItems.productId, products.id))
      .where(eq(bundleItems.bundleId, bundleId));

    return items;
  }

  async updateBundle(id: number, bundleData: any) {
    return this.db.transaction(async (tx) => {
      // Update the bundle
      const [bundle] = await tx
        .update(productBundles)
        .set({
          name: bundleData.name,
          description: bundleData.description,
          imageUrl: bundleData.imageUrl,
          categoryId: bundleData.categoryId,
          status: bundleData.status,
          discountType: bundleData.discountType,
          discountValue: bundleData.discountValue,
          price3Months: bundleData.price3Months,
          price6Months: bundleData.price6Months,
          price12Months: bundleData.price12Months,
          price3MonthsAED: bundleData.price3MonthsAED,
          price6MonthsAED: bundleData.price6MonthsAED,
          price12MonthsAED: bundleData.price12MonthsAED,
          price3MonthsSAR: bundleData.price3MonthsSAR,
          price6MonthsSAR: bundleData.price6MonthsSAR,
          price12MonthsSAR: bundleData.price12MonthsSAR,
          isFeatured: bundleData.isFeatured,
          updatedAt: new Date(),
        })
        .where(eq(productBundles.id, id))
        .returning();

      // Delete existing bundle items
      await tx.delete(bundleItems).where(eq(bundleItems.bundleId, id));

      // Add new bundle items if they exist
      if (bundleData.items && bundleData.items.length > 0) {
        const itemsToInsert = bundleData.items.map((item: any) => ({
          bundleId: id,
          productId: item.productId,
          variantId: item.variantId || null,
          quantity: item.quantity || 1,
          createdAt: new Date(),
        }));

        await tx.insert(bundleItems).values(itemsToInsert);
      }

      return bundle;
    });
  }

  async deleteBundle(id: number) {
    await this.db.delete(productBundles).where(eq(productBundles.id, id));
  }

  // Bundle Categories operations
  async getBundleCategories() {
    const { bundleCategories } = await import("../shared/schema");
    return this.db
      .select()
      .from(bundleCategories)
      .orderBy(bundleCategories.name);
  }

  async createBundleCategory(data: {
    name: string;
    description?: string;
    status: string;
  }) {
    const { bundleCategories } = await import("../shared/schema");
    const [category] = await this.db
      .insert(bundleCategories)
      .values({
        ...data,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();
    return category;
  }

  async updateBundleCategory(
    id: number,
    data: {
      name?: string;
      description?: string;
      status?: string;
    },
  ) {
    const { bundleCategories } = await import("../shared/schema");
    const [category] = await this.db
      .update(bundleCategories)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(bundleCategories.id, id))
      .returning();
    return category;
  }

  async deleteBundleCategory(id: number) {
    const { bundleCategories } = await import("../shared/schema");
    await this.db.delete(bundleCategories).where(eq(bundleCategories.id, id));
  }

  async addBundleItem(itemData: any) {
    const [item] = await this.db
      .insert(bundleItems)
      .values(itemData)
      .returning();
    return item;
  }

  async removeBundleItem(bundleId: number, productId: number) {
    await this.db
      .delete(bundleItems)
      .where(
        and(
          eq(bundleItems.bundleId, bundleId),
          eq(bundleItems.productId, productId),
        ),
      );
  }

  async getBundlesByIds(ids: number[]) {
    if (ids.length === 0) return [];

    const bundles = await this.db
      .select()
      .from(productBundles)
      .where(inArray(productBundles.id, ids));

    const bundlesWithItems = await Promise.all(
      bundles.map(async (bundle) => {
        const items = await this.getBundleItems(bundle.id);
        return { ...bundle, items };
      }),
    );

    return bundlesWithItems;
  }

  // Settings operations
  async getSetting(key: string): Promise<Setting | undefined> {
    const result = await db
      .select()
      .from(settings)
      .where(eq(settings.key, key))
      .execute();
    return result[0];
  }

  async updateSetting(key: string, value: string): Promise<Setting> {
    const existing = await this.getSetting(key);
    if (existing) {
      const [updated] = await db
        .update(settings)
        .set({ value })
        .where(eq(settings.key, key))
        .returning();
      return updated;
    } else {
      const [created] = await db
        .insert(settings)
        .values({ key, value })
        .returning();
      return created;
    }
  }

  async updateThemeSettings(
    mode: string,
    themeData: Partial<ThemeSettings>,
  ): Promise<void> {
    const existingTheme = await db
      .select()
      .from(themeSettings)
      .where(eq(themeSettings.mode, mode))
      .execute();

    const data = {
      ...themeData,
      mode,
      updatedAt: new Date(),
    };

    if (existingTheme.length > 0) {
      await db
        .update(themeSettings)
        .set(data)
        .where(eq(themeSettings.mode, mode));
    } else {
      await db.insert(themeSettings).values(data);
    }
  }

  // Order operations
  async getStripeCustomerId(userId: number): Promise<string | null> {
    const [user] = await db
      .select({ stripeCustomerId: users.stripeCustomerId })
      .from(users)
      .where(eq(users.id, userId));
    return user?.stripeCustomerId || null;
  }

  async updateUserStripeCustomerId(
    userId: number,
    stripeCustomerId: string,
  ): Promise<void> {
    await db
      .update(users)
      .set({ stripeCustomerId })
      .where(eq(users.id, userId));
  }

  async createPaymentMethod(data: {
    userId: number;
    stripePaymentMethodId: string;
    last4: string;
    brand: string;
    expMonth: number;
    expYear: number;
    isDefault: boolean;
  }): Promise<void> {
    if (data.isDefault) {
      // Set all other payment methods to non-default
      await db
        .update(paymentMethods)
        .set({ isDefault: false })
        .where(eq(paymentMethods.userId, data.userId));
    }

    await db.insert(paymentMethods).values({
      ...data,
      createdAt: new Date(),
    });
  }

  async createOrder(data: any): Promise<Order> {
    return db.transaction(async (tx) => {
      try {
        console.log("💾 Database: Starting order creation...");
        console.log("📦 Order data:", JSON.stringify(data, null, 2));

        // Determine correct payment status based on payment method and other factors
        let paymentStatus = "pending";
        let orderStatus = "pending";

        if (data.paymentMethod === "cod") {
          paymentStatus = "pending";
          orderStatus = "processing";
        } else if (
          data.paymentMethod === "stripe" &&
          data.stripeSubscriptionId
        ) {
          paymentStatus = "active";
          orderStatus = "processing";
        } else if (
          data.paymentMethod === "stripe" &&
          data.paymentStatus === "paid"
        ) {
          paymentStatus = "paid";
          orderStatus = "paid";
        }

        // Override with explicitly provided values if they exist
        if (data.paymentStatus) {
          paymentStatus = data.paymentStatus;
        }
        if (data.status) {
          orderStatus = data.status;
        }

        const orderData = {
          userId: data.userId,
          items: data.items,
          billingDetails: data.billingDetails,
          status: orderStatus,
          paymentMethod: data.paymentMethod,
          paymentStatus: paymentStatus,
          totalAmount: data.totalAmount,
          currency: data.currency || "USD",
          stripePaymentMethodId: data.stripePaymentMethodId || null,
          stripeCustomerId: data.stripeCustomerId || null,
          stripeSubscriptionId: data.stripeSubscriptionId || null,
          stripePriceId: data.stripePriceId || null,
          stripeSubscriptionItemId: data.stripeSubscriptionItemId || null,
          stripePaymentIntentId: data.stripePaymentIntentId || null,
          nextBillingDate: data.nextBillingDate || null,
          remainingPayments: data.remainingPayments || 0,
          monthlyAmount: data.monthlyAmount || null,
          rentalDuration: data.rentalDuration || null,
          taxRate: data.tax_rate || null,
          taxAmount: data.tax_amount || null,
          totalWithTax: data.total_with_tax || null,
          createdAt: new Date(),
          securityDepositRequired: data.securityDepositRequired || false,
          securityDepositAmount: data.securityDepositAmount || 0,
          securityDepositPaid: data.securityDepositPaid || false,
          securityDepositRefunded: data.securityDepositRefunded || false,
        };

        console.log(
          "💾 Database: Preparing to create order with data:",
          JSON.stringify(orderData, null, 2),
        );
        const [createdOrder] = await tx
          .insert(orders)
          .values(orderData)
          .returning();
        console.log("Order created:", createdOrder);

        // Fetch the complete order to ensure all fields are returned
        const [completeOrder] = await tx
          .select()
          .from(orders)
          .where(eq(orders.id, createdOrder.id));
        console.log(
          `✅ Order data saved in database. Order ID: ${completeOrder.id}, Status: ${completeOrder.status}, Payment Status: ${completeOrder.paymentStatus}`,
        );
        return completeOrder;
      } catch (error) {
        console.error("❌ Database Error creating order:", error);
        console.error("Failed order data:", JSON.stringify(data, null, 2));
        throw error;
      }
    });
  }
  // Serial Number Management
  async getOrdersByUser(userId: number) {
    const result = await this.db
      .select()
      .from(orders)
      .where(eq(orders.userId, userId));
    return result;
  }
  async getBundleProductsForOrder(orderId: number) {
    try {
      const order = await this.getOrder(orderId);
      if (!order) {
        throw new Error("Order not found");
      }

      const items =
        typeof order.items === "string" ? JSON.parse(order.items) : order.items;
      const bundleProducts: any[] = [];

      for (const item of items) {
        if (item.bundleId && item.bundleItems) {
          // Use bundleItems from the order item which contains the correct quantities
          const bundleQuantity = item.quantity || 1;

          for (const bundleItem of item.bundleItems) {
            const productId = bundleItem.productId;
            const deviceQuantityPerBundle = bundleItem.quantity || 1;
            const totalQuantityForThisProduct =
              bundleItem.quantity * bundleQuantity;

            // Check if we already have this product in the array and merge quantities
            const existingProduct = bundleProducts.find(
              (p) => p.id === productId,
            );
            if (existingProduct) {
              existingProduct.quantity += totalQuantityForThisProduct;
              existingProduct.displayName = `${bundleItem.product?.name || "Unknown Product"} (${existingProduct.quantity} devices from bundle)`;
            } else {
              bundleProducts.push({
                id: productId,
                name: bundleItem.product?.name || "Unknown Product",
                quantity: totalQuantityForThisProduct,
                bundleName: item.name,
                displayName: `${bundleItem.product?.name || "Unknown Product"} (${totalQuantityForThisProduct} devices from bundle)`,
              });
            }
          }
        } else if (item.bundleId) {
          // Fallback to database lookup if bundleItems not available in order
          const bundle = await this.getBundle(item.bundleId);
          if (bundle && bundle.items) {
            const bundleQuantity = item.quantity || 1;

            for (const bundleItem of bundle.items) {
              const productId = bundleItem.productId;
              const deviceQuantityPerBundle = bundleItem.quantity || 1;
              const totalQuantityForThisProduct =
                deviceQuantityPerBundle * bundleQuantity;

              const product = await this.getProduct(productId);

              // Check if we already have this product in the array and merge quantities
              const existingProduct = bundleProducts.find(
                (p) => p.id === productId,
              );
              if (existingProduct) {
                existingProduct.quantity += totalQuantityForThisProduct;
                existingProduct.displayName = `${product?.name || "Unknown Product"} (${existingProduct.quantity} devices from ${bundle.name})`;
              } else {
                bundleProducts.push({
                  id: productId,
                  name: product?.name || "Unknown Product",
                  quantity: totalQuantityForThisProduct,
                  bundleName: bundle.name,
                  displayName: `${product?.name || "Unknown Product"} (${totalQuantityForThisProduct} devices from ${bundle.name})`,
                });
              }
            }
          }
        }
      }

      console.log("Bundle products for order", orderId, ":", bundleProducts);
      return bundleProducts;
    } catch (error) {
      console.error("Error getting bundle products for order:", error);
      throw error;
    }
  }

  async getDevicesAwaitingReturn() {
    try {
      console.log("Getting devices awaiting return...");
      // First get devices with status 'pending_return'
      const pendingReturnDevices = await this.db
        .select()
        .from(deviceSerialNumbers)
        .where(eq(deviceSerialNumbers.status, "pending_return"))
        .orderBy(desc(deviceSerialNumbers.assignedDate));
      console.log(
        `Found ${pendingReturnDevices.length} devices with pending_return status`,
      );
      // Enrich with user and product information
      const enrichedDevices = await Promise.all(
        pendingReturnDevices.map(async (device) => {
          try {
            const user = device.userId
              ? await this.getUser(device.userId)
              : null;
            const product = device.productId
              ? await this.getProduct(device.productId)
              : null;
            const order = device.orderId
              ? await this.getOrder(device.orderId)
              : null;

            const enrichedDevice = {
              id: device.id,
              orderId: device.orderId,
              productId: device.productId,
              userId: device.userId,
              serialNumber: device.serialNumber,
              status: device.status,
              assignedDate: device.assignedDate,
              expectedReturnDate: device.expectedReturnDate,
              actualReturnDate: device.actualReturnDate,
              employeeName: device.assignedToEmployee,
              employeeEmail: device.employeeEmail,
              createdAt: device.createdAt,
              updatedAt: device.updatedAt,
              productName: product?.name || "Unknown Product",
              userName: user?.name || "Unknown User",
              userEmail: user?.email || "No Email",
              orderStatus: order?.status || "Unknown",
            };

            console.log(`Enriched device ${device.id}:`, {
              serialNumber: device.serialNumber,
              productName: enrichedDevice.productName,
              userName: enrichedDevice.userName,
            });

            return enrichedDevice;
          } catch (enrichError) {
            console.error(`Error enriching device ${device.id}:`, enrichError);
            return {
              ...device,
              productName: "Unknown Product",
              userName: "Unknown User",
              userEmail: "No Email",
              orderStatus: "Unknown",
            };
          }
        }),
      );

      console.log(`Returning ${enrichedDevices.length} enriched devices`);
      return enrichedDevices;
    } catch (error) {
      console.error("Error in getDevicesAwaitingReturn:", error);
      return [];
    }
  }
  // Return Management
  async createReturnRequest(data: {
    userId: number;
    orderId: number;
    deviceSerialId?: number | null;
    requestType: string;
    reason: string;
    description?: string;
    preferredReturnDate?: Date;
    customerImages?: string | string[];
  }) {
    const insertData = {
      userId: data.userId,
      orderId: data.orderId,
      deviceSerialId: data.deviceSerialId || null,
      requestType: data.requestType,
      reason: data.reason,
      description: data.description || null,
      preferredReturnDate: data.preferredReturnDate || null,
      customerImages: data.customerImages
        ? Array.isArray(data.customerImages)
          ? JSON.stringify(data.customerImages)
          : data.customerImages
        : null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    console.log("Creating return request with data:", insertData);
    const [insertedRecord] = await this.db
      .insert(returnRequests)
      .values(insertData)
      .returning();
    console.log("Return request created successfully:", insertedRecord);
    return insertedRecord;
  }
  async getReturnRequestsByUser(userId: number) {
    return await this.db
      .select()
      .from(returnRequests)
      .where(eq(returnRequests.userId, userId))
      .orderBy(desc(returnRequests.createdAt));
  }

  async getReturnRequestByDeviceId(deviceSerialId: number) {
    const result = await this.db
      .select()
      .from(returnRequests)
      .where(eq(returnRequests.deviceSerialId, deviceSerialId))
      .orderBy(desc(returnRequests.createdAt))
      .limit(1);

    return result[0] || null;
  }

  async getAllReturnRequests() {
    const result = await this.db
      .select({
        id: returnRequests.id,
        userId: returnRequests.userId,
        orderId: returnRequests.orderId,
        deviceSerialId: returnRequests.deviceSerialId,
        requestType: returnRequests.requestType,
        reason: returnRequests.reason,
        description: returnRequests.description,
        preferredReturnDate: returnRequests.preferredReturnDate,
        status: returnRequests.status,
        customerImages: returnRequests.customerImages,
        adminResponse: returnRequests.adminResponse,
        processedBy: returnRequests.processedBy,
        processedAt: returnRequests.processedAt,
        createdAt: returnRequests.createdAt,
        updatedAt: returnRequests.updatedAt,
        deviceSerialNumber: deviceSerialNumbers.serialNumber,
        userName: users.name,
        userEmail: users.email,
      })
      .from(returnRequests)
      .leftJoin(
        deviceSerialNumbers,
        eq(returnRequests.deviceSerialId, deviceSerialNumbers.id),
      )
      .leftJoin(users, eq(returnRequests.userId, users.id))
      .orderBy(desc(returnRequests.createdAt));

    return result.map((request) => ({
      ...request,
      customerImages: request.customerImages
        ? JSON.parse(request.customerImages)
        : [],
    }));
  }

  async updateReturnRequest(
    id: number,
    updates: {
      status?: string;
      adminResponse?: string;
      processedBy?: string;
      processedAt?: Date;
    },
  ) {
    const updateData = {
      ...updates,
      updatedAt: new Date(),
    };

    const [updated] = await this.db
      .update(returnRequests)
      .set(updateData)
      .where(eq(returnRequests.id, id))
      .returning();
    // If the status is being updated to 'approved', update the device status to 'pending_return'
    if (updates.status === "approved" && updated && updated.deviceSerialId) {
      try {
        await this.db
          .update(deviceSerialNumbers)
          .set({
            status: "pending_return",
            updatedAt: new Date(),
          })
          .where(eq(deviceSerialNumbers.id, updated.deviceSerialId));

        console.log(
          `Device ${updated.deviceSerialId} marked as pending return`,
        );
      } catch (deviceError) {
        console.error("Failed to update device status:", deviceError);
      }
    }
    return updated;
  }

  async getPaymentMethod(id: number): Promise<PaymentMethod | undefined> {
    const result = await db
      .select()
      .from(paymentMethods)
      .where(eq(paymentMethods.id, id));
    return result[0];
  }

  async getPaymentMethodsByUser(userId: number): Promise<PaymentMethod[]> {
    return db
      .select()
      .from(paymentMethods)
      .where(eq(paymentMethods.userId, userId));
  }
  async deletePaymentMethod(stripePaymentMethodId: string): Promise<boolean> {
    try {
      await db
        .delete(paymentMethods)
        .where(eq(paymentMethods.stripePaymentMethodId, stripePaymentMethodId));
      return true;
    } catch (error) {
      console.error("Error deleting payment method from database:", error);
      return false;
    }
  }
  async getThemeSettings(mode: string): Promise<ThemeSettings | null> {
    const result = await db
      .select()
      .from(themeSettings)
      .where(eq(themeSettings.mode, mode))
      .execute();
    return result[0] || null;
  }

  async updateOrder(id: number, data: any) {
    try {
      const [order] = await this.db
        .update(orders)
        .set({
          ...data,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, id))
        .returning();

      return order;
    } catch (error) {
      console.error("Error updating order:", error);
      throw error;
    }
  }

  async updateOrderDeliveryProof(id: number, deliveryProofUrl: string) {
    try {
      const [order] = await this.db
        .update(orders)
        .set({
          deliveryProofUrl: deliveryProofUrl,
        })
        .where(eq(orders.id, id))
        .returning();

      return order;
    } catch (error) {
      console.error("Error updating order delivery proof:", error);
      throw error;
    }
  }

  // Add helper method to get orders with conditions
  async getOrdersWithConditions(conditions: any) {
    return await this.db.select().from(orders).where(conditions);
  }

  async getActivePromotedOrders() {
    return await this.db
      .select()
      .from(orders)
      .where(
        and(
          isNotNull(orders.promotionSlug),
          ne(orders.status, "cancelled"),
          gte(orders.remainingPayments, 1),
        ),
      );
  }

  async getOrdersByStripeSubscriptionId(subscriptionId: string) {
    return await this.db
      .select()
      .from(orders)
      .where(eq(orders.stripeSubscriptionId, subscriptionId));
  }

  async getOrdersByPaymentIntentId(paymentIntentId: string) {
    return await this.db
      .select()
      .from(orders)
      .where(eq(orders.stripePaymentIntentId, paymentIntentId));
  }

  async getUserByStripeCustomerId(stripeCustomerId: string) {
    const [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.stripeCustomerId, stripeCustomerId));
    return user || null;
  }

  async getOrder(orderId: number): Promise<Order | null> {
    const [order] = await this.db
      .select()
      .from(orders)
      .where(eq(orders.id, orderId));

    return order || null;
  }

  async updateUserPromotionBalance(
    userId: number,
    amount: number,
    currency: string = "USD",
  ): Promise<any> {
    const updateData: any = {};

    if (currency.toUpperCase() === "AED") {
      updateData.promotionBalanceAED = sql`${users.promotionBalanceAED} + ${amount}`;
    } else if (currency.toUpperCase() === "SAR") {
      updateData.promotionBalanceSAR = sql`${users.promotionBalanceSAR} + ${amount}`;
    } else {
      updateData.promotionBalance = sql`${users.promotionBalance} + ${amount}`;
    }

    const [user] = await this.db
      .update(users)
      .set(updateData)
      .where(eq(users.id, userId))
      .returning();

    return user;
  }

  async updateUserWalletBalance(
    userId: number,
    amount: number,
    currency: string = "USD",
  ): Promise<any> {
    // Determine which wallet field to update based on currency
    const updateData: any = {};

    if (currency.toUpperCase() === "AED") {
      updateData.walletBalanceAED = sql`${users.walletBalanceAED} + ${amount}`;
    } else if (currency.toUpperCase() === "SAR") {
      updateData.walletBalanceSAR = sql`${users.walletBalanceSAR} + ${amount}`;
    } else {
      updateData.walletBalance = sql`${users.walletBalance} + ${amount}`;
    }

    const [user] = await this.db
      .update(users)
      .set(updateData)
      .where(eq(users.id, userId))
      .returning();
    // Send email notification for wallet balance updates (like refunds)
    try {
      if (user?.email && amount !== 0) {
        const { sendEmail } = await import("./emailService");

        const isCredit = amount > 0;
        const absAmount = Math.abs(amount);
        const bgColor = isCredit ? "#d4edda" : "#f8d7da";
        const borderColor = isCredit ? "#c3e6cb" : "#f5c6cb";
        const textColor = isCredit ? "#155724" : "#721c24";
        const headerColor = isCredit ? "#28a745" : "#dc3545";
        const buttonColor = isCredit ? "#28a745" : "#dc3545";
        const emoji = isCredit ? "💰" : "💳";
        const sign = isCredit ? "+" : "-";

        await sendEmail({
          to: user.email,
          subject: `Wallet Balance Update - ${sign}${absAmount.toFixed(2)} ${isCredit ? "Added to" : "Deducted from"} Your Account`,
          content: `
            <h2 style="color: ${headerColor}; margin-bottom: 20px;">${emoji} Wallet Balance Update</h2>
            <p style="color: #666; line-height: 1.6; margin-bottom: 20px;">
              ${
                isCredit
                  ? "Your wallet balance has been updated with a credit."
                  : "Your wallet balance has been updated with a deduction."
              }
            </p>
            <div style="background-color: ${bgColor}; border: 1px solid ${borderColor}; padding: 20px; border-radius: 8px; margin: 20px 0;">
              <h3 style="margin-top: 0; color: ${textColor};">Transaction Details</h3>
              <p style="margin: 5px 0; color: ${textColor};"><strong>Amount:</strong> ${sign}${absAmount.toFixed(2)}</p>
              <p style="margin: 5px 0; color: ${textColor};"><strong>Transaction Type:</strong> ${isCredit ? "Credit" : "Debit"}</p>
              <p style="margin: 5px 0; color: ${textColor};"><strong>New Balance:</strong> ${user.walletBalance?.toFixed(2) || "0.00"}</p>
              <p style="margin: 5px 0; color: ${textColor};"><strong>Date:</strong> ${new Date().toLocaleDateString()}</p>
            </div>
            <p style="color: #666; line-height: 1.6; margin-bottom: 20px;">
              ${
                isCredit
                  ? "This amount has been added to your wallet and can be used for future rentals or transactions."
                  : "If you have any questions about this transaction, please contact our support team."
              }
            </p>
            <div style="text-align: center; margin: 30px 0;">
              <a href="${process.env.APP_URL}/my-account"
                 style="background-color: ${buttonColor}; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">
                View Wallet Balance
              </a>
            </div>
          `,
          isHtml: true,
        });

        console.log(
          `📧 Wallet balance update notification sent to ${user.email} for amount: ${amount}`,
        );
      }
    } catch (emailError) {
      console.error(
        "Error sending wallet balance update notification:",
        emailError,
      );
      // Don't fail the transaction if email fails
    }

    return user;
  }
  // Employee operations
  async getEmployeeByEmail(email: string): Promise<any | null> {
    try {
      const result = await this.db
        .select()
        .from(employees)
        .where(eq(employees.email, email))
        .limit(1);
      return result[0] || null;
    } catch (error) {
      console.error("Error getting employee by email:", error);
      throw error;
    }
  }

  async getEmployeeById(id: number): Promise<any | null> {
    try {
      const result = await this.db
        .select()
        .from(employees)
        .where(eq(employees.id, id))
        .limit(1);
      return result[0] || null;
    } catch (error) {
      console.error("Error getting employee by ID:", error);
      throw error;
    }
  }
  async getDevicesByEmployeeEmail(employeeEmail: string): Promise<any[]> {
    try {
      // Validate input to prevent undefined values
      if (!employeeEmail || employeeEmail.trim() === "") {
        console.log("Empty or invalid employee email provided");
        return [];
      }
      const result = await this.db
        .select({
          id: deviceSerialNumbers.id,
          serialNumber: deviceSerialNumbers.serialNumber,
          status: deviceSerialNumbers.status,
          assignedDate: deviceSerialNumbers.assignedDate,
          assignedToEmployee: deviceSerialNumbers.assignedToEmployee,
          employeeEmail: deviceSerialNumbers.employeeEmail,
          employeeAddress: deviceSerialNumbers.employeeAddress,
          employeeAssignedDate: deviceSerialNumbers.employeeAssignedDate,
          expectedReturnDate: deviceSerialNumbers.expectedReturnDate,
          notes: deviceSerialNumbers.notes,
          orderId: deviceSerialNumbers.orderId,
          productId: deviceSerialNumbers.productId,
          product: {
            id: products.id,
            name: products.name,
            description: products.description,
            imageUrl: products.imageUrl,
          },
        })
        .from(deviceSerialNumbers)
        .leftJoin(products, eq(deviceSerialNumbers.productId, products.id))
        .where(
          and(
            eq(deviceSerialNumbers.employeeEmail, employeeEmail.trim()),
            eq(deviceSerialNumbers.status, "assigned"),
            isNotNull(deviceSerialNumbers.employeeEmail),
          ),
        )
        .orderBy(desc(deviceSerialNumbers.employeeAssignedDate));

      return result;
    } catch (error) {
      console.error("Error getting devices by employee email:", error);
      throw error;
    }
  }
  async createEmployee(employeeData: {
    name: string;
    email: string;
    password: string;
    role: string;
    companyId: number;
  }): Promise<any> {
    try {
      console.log("Creating employee with data:", employeeData);
      const [employee] = await this.db
        .insert(employees)
        .values({
          name: employeeData.name,
          email: employeeData.email,
          password: employeeData.password,
          role: employeeData.role,
          companyId: employeeData.companyId,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();
      console.log("Employee created successfully:", employee);
      return employee;
    } catch (error) {
      console.error("Error creating employee:", error);
      console.error("Failed with data:", employeeData);
      throw error;
    }
  }
  // Billing history operations
  async createBillingHistory(data: {
    orderId: number;
    amount: number;
    currency: string;
    status: string;
    paymentMethod: string;
    stripePaymentIntentId?: string;
    stripeSubscriptionId?: string;
    adminNotes?: string;
    paidAt?: Date;
  }): Promise<any> {
    // Import billing_history from schema
    const { billing_history } = await import("../shared/schema");

    const [record] = await this.db
      .insert(billing_history)
      .values({
        orderId: data.orderId,
        amount: data.amount,
        currency: data.currency,
        status: data.status,
        paymentMethod: data.paymentMethod,
        stripePaymentIntentId: data.stripePaymentIntentId || null,
        stripeSubscriptionId: data.stripeSubscriptionId || null,
        adminNotes: data.adminNotes || null,
        createdAt: new Date(),
        paidAt: data.paidAt || null,
      })
      .returning();

    return record;
  }
  async getBillingHistoryByOrder(orderId: number): Promise<any[]> {
    try {
      if (!orderId || orderId === undefined || orderId === null) {
        console.warn(
          `getBillingHistoryByOrder called with invalid orderId: ${orderId}`,
        );
        return [];
      }
      const { billing_history } = await import("../shared/schema");

      const history = await this.db
        .select()
        .from(billing_history)
        .where(eq(billing_history.orderId, orderId))
        .orderBy(desc(billing_history.createdAt));

      return history;
    } catch (error) {
      console.error(
        `Error fetching billing history for order ${orderId}:`,
        error,
      );
      return [];
    }
  }

  async getPendingBillingRecordByOrder(orderId: number): Promise<any | null> {
    try {
      const { billing_history } = await import("../shared/schema");
      const records = await this.db
        .select()
        .from(billing_history)
        .where(
          and(
            eq(billing_history.orderId, orderId),
            eq(billing_history.status, "pending_charge"),
          ),
        )
        .orderBy(desc(billing_history.createdAt))
        .limit(1);
      return records[0] || null;
    } catch (error) {
      console.error(
        `Error fetching pending billing record for order ${orderId}:`,
        error,
      );
      return null;
    }
  }

  async updateBillingRecord(
    id: number,
    data: {
      status?: string;
      paidAt?: Date | null;
      stripePaymentIntentId?: string;
      stripeSubscriptionId?: string;
      adminNotes?: string;
      amount?: number;
    },
  ): Promise<any> {
    const { billing_history } = await import("../shared/schema");
    const updateValues: any = {};
    if (data.status !== undefined) updateValues.status = data.status;
    if (data.paidAt !== undefined) updateValues.paidAt = data.paidAt;
    if (data.stripePaymentIntentId !== undefined)
      updateValues.stripePaymentIntentId = data.stripePaymentIntentId;
    if (data.stripeSubscriptionId !== undefined)
      updateValues.stripeSubscriptionId = data.stripeSubscriptionId;
    if (data.adminNotes !== undefined) updateValues.adminNotes = data.adminNotes;
    if (data.amount !== undefined) updateValues.amount = data.amount;

    const [updated] = await this.db
      .update(billing_history)
      .set(updateValues)
      .where(eq(billing_history.id, id))
      .returning();
    return updated;
  }
  async updateOrderBilling(
    orderId: number,
    data: {
      remainingPayments?: number;
      nextBillingDate?: Date | null;
      paymentStatus?: string;
      status?: string;
      monthlyAmount?: number;
      rentalDuration?: number;
      cancelledAt?: Date;
      cancelledBy?: number;
      stripeSubscriptionItemId?: string | null;
    },
  ): Promise<any> {
    console.log(`Updating order ${orderId} with data:`, data);
    const [order] = await this.db
      .update(orders)
      .set(data)
      .where(eq(orders.id, orderId))
      .returning();
    console.log(`Updated order result:`, order);
    return order;
  }

  async getUserOrders(userId: number): Promise<Order[]> {
    return await this.db
      .select()
      .from(orders)
      .where(eq(orders.userId, userId))
      .orderBy(desc(orders.createdAt));
  }

  async getUserActiveOrders(
    userId: number,
    paymentMethod?: string,
  ): Promise<Order[]> {
    const conditions = [
      eq(orders.userId, userId),
      sql`${orders.remainingPayments} > 0`,
      sql`${orders.status} IN ('delivered', 'active', 'processing')`,
    ];

    if (paymentMethod) {
      conditions.push(eq(orders.paymentMethod, paymentMethod));
    }

    return await this.db
      .select()
      .from(orders)
      .where(and(...conditions))
      .orderBy(desc(orders.createdAt));
  }

  async getAllOrdersWithUsers(): Promise<any[]> {
    const result = await this.db
      .select({
        id: orders.id,
        userId: orders.userId,
        items: orders.items,
        billingDetails: orders.billingDetails,
        status: orders.status,
        paymentMethod: orders.paymentMethod,
        paymentStatus: orders.paymentStatus,
        currency: orders.currency,
        totalAmount: orders.totalAmount,
        stripeCustomerId: orders.stripeCustomerId,
        stripeSubscriptionId: orders.stripeSubscriptionId,
        stripeSubscriptionItemId: orders.stripeSubscriptionItemId,
        stripePriceId: orders.stripePriceId,
        nextBillingDate: orders.nextBillingDate,
        remainingPayments: orders.remainingPayments,
        monthlyAmount: orders.monthlyAmount,
        rentalDuration: orders.rentalDuration,
        createdAt: orders.createdAt,
        cancelledAt: orders.cancelledAt,
        cancelledBy: orders.cancelledBy,
        directDebitStatus: orders.directDebitStatus,
        userName: users.name,
        userEmail: users.email,
        userUsername: users.username,
        cancelledByAdminName:
          sql`(SELECT name FROM users WHERE id = ${orders.cancelledBy})`.as(
            "cancelledByAdminName",
          ),
      })
      .from(orders)
      .leftJoin(users, eq(orders.userId, users.id))
      .orderBy(desc(orders.createdAt));

    return result;
  }

  async getDeliveredOrders(): Promise<Order[]> {
    try {
      console.log(
        "Executing getDeliveredOrders query to fetch delivered orders",
      );
      const result = await this.db
        .select()
        .from(orders)
        .where(eq(orders.status, "delivered"))
        .orderBy(desc(orders.createdAt));
      console.log("Delivered orders query result:", result);
      return result;
    } catch (error) {
      console.error("Error in getDeliveredOrders:", error);
      throw error;
    }
  }

  async getOrders(): Promise<Order[]> {
    try {
      const result = await this.db
        .select()
        .from(orders)
        .orderBy(desc(orders.createdAt));
      return result;
    } catch (error) {
      console.error("Error in getOrders:", error);
      throw error;
    }
  }
  // Rental Agreement Methods
  async getAgreementTerms() {
    try {
      const terms = await this.db
        .select()
        .from(agreementTerms)
        .where(eq(agreementTerms.isActive, true))
        .orderBy(agreementTerms.orderIndex);
      //console.log("Retrieved agreement terms from database:", terms);
      // Ensure we return an array even if terms is undefined/null
      if (!terms) {
        console.log("No terms found, returning empty array");
        return [];
      }
      if (!Array.isArray(terms)) {
        console.log("Terms is not an array, converting to array");
        return [];
      }
      return terms;
    } catch (error) {
      console.error("Error retrieving agreement terms from database:", error);
      console.error("Error details:", error.message);
      return [];
    }
  }
  // async getRentalAgreementById(agreementId: number) {
  //   try {
  //     const [agreement] = await this.db
  //       .select()
  //       .from(rentalAgreements)
  //       .where(eq(rentalAgreements.id, agreementId));
  //     return agreement;
  //   } catch (error) {
  //     console.error("Error retrieving rental agreement by ID:", error);
  //     throw error;
  //   }
  // }
  async createRentalAgreement(data: {
    userId: number;
    orderId: number;
    digitalSignature: string;
    drawnSignature?: string;
    signatureMethod?: string;
    witnessEmail?: string;
    ipAddress: string;
    userAgent: string;
    agreementText: string;
  }) {
    const [agreement] = await this.db
      .insert(rentalAgreements)
      .values({
        ...data,
        signedAt: new Date(),
      })
      .returning();
    return agreement;
  }

  async getRentalAgreementByOrder(orderId: number) {
    const [agreement] = await this.db
      .select()
      .from(rentalAgreements)
      .where(eq(rentalAgreements.orderId, orderId))
      .limit(1);

    return agreement;
  }
  async getRentalAgreementById(agreementId: number) {
    const [agreement] = await this.db
      .select()
      .from(rentalAgreements)
      .where(eq(rentalAgreements.id, agreementId))
      .limit(1);

    return agreement;
  }

  async getUserRentalAgreements(userId: number) {
    return await this.db
      .select()
      .from(rentalAgreements)
      .where(eq(rentalAgreements.userId, userId))
      .orderBy(desc(rentalAgreements.createdAt));
  }
  async getAllRentalAgreements() {
    try {
      const agreements = await this.db
        .select({
          id: rentalAgreements.id,
          userId: rentalAgreements.userId,
          orderId: rentalAgreements.orderId,
          agreementVersion: rentalAgreements.agreementVersion,
          signedAt: rentalAgreements.signedAt,
          ipAddress: rentalAgreements.ipAddress,
          userAgent: rentalAgreements.userAgent,
          agreementText: rentalAgreements.agreementText,
          digitalSignature: rentalAgreements.digitalSignature,
          drawnSignature: rentalAgreements.drawnSignature,
          signatureMethod: rentalAgreements.signatureMethod,
          witnessEmail: rentalAgreements.witnessEmail,
          status: rentalAgreements.status,
          terminationDate: rentalAgreements.terminationDate,
          terminationReason: rentalAgreements.terminationReason,
          createdAt: rentalAgreements.createdAt,
          updatedAt: rentalAgreements.updatedAt,
          userName: users.name,
          userEmail: users.email,
        })
        .from(rentalAgreements)
        .leftJoin(users, eq(rentalAgreements.userId, users.id))
        .orderBy(desc(rentalAgreements.createdAt));

      // Fetch order details for each agreement
      const agreementsWithOrderDetails = await Promise.all(
        agreements.map(async (agreement) => {
          try {
            const order = await this.getOrder(agreement.orderId);
            return {
              ...agreement,
              user: {
                name: agreement.userName,
                email: agreement.userEmail,
              },
              order: order
                ? {
                    id: order.id,
                    totalAmount: order.totalAmount,
                    currency: order.currency,
                    items: order.items || [],
                  }
                : null,
            };
          } catch (error) {
            console.error(`Error fetching order ${agreement.orderId}:`, error);
            return {
              ...agreement,
              user: {
                name: agreement.userName,
                email: agreement.userEmail,
              },
              order: null,
            };
          }
        }),
      );

      return agreementsWithOrderDetails;
    } catch (error) {
      console.error("Error fetching all rental agreements:", error);
      throw error;
    }
  }
  // User Agreement Acceptance methods
  async getAgreementAcceptanceById(id: number) {
    const result = await this.db
      .select()
      .from(userAgreementAcceptance)
      .where(eq(userAgreementAcceptance.id, id))
      .limit(1);
    return result[0];
  }

  async createUserAgreementAcceptance(data: {
    userId: number;
    agreementVersion?: string;
    ipAddress: string;
    deviceName?: string;
    browserName?: string;
    userAgent?: string;
    platform?: string;
    screenResolution?: string;
    timezone?: string;
    agreementText: string;
    activePlans?: string;
    monthlyInvoices?: string;
  }) {
    try {
      const [acceptance] = await this.db
        .insert(userAgreementAcceptance)
        .values({
          ...data,
          agreementVersion: data.agreementVersion || "1.0",
          acceptedAt: new Date(),
        })
        .returning();

      return acceptance;
    } catch (error) {
      console.error("Error creating user agreement acceptance:", error);
      throw error;
    }
  }

  async getAllUserAgreementAcceptances() {
    try {
      const acceptances = await this.db
        .select({
          id: userAgreementAcceptance.id,
          userId: userAgreementAcceptance.userId,
          agreementVersion: userAgreementAcceptance.agreementVersion,
          acceptedAt: userAgreementAcceptance.acceptedAt,
          ipAddress: userAgreementAcceptance.ipAddress,
          deviceName: userAgreementAcceptance.deviceName,
          browserName: userAgreementAcceptance.browserName,
          userAgent: userAgreementAcceptance.userAgent,
          platform: userAgreementAcceptance.platform,
          screenResolution: userAgreementAcceptance.screenResolution,
          timezone: userAgreementAcceptance.timezone,
          agreementText: userAgreementAcceptance.agreementText,
          activePlans: userAgreementAcceptance.activePlans,
          monthlyInvoices: userAgreementAcceptance.monthlyInvoices,
          userName: users.name,
          userEmail: users.email,
        })
        .from(userAgreementAcceptance)
        .innerJoin(users, eq(userAgreementAcceptance.userId, users.id))
        .orderBy(desc(userAgreementAcceptance.acceptedAt));

      return acceptances;
    } catch (error) {
      console.error("Error fetching all user agreement acceptances:", error);
      return [];
    }
  }

  async getUserAgreementAcceptanceById(id: number) {
    try {
      const [acceptance] = await this.db
        .select()
        .from(userAgreementAcceptance)
        .where(eq(userAgreementAcceptance.id, id))
        .limit(1);

      return acceptance || null;
    } catch (error) {
      console.error("Error fetching user agreement acceptance by id:", error);
      return null;
    }
  }
  async getUserAgreementAcceptance(userId: number) {
    try {
      const [acceptance] = await this.db
        .select()
        .from(userAgreementAcceptance)
        .where(eq(userAgreementAcceptance.userId, userId))
        .orderBy(desc(userAgreementAcceptance.acceptedAt))
        .limit(1);

      return acceptance || null;
    } catch (error) {
      console.error("Error fetching user agreement acceptance:", error);
      return null;
    }
  }
  async updateAgreementStatus(
    agreementId: number,
    status: string,
    terminationReason?: string,
  ) {
    const updateData: any = {
      status,
      updatedAt: new Date(),
    };

    if (
      status === "terminated" ||
      status === "completed" ||
      status === "breached"
    ) {
      updateData.terminationDate = new Date();
      if (terminationReason) {
        updateData.terminationReason = terminationReason;
      }
    }

    const [updated] = await this.db
      .update(rentalAgreements)
      .set(updateData)
      .where(eq(rentalAgreements.id, agreementId))
      .returning();
    return updated;
  }

  async createAgreementTerm(data: {
    termType: string;
    title: string;
    content: string;
    version?: string;
    orderIndex?: number;
    isActive?: boolean;
  }) {
    const termData = {
      termType: data.termType,
      title: data.title,
      content: data.content,
      version: data.version || "1.0",
      orderIndex: data.orderIndex || 0,
      isActive: data.isActive !== undefined ? data.isActive : true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    console.log("Inserting agreement term with data:", termData);

    const [term] = await this.db
      .insert(agreementTerms)
      .values(termData)
      .returning();

    console.log("Agreement term inserted successfully:", term);
    return term;
  }
  async updateAgreementTerm(
    id: number,
    data: {
      title?: string;
      content?: string;
      isActive?: boolean;
      orderIndex?: number;
    },
  ) {
    const [updated] = await this.db
      .update(agreementTerms)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(agreementTerms.id, id))
      .returning();
    return updated;
  }
  async adjustQuantityAndAmount(
    orderId: number,
    deviceId: number,
  ): Promise<void> {
    try {
      console.log(
        `🔄 Starting quantity and amount adjustment for order ${orderId}, device ${deviceId}`,
      );

      // 1. Get order and device details
      const order = await this.getOrder(orderId);
      const device = await this.getDeviceSerialNumber(deviceId);

      if (!order || !device) {
        console.warn(
          `Order ${orderId} or device ${deviceId} not found. Skipping adjustment.`,
        );
        return;
      }

      // 2. Parse order items
      const orderItems =
        typeof order.items === "string" ? JSON.parse(order.items) : order.items;
      if (!orderItems || !Array.isArray(orderItems)) {
        console.warn(
          `Order ${orderId} has invalid items structure. Skipping adjustment.`,
        );
        return;
      }

      // 3. Calculate current monthly amount and total quantity per item
      const currentMonthlyAmount = order.monthlyAmount || 0;
      console.log(
        `💰 Current order monthly amount: ${currentMonthlyAmount} ${order.currency}`,
      );

      // 4. Calculate total quantity of devices in the order
      let totalQuantity = 0;
      for (const item of orderItems) {
        if (item.quantity) {
          totalQuantity += item.quantity;
        }
        // Account for bundle items' total quantity if applicable
        if (item.bundleId && item.bundleItemQTY) {
          totalQuantity += item.bundleItemQTY - (item.quantity || 0); // Add only the extra quantity from bundleItemQTY
        }
      }

      console.log(`📦 Total quantity in order: ${totalQuantity}`);

      if (totalQuantity <= 0) {
        console.warn(
          `No devices found in order ${orderId}. Skipping adjustment.`,
        );
        return;
      }

      // 5. Calculate per-item monthly amount using your suggested formula
      const monthlyAmountPerItem = Math.round(
        currentMonthlyAmount / totalQuantity,
      );
      const newMonthlyAmount = Math.round(
        currentMonthlyAmount - monthlyAmountPerItem,
      );

      console.log(
        `📊 Monthly amount per item: ${monthlyAmountPerItem} ${order.currency}`,
      );
      console.log(
        `📊 New monthly amount: ${newMonthlyAmount} ${order.currency}`,
      );

      // 6. Update order items to reduce quantity by 1 for the returned product
      let itemUpdated = false;
      for (const item of orderItems) {
        // For bundle items, check if this device belongs to the bundle
        if (item.bundleId && item.bundleItems) {
          const bundleItemMatch = item.bundleItems.some(
            (bundleItem: any) =>
              bundleItem.productId === device.productId ||
              bundleItem.id === device.productId,
          );

          if (bundleItemMatch && item.bundleItemQTY && item.bundleItemQTY > 0) {
            // Reduce bundleItemQTY for bundle items
            item.bundleItemQTY -= 1;
            if (!item.returnedQuantity) item.returnedQuantity = 0;
            item.returnedQuantity += 1;
            itemUpdated = true;
            console.log(
              `📦 Updated bundle item ${item.name}: bundleItemQTY ${item.bundleItemQTY + 1} → ${item.bundleItemQTY}, returned: ${item.returnedQuantity}`,
            );
            break;
          }
        } else {
          // For regular items, use existing logic
          const matches =
            item.productId === device.productId || item.id === device.productId;

          if (matches && item.quantity > 0) {
            item.quantity -= 1;
            if (!item.returnedQuantity) item.returnedQuantity = 0;
            item.returnedQuantity += 1;
            itemUpdated = true;
            console.log(
              `📦 Updated item ${item.name}: quantity ${item.quantity + 1} → ${item.quantity}, returned: ${item.returnedQuantity}`,
            );
            break;
          }
        }
      }

      if (!itemUpdated) {
        console.warn(
          `Could not find matching product in order items for device ${deviceId}. Device productId: ${device.productId}, Available items:`,
          orderItems.map((item) => ({
            name: item.name,
            productId: item.productId,
            id: item.id,
            bundleId: item.bundleId,
            bundleItemQTY: item.bundleItemQTY,
            quantity: item.quantity,
            bundleItems: item.bundleItems
              ? item.bundleItems.map((bi: any) => ({
                  productId: bi.productId,
                  name: bi.product?.name,
                }))
              : null,
          })),
        );
        // Still proceed with monthly amount adjustment even if item matching fails
        console.log(`Proceeding with monthly amount adjustment anyway...`);
      }

      // 7. Update the order with new monthly amount and items
      await this.updateOrderBilling(orderId, {
        monthlyAmount: newMonthlyAmount,
      });

      // 8. Update order items
      await this.updateOrder(orderId, {
        items: JSON.stringify(orderItems),
      });

      // 9. Update Stripe subscription item price if this is a Stripe subscription
      if (
        order.stripeSubscriptionId &&
        order.stripeSubscriptionItemId &&
        newMonthlyAmount !== currentMonthlyAmount
      ) {
        try {
          // Check if it's an exchange return for proration decision
          const device = await this.getDeviceSerialNumber(deviceId);
          let useProration = true; // Default to true for exchanges

          if (device) {
            const returnRequest =
              await this.getReturnRequestByDeviceId(deviceId);
            useProration = returnRequest?.requestType === "exchange"; // Only use proration for exchanges
          }

          await this.updateStripeSubscriptionItemPrice(
            order,
            newMonthlyAmount,
            useProration,
          );
        } catch (stripeError) {
          console.error(
            `Failed to update Stripe subscription item price for order ${orderId}:`,
            stripeError,
          );
          // Don't fail the entire operation if Stripe update fails
        }
      }

      console.log(`✅ Successfully adjusted order ${orderId}:`);
      console.log(
        `   - Monthly amount: ${currentMonthlyAmount} → ${newMonthlyAmount} ${order.currency}`,
      );
      console.log(`   - Removed 1 device from quantity`);

      // Log item quantities
      for (const item of orderItems) {
        if (item.returnedQuantity) {
          if (item.bundleId && item.bundleItemQTY !== undefined) {
            console.log(
              `   - ${item.name}: Bundle Qty ${item.quantity}, Device Qty ${item.bundleItemQTY} (${item.returnedQuantity} devices returned)`,
            );
          } else {
            console.log(
              `   - ${item.name}: Qty ${item.quantity} (${item.returnedQuantity} returned)`,
            );
          }
        }
      }
    } catch (error) {
      console.error(
        `❌ Error adjusting quantity and amount for order ${orderId}, device ${deviceId}:`,
        error,
      );
      throw error;
    }
  }

  async processExchangeRefund(
    device: any,
    order: any,
    deviceId: number,
  ): Promise<void> {
    try {
      // Parse order items to get device-specific pricing
      const orderItems =
        typeof order.items === "string" ? JSON.parse(order.items) : order.items;
      if (!orderItems || !Array.isArray(orderItems)) {
        console.warn(
          `Order ${device.orderId} has invalid items structure. Skipping refund calculation.`,
        );
        return;
      }

      // Find the specific product in order items that matches the returned device
      let deviceRefundAmount = 0;
      let deviceProduct = null;

      for (const item of orderItems) {
        if (item.bundleId && item.bundleItems) {
          const bundleItemMatch = item.bundleItems.some(
            (bundleItem: any) =>
              bundleItem.productId === device.productId ||
              bundleItem.id === device.productId,
          );

          if (bundleItemMatch && item.bundleItemQTY !== undefined) {
            // Calculate per-device monthly amount from the bundle item
            let itemMonthlyAmount = 0;
            const bundleItem = item.bundleItems.find(
              (bi: any) =>
                bi.productId === device.productId || bi.id === device.productId,
            );

            if (!bundleItem) continue; // Should not happen if bundleItemMatch is true, but for safety

            switch (order.currency?.toLowerCase()) {
              case "usd":
                itemMonthlyAmount =
                  bundleItem.price?.monthlyPrice?.priceInCents || 0;
                deviceRefundAmount = Math.round(itemMonthlyAmount);
                break;
              case "aed":
                itemMonthlyAmount =
                  bundleItem.price?.monthlyPrice?.priceAED || 0;
                deviceRefundAmount = Math.round(itemMonthlyAmount);
                break;
              case "sar":
                itemMonthlyAmount =
                  bundleItem.price?.monthlyPrice?.priceSAR || 0;
                deviceRefundAmount = Math.round(itemMonthlyAmount);
                break;
              default:
                itemMonthlyAmount =
                  bundleItem.price?.monthlyPrice?.priceInCents ||
                  bundleItem.price?.monthlyPrice?.priceAED ||
                  bundleItem.price?.monthlyPrice?.priceSAR ||
                  0;
                deviceRefundAmount = Math.round(itemMonthlyAmount);
                break;
            }

            deviceProduct = bundleItem.product; // Assuming bundleItem has product details

            console.log(
              `📱 Found matching bundle item for device ${deviceId} in ${item.name}`,
            );
            console.log(
              `📊 Device monthly amount: ${deviceRefundAmount} ${order.currency} (rounded to integer)`,
            );
            break; // Exit after finding the first match
          }
        } else {
          // For regular items
          if (
            item.productId === device.productId ||
            item.id === device.productId
          ) {
            let itemMonthlyAmount = 0;

            switch (order.currency?.toLowerCase()) {
              case "usd":
                itemMonthlyAmount = item.price?.monthlyPrice?.priceInCents || 0;
                deviceRefundAmount = Math.round(itemMonthlyAmount);
                break;
              case "aed":
                itemMonthlyAmount = item.price?.monthlyPrice?.priceAED || 0;
                deviceRefundAmount = Math.round(itemMonthlyAmount);
                break;
              case "sar":
                itemMonthlyAmount = item.price?.monthlyPrice?.priceSAR || 0;
                deviceRefundAmount = Math.round(itemMonthlyAmount);
                break;
              default:
                itemMonthlyAmount =
                  item.price?.monthlyPrice?.priceInCents ||
                  item.price?.monthlyPrice?.priceAED ||
                  item.price?.monthlyPrice?.priceSAR ||
                  0;
                deviceRefundAmount = Math.round(itemMonthlyAmount);
                break;
            }

            deviceProduct = item.product; // Assuming item has product details
            console.log(
              `📱 Found matching regular item for device ${deviceId}`,
            );
            console.log(
              `📊 Device monthly amount: ${deviceRefundAmount} ${order.currency} (rounded to integer)`,
            );
            break; // Exit after finding the first match
          }
        }
      }

      if (deviceRefundAmount === 0 && !deviceProduct) {
        console.warn(
          `Could not determine monthly amount or product details for device ${deviceId} in order ${device.orderId}. Skipping refund calculation.`,
        );
        return;
      }

      // Calculate prorated refund based on remaining days in current billing period
      const currentDate = new Date();
      const nextBillingDate = order.nextBillingDate
        ? new Date(order.nextBillingDate)
        : null;

      let proratedRefundAmount = deviceRefundAmount;

      if (nextBillingDate && nextBillingDate > currentDate) {
        const totalDaysInPeriod = 30; // Assuming monthly billing
        const remainingDays = Math.ceil(
          (nextBillingDate.getTime() - currentDate.getTime()) /
            (24 * 60 * 60 * 1000),
        );
        const proratedRatio = Math.max(
          0,
          Math.min(1, remainingDays / totalDaysInPeriod),
        );
        proratedRefundAmount =
          Math.round(deviceRefundAmount * proratedRatio * 100) / 100;

        console.log(
          `📊 Prorated calculation: ${remainingDays} days remaining out of ${totalDaysInPeriod}, ratio: ${proratedRatio}`,
        );
      } else if (!nextBillingDate) {
        console.warn(
          `Order ${device.orderId} has no nextBillingDate. Assuming full refund for the remaining period.`,
        );
        proratedRefundAmount = deviceRefundAmount;
      }

      // Apply tax rate if applicable
      const taxRate = parseFloat(order.taxRate || "0");
      const taxAmount = Math.round(proratedRefundAmount * taxRate * 100) / 100;
      const totalRefundWithTax =
        Math.round((proratedRefundAmount + taxAmount) * 100) / 100;

      // Create refund invoice
      const invoiceId = `EXCHANGE-REFUND-${device.orderId}-${deviceId}-${Date.now()}`;

      const { invoices } = await import("../shared/schema");

      const refundInvoice = {
        id: invoiceId,
        userId: order.userId,
        month: currentDate.toLocaleString("default", { month: "long" }),
        year: currentDate.getFullYear(),
        items: JSON.stringify([
          {
            orderId: device.orderId,
            deviceId: deviceId,
            productId: device.productId,
            productName: deviceProduct?.name || "Unknown Product",
            serialNumber: device.serialNumber,
            monthlyAmount: deviceRefundAmount,
            proratedRefund: proratedRefundAmount,
            taxAmount: taxAmount,
            totalRefund: totalRefundWithTax,
            returnDate: currentDate,
            refundType: "exchange_refund",
          },
        ]),
        totalAmount: totalRefundWithTax,
        currency: order.currency || "USD",
        status: "refunded",
        paymentMethod: "wallet",
        generatedAt: currentDate,
        paidAt: currentDate,
        chargeDate: currentDate,
      };

      // Save refund invoice to database
      await this.db.insert(invoices).values(refundInvoice);

      // Process refund to customer's saved card
      let refundMethod = "wallet";
      try {
        const user = await this.getUser(order.userId);
        if (user?.stripeCustomerId) {
          const { stripe } = await import("./stripe");

          // Get customer's default payment method
          const customer = await stripe.customers.retrieve(
            user.stripeCustomerId,
          );
          if (customer && !customer.deleted && customer.default_source) {
            // Create refund to the customer's card
            const refund = await stripe.refunds.create({
              amount: Math.round(totalRefundWithTax * 100), // Convert to cents for USD
              currency: (order.currency || "USD").toLowerCase(),
              customer: user.stripeCustomerId,
              reason: "requested_by_customer",
              metadata: {
                orderId: device.orderId.toString(),
                deviceId: deviceId.toString(),
                refundType: "exchange_refund",
                serialNumber: device.serialNumber,
              },
            });

            refundMethod = "stripe_refund";
            console.log(
              `💳 Exchange refund processed to card: ${refund.id} - Amount: ${totalRefundWithTax} ${order.currency?.toUpperCase()}`,
            );
          } else {
            // Fallback to wallet if no card available
            console.log(
              `⚠️ No saved card found for user ${order.userId}, crediting wallet instead`,
            );
            await this.updateUserWalletBalance(
              order.userId,
              totalRefundWithTax,
              order.currency,
            );
          }
        } else {
          // Fallback to wallet if no Stripe customer
          console.log(
            `⚠️ No Stripe customer ID for user ${order.userId}, crediting wallet instead`,
          );
          await this.updateUserWalletBalance(
            order.userId,
            totalRefundWithTax,
            order.currency,
          );
        }
      } catch (stripeError) {
        console.error(
          `❌ Error processing card refund for device ${deviceId}:`,
          stripeError,
        );
        // Fallback to wallet on error
        await this.updateUserWalletBalance(
          order.userId,
          totalRefundWithTax,
          order.currency,
        );
        refundMethod = "wallet";
      }

      // Create a billing history record for the refund
      await this.createBillingHistory({
        orderId: device.orderId,
        amount: -totalRefundWithTax, // Negative amount indicates a refund
        currency: order.currency || "USD",
        status: "refunded",
        paymentMethod: refundMethod,
        stripeSubscriptionId: order.stripeSubscriptionId || null,
        adminNotes: `Exchange refund (${refundMethod}) - Device ID: ${deviceId}, Serial: ${device.serialNumber}, Product: ${deviceProduct?.name || "Unknown"}, Original Monthly: ${deviceRefundAmount}, Prorated: ${proratedRefundAmount}, Tax: ${taxAmount}, Total: ${totalRefundWithTax}`,
      });

      // Send email notification to user about the refund
      try {
        const user = await this.getUser(order.userId);
        if (user?.email) {
          const { sendDeviceReturnNotificationEmail } = await import(
            "./emailService"
          );

          await sendDeviceReturnNotificationEmail(user.email, {
            deviceId: deviceId,
            serialNumber: device.serialNumber,
            status: "returned",
            returnCondition: "good", // Default condition, can be made dynamic
            processedAt: currentDate,
            returnReason: "exchange",
            invoiceType: "refund", // Indicate this is a refund
          });

          console.log(
            `📧 Exchange refund notification sent to ${user.email} for device ${deviceId}`,
          );
        }
      } catch (emailError) {
        console.error(
          `Failed to send exchange refund notification email for device ${deviceId}:`,
          emailError,
        );
      }

      console.log(
        `✅ Successfully processed exchange refund for device ${deviceId}:`,
      );
      console.log(
        `   - Original Monthly Amount: ${deviceRefundAmount} ${order.currency}`,
      );
      console.log(
        `   - Prorated Refund: ${proratedRefundAmount} ${order.currency}`,
      );
      console.log(`   - Tax: ${taxAmount} ${order.currency}`);
      console.log(
        `   - Total Refunded: ${totalRefundWithTax} ${order.currency}`,
      );
      console.log(`   - Invoice ID: ${invoiceId}`);
      console.log(`   - User ID: ${order.userId}`);
    } catch (error) {
      console.error(
        `❌ Error processing exchange refund for device ${deviceId}:`,
        error,
      );
      throw error;
    }
  }

  async processOrderRefund(
    orderId: number,
    refundType: "full" | "partial" = "full",
    specificDeviceIds?: number[],
  ): Promise<void> {
    try {
      console.log(
        `🔄 Processing ${refundType} order refund for order ${orderId}`,
      );

      // 1. Get order details
      const order = await this.getOrder(orderId);
      if (!order) {
        throw new Error(`Order ${orderId} not found`);
      }

      // 2. Get all devices for this order
      const allDevices = await this.getAllDeviceSerialNumbers();
      const orderDevices = allDevices.filter(
        (device) => device.orderId === orderId,
      );

      if (orderDevices.length === 0) {
        console.warn(`No devices found for order ${orderId}`);
        return;
      }

      // 3. Filter devices based on refund type
      const devicesToRefund =
        refundType === "full"
          ? orderDevices
          : orderDevices.filter((device) =>
              specificDeviceIds?.includes(device.id),
            );

      if (devicesToRefund.length === 0) {
        console.warn(`No devices to refund for order ${orderId}`);
        return;
      }

      // 4. Parse order items for pricing
      const orderItems =
        typeof order.items === "string" ? JSON.parse(order.items) : order.items;

      let totalRefundAmount = 0;
      const refundDetails = [];

      // 5. Calculate refund for each device
      for (const device of devicesToRefund) {
        let matchingItem = null;
        let perDeviceMonthlyAmount = 0;

        // Find the matching item in orderItems for the current device
        if (orderItems && Array.isArray(orderItems)) {
          matchingItem = orderItems.find((item: any) => {
            if (item.bundleId && item.bundleItems) {
              // Check if the device belongs to a bundle item
              return item.bundleItems.some(
                (bundleItem: any) =>
                  bundleItem.productId === device.productId ||
                  bundleItem.id === device.productId,
              );
            } else {
              // Check for regular product match
              return (
                item.productId === device.productId ||
                item.id === device.productId
              );
            }
          });
        }

        if (matchingItem) {
          // Determine the monthly amount based on currency and item type
          switch (order.currency?.toLowerCase()) {
            case "usd":
              perDeviceMonthlyAmount =
                matchingItem.bundleId && matchingItem.bundleItems
                  ? matchingItem.bundleItems.find(
                      (bi: any) =>
                        bi.productId === device.productId ||
                        bi.id === device.productId,
                    )?.price?.monthlyPrice?.priceInCents || 0
                  : matchingItem.price?.monthlyPrice?.priceInCents || 0;
              break;
            case "aed":
              perDeviceMonthlyAmount =
                matchingItem.bundleId && matchingItem.bundleItems
                  ? matchingItem.bundleItems.find(
                      (bi: any) =>
                        bi.productId === device.productId ||
                        bi.id === device.productId,
                    )?.price?.monthlyPrice?.priceAED || 0
                  : matchingItem.price?.monthlyPrice?.priceAED || 0;
              break;
            case "sar":
              perDeviceMonthlyAmount =
                matchingItem.bundleId && matchingItem.bundleItems
                  ? matchingItem.bundleItems.find(
                      (bi: any) =>
                        bi.productId === device.productId ||
                        bi.id === device.productId,
                    )?.price?.monthlyPrice?.priceSAR || 0
                  : matchingItem.price?.monthlyPrice?.priceSAR || 0;
              break;
            default:
              // Fallback to USD if currency is not recognized
              perDeviceMonthlyAmount =
                matchingItem.bundleId && matchingItem.bundleItems
                  ? matchingItem.bundleItems.find(
                      (bi: any) =>
                        bi.productId === device.productId ||
                        bi.id === device.productId,
                    )?.price?.monthlyPrice?.priceInCents || 0
                  : matchingItem.price?.monthlyPrice?.priceInCents || 0;
              break;
          }
          perDeviceMonthlyAmount = Math.round(perDeviceMonthlyAmount); // Ensure it's rounded

          // Calculate prorated amount
          const currentDate = new Date();
          const nextBillingDate = order.nextBillingDate
            ? new Date(order.nextBillingDate)
            : null;

          let proratedRefundAmount = perDeviceMonthlyAmount;

          if (nextBillingDate && nextBillingDate > currentDate) {
            const totalDaysInPeriod = 30; // Assuming monthly billing
            const remainingDays = Math.ceil(
              (nextBillingDate.getTime() - currentDate.getTime()) /
                (24 * 60 * 60 * 1000),
            );
            const proratedRatio = Math.max(
              0,
              Math.min(1, remainingDays / totalDaysInPeriod),
            );
            proratedRefundAmount =
              Math.round(perDeviceMonthlyAmount * proratedRatio * 100) / 100;
          } else if (!nextBillingDate) {
            console.warn(
              `Order ${orderId} has no nextBillingDate. Assuming full refund for the remaining period for device ${device.serialNumber}.`,
            );
            proratedRefundAmount = perDeviceMonthlyAmount; // Fallback to full monthly amount if no next billing date
          }

          // Apply tax
          const taxRate = parseFloat(order.taxRate || "0");
          const taxAmount =
            Math.round(proratedRefundAmount * taxRate * 100) / 100;
          const deviceTotalRefund =
            Math.round((proratedRefundAmount + taxAmount) * 100) / 100;

          totalRefundAmount += deviceTotalRefund;

          // Get product name for logging
          let productName = "Unknown Product";
          if (matchingItem) {
            if (matchingItem.bundleId && matchingItem.bundleItems) {
              const bundleItem = matchingItem.bundleItems.find(
                (bi: any) =>
                  bi.productId === device.productId ||
                  bi.id === device.productId,
              );
              productName =
                bundleItem?.product?.name ||
                bundleItem?.name ||
                "Unknown Bundle Item";
            } else {
              productName = matchingItem.name || "Unknown Product";
            }
          }

          refundDetails.push({
            deviceId: device.id,
            serialNumber: device.serialNumber,
            productName: productName,
            monthlyAmount: perDeviceMonthlyAmount,
            proratedRefund: proratedRefundAmount,
            taxAmount: taxAmount,
            totalRefund: deviceTotalRefund,
          });
        } else {
          console.warn(
            `No matching item found in order ${orderId} for device ${device.serialNumber} (ProductID: ${device.productId}). Skipping refund calculation for this device.`,
          );
        }
      }

      if (totalRefundAmount === 0) {
        console.warn(
          `No refund amount calculated for order ${orderId}. No action taken.`,
        );
        return;
      }

      // 6. Create comprehensive refund invoice
      const invoiceId = `ORDER-REFUND-${orderId}-${refundType.toUpperCase()}-${Date.now()}`;
      const currentDate = new Date();

      const { invoices } = await import("../shared/schema");

      const refundInvoice = {
        id: invoiceId,
        userId: order.userId,
        month: currentDate.toLocaleString("default", { month: "long" }),
        year: currentDate.getFullYear(),
        items: JSON.stringify({
          orderId: orderId,
          refundType: refundType,
          devicesRefunded: refundDetails.length,
          totalDevicesInOrder: orderDevices.length,
          refundDetails: refundDetails,
          refundDate: currentDate,
        }),
        totalAmount: totalRefundAmount,
        currency: order.currency || "USD",
        status: "refunded",
        paymentMethod: "wallet",
        generatedAt: currentDate,
        paidAt: currentDate,
        chargeDate: currentDate,
      };

      // 7. Save refund invoice
      await this.db.insert(invoices).values(refundInvoice);

      // 8. Process refund to customer's saved card
      let refundMethod = "wallet";
      try {
        const user = await this.getUser(order.userId);
        if (user?.stripeCustomerId) {
          const { stripe } = await import("./stripe");

          // Get customer's default payment method
          const customer = await stripe.customers.retrieve(
            user.stripeCustomerId,
          );
          if (customer && !customer.deleted && customer.default_source) {
            // Create refund to the customer's card
            const refund = await stripe.refunds.create({
              amount: Math.round(totalRefundAmount * 100), // Convert to cents for USD
              currency: (order.currency || "USD").toLowerCase(),
              customer: user.stripeCustomerId,
              reason: "requested_by_customer",
              metadata: {
                orderId: orderId.toString(),
                refundType: refundType,
                devicesRefunded: refundDetails.length.toString(),
                totalDevices: orderDevices.length.toString(),
              },
            });

            refundMethod = "stripe_refund";
            console.log(
              `💳 Order refund processed to card: ${refund.id} - Amount: ${totalRefundAmount} ${order.currency?.toUpperCase()}`,
            );
          } else {
            // Fallback to wallet if no card available
            console.log(
              `⚠️ No saved card found for user ${order.userId}, crediting wallet instead`,
            );
            await this.updateUserWalletBalance(
              order.userId,
              totalRefundAmount,
              order.currency,
            );
          }
        } else {
          // Fallback to wallet if no Stripe customer
          console.log(
            `⚠️ No Stripe customer ID for user ${order.userId}, crediting wallet instead`,
          );
          await this.updateUserWalletBalance(
            order.userId,
            totalRefundAmount,
            order.currency,
          );
        }
      } catch (stripeError) {
        console.error(
          `❌ Error processing card refund for order ${orderId}:`,
          stripeError,
        );
        // Fallback to wallet on error
        await this.updateUserWalletBalance(
          order.userId,
          totalRefundAmount,
          order.currency,
        );
        refundMethod = "wallet";
      }

      // 9. Create billing history
      await this.createBillingHistory({
        orderId: orderId,
        amount: -totalRefundAmount,
        currency: order.currency || "USD",
        status: "refunded",
        paymentMethod: refundMethod,
        stripeSubscriptionId: order.stripeSubscriptionId || null,
        adminNotes: `${refundType} order refund (${refundMethod}) - ${refundDetails.length} devices refunded out of ${orderDevices.length} total devices. Total refund: ${totalRefundAmount}`,
      });

      // 10. Send email notification
      try {
        const user = await this.getUser(order.userId);
        if (user?.email) {
          const { sendEmail } = await import("./emailService");

          const devicesList = refundDetails
            .map(
              (device) => `
            <tr>
              <td style="padding: 8px; border: 1px solid #ddd;">${device.serialNumber}</td>
              <td style="padding: 8px; border: 1px solid #ddd;">${device.productName}</td>
              <td style="padding: 8px; border: 1px solid #ddd;">${device.monthlyAmount.toFixed(2)}</td>
              <td style="padding: 8px; border: 1px solid #ddd;">${device.proratedRefund.toFixed(2)}</td>
              <td style="padding: 8px; border: 1px solid #ddd;">${device.taxAmount.toFixed(2)}</td>
              <td style="padding: 8px; border: 1px solid #ddd;">${device.totalRefund.toFixed(2)}</td>
            </tr>
          `,
            )
            .join("");

          await sendEmail({
            to: user.email,
            subject: `${refundType === "full" ? "Complete" : "Partial"} Order Refund - Invoice ${invoiceId}`,
            content: `
              <h2 style="color: #333; margin-bottom: 20px;">${refundType === "full" ? "Complete" : "Partial"} Order Refund Processed</h2>
              <p style="color: #666; line-height: 1.6; margin-bottom: 20px;">
                Your ${refundType} order refund has been processed and the amount has been credited to your wallet.
              </p>
              <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px; margin: 20px 0;">
                <p style="margin: 5px 0;"><strong>Invoice ID:</strong> ${invoiceId}</p>
                <p style="margin: 5px 0;"><strong>Order ID:</strong> ${orderId}</p>
                <p style="margin: 5px 0;"><strong>Refund Type:</strong> ${refundType === "full" ? "Complete Order" : "Partial Order"}</p>
                <p style="margin: 5px 0;"><strong>Devices Refunded:</strong> ${refundDetails.length} out of ${orderDevices.length}</p>
                <p style="margin: 5px 0;"><strong>Total Refund Amount:</strong> ${totalRefundAmount.toFixed(2)} ${order.currency?.toUpperCase()}</p>
                <p style="margin: 5px 0;"><strong>Refund Date:</strong> ${currentDate.toLocaleDateString()}</p>
              </div>

              <h3 style="color: #333; margin: 20px 0 10px 0;">Refund Breakdown:</h3>
              <table style="width: 100%; border-collapse: collapse; margin: 10px 0;">
                <thead>
                  <tr style="background-color: #f0f0f0;">
                    <th style="padding: 8px; border: 1px solid #ddd; text-align: left;">Serial Number</th>
                    <th style="padding: 8px; border: 1px solid #ddd; text-align: left;">Product</th>
                    <th style="padding: 8px; border: 1px solid #ddd; text-align: left;">Monthly</th>
                    <th style="padding: 8px; border: 1px solid #ddd; text-align: left;">Prorated</th>
                    <th style="padding: 8px; border: 1px solid #ddd; text-align: left;">Tax</th>
                    <th style="padding: 8px; border: 1px solid #ddd; text-align: left;">Total</th>
                  </tr>
                </thead>
                <tbody>
                  ${devicesList}
                </tbody>
              </table>

              <p style="color: #666; line-height: 1.6; margin-bottom: 20px;">
                The refund amount will be processed to your original payment method within 5-7 business days.
              </p>
              <div style="text-align: center; margin: 30px 0;">
                <a href="${process.env.APP_URL}/my-account"
                   style="background-color: #28a745; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">
                  View My Account
                </a>
              </div>
            `,
            isHtml: true,
          });

          console.log(
            `📧 Order refund notification sent to ${user.email} for invoice ${invoiceId}`,
          );
        }
      } catch (emailError) {
        console.error(
          `Failed to send order refund notification email for ${invoiceId}:`,
          emailError,
        );
      }

      console.log(
        `✅ Successfully processed ${refundType} order refund for order ${orderId}:`,
      );
      console.log(
        `   - Devices refunded: ${refundDetails.length}/${orderDevices.length}`,
      );
      console.log(
        `   - Total refund amount: ${totalRefundAmount} ${order.currency}`,
      );
      console.log(`   - Invoice ID: ${invoiceId}`);
    } catch (error) {
      console.error(
        `❌ Error processing order refund for order ${orderId}:`,
        error,
      );
      throw error;
    }
  }

  // Get orders without signed rental agreements
  async getOrdersWithoutSignedAgreements(): Promise<any[]> {
    try {
      console.log("Fetching orders without signed rental agreements...");

      // Get all orders with status 'paid' or 'delivered' that don't have rental agreements
      const ordersWithoutAgreements = await this.db
        .select({
          id: orders.id,
          userId: orders.userId,
          items: orders.items,
          status: orders.status,
          paymentStatus: orders.paymentStatus,
          totalAmount: orders.totalAmount,
          currency: orders.currency,
          createdAt: orders.createdAt,
          userName: users.name,
          userEmail: users.email,
          hasAgreement:
            sql`CASE WHEN ${rentalAgreements.id} IS NOT NULL THEN true ELSE false END`.as(
              "hasAgreement",
            ),
        })
        .from(orders)
        .leftJoin(users, eq(orders.userId, users.id))
        .leftJoin(rentalAgreements, eq(orders.id, rentalAgreements.orderId))
        .where(
          and(
            or(
              eq(orders.status, "paid"),
              eq(orders.status, "delivered"),
              eq(orders.status, "processing"),
            ),
            sql`${rentalAgreements.id} IS NULL`,
          ),
        )
        .orderBy(desc(orders.createdAt));

      console.log(
        `Found ${ordersWithoutAgreements.length} orders without signed rental agreements`,
      );
      return ordersWithoutAgreements;
    } catch (error) {
      console.error("Error fetching orders without signed agreements:", error);
      return [];
    }
  }

  // Helper method to check if an order should be cancelled after a device return
  async shouldCancelOrderOnReturn(orderId: number): Promise<boolean> {
    try {
      console.log(`Checking if order ${orderId} should be cancelled...`);

      // Get all active devices for this order
      const activeDevices = await this.db
        .select({ id: deviceSerialNumbers.id })
        .from(deviceSerialNumbers)
        .where(
          and(
            eq(deviceSerialNumbers.orderId, orderId),
            // Consider devices that are not 'returned' or 'cancelled' as active
            // You might need to adjust this logic based on your exact device statuses
            // For example, if 'pending_return' should also be considered inactive for order cancellation purposes
            isNotNull(deviceSerialNumbers.id), // Basic check for existence
            sql`${deviceSerialNumbers.status} NOT IN ('returned', 'cancelled', 'lost', 'stolen')`,
          ),
        );

      console.log(
        `Found ${activeDevices.length} active devices for order ${orderId}`,
      );

      // If no active devices are found, the order should be cancelled
      return activeDevices.length === 0;
    } catch (error) {
      console.error(
        `Error checking if order ${orderId} should be cancelled:`,
        error,
      );
      return false; // Default to not cancelling if an error occurs
    }
  }

  async processDeviceReturn(deviceId: number, data: any, userId?: number) {
    try {
      const updateData = {
        status: data.status,
        returnCondition: data.returnCondition,
        returnNotes: data.returnNotes,
        returnImages: data.returnImages,
        processedBy: data.processedBy,
        actualReturnDate: data.actualReturnDate || new Date(),
        updatedAt: new Date(),
      };

      console.log(
        `Processing device return for device ${deviceId} with data:`,
        updateData,
      );

      const [updated] = await this.db
        .update(deviceSerialNumbers)
        .set(updateData)
        .where(eq(deviceSerialNumbers.id, deviceId))
        .returning();

      if (updated) {
        console.log(
          `✅ Device ${deviceId} successfully processed with status: ${data.status}`,
        );
        // Get return request to check the reason
        const returnRequest = await this.getReturnRequestByDeviceId(deviceId);
        const isDamageReport = returnRequest?.reason === "damage_report";
        const returnType = returnRequest?.requestType; // Get the return type (e.g., 'early_return', 'exchange', 'end_rental')
        const processedBy = data.processedBy; // Assuming processedBy is available in data
        // Update related return request to completed
        if (data.status === "returned" || data.status === "damaged") {
          try {
            await this.db
              .update(returnRequests)
              .set({
                status: "completed",
                processedAt: new Date(),
                processedBy: data.processedBy,
                updatedAt: new Date(),
              })
              .where(eq(returnRequests.deviceSerialId, deviceId));
            console.log(
              `✅ Return request for device ${deviceId} marked as completed`,
            );
            if (isDamageReport) {
              console.log(
                `📋 Processing damage report for device ${deviceId} - removing item without penalty or refund`,
              );
              // For damage reports, just adjust quantity and amount without penalty or refund
              await this.adjustQuantityAndAmount(updated.orderId, deviceId);

              // Check if order should be cancelled
              const order = await this.getOrder(updated.orderId);
              if (order) {
                const orderItems = typeof order.items === "string" ? JSON.parse(order.items) : order.items;
                const totalRemainingQty = (orderItems || []).reduce((sum: number, item: any) => {
                  if (item.bundleId && item.bundleItemQTY !== undefined) return sum + (item.bundleItemQTY || 0);
                  return sum + (item.quantity || 0);
                }, 0);
                // Only cancel if ALL devices are gone — do not cancel based on monthlyAmount
                if (totalRemainingQty === 0) {
                  await this.updateOrderBilling(updated.orderId, {
                    status: "cancelled",
                    paymentStatus: "completed",
                    cancelledAt: new Date(),
                    remainingPayments: 0,
                    nextBillingDate: null,
                  });

                  // Remove Stripe subscription item and check if subscription should be cancelled
                  if (
                    order.stripeSubscriptionId &&
                    order.stripeSubscriptionItemId
                  ) {
                    try {
                      const { stripe } = await import("./stripe");
                      await stripe.subscriptionItems.del(
                        order.stripeSubscriptionItemId,
                        {
                          proration_behavior: "none",
                        },
                      );
                      console.log(
                        `✅ Removed Stripe subscription item for damage report - order ${updated.orderId}`,
                      );

                      // Clear the subscription item ID on the order
                      await this.updateOrderBilling(updated.orderId, {
                        stripeSubscriptionItemId: null,
                      });

                      // Check if any other active orders are using this subscription
                      const ordersWithSameSubscription = await this.getOrdersByStripeSubscriptionId(order.stripeSubscriptionId);
                      const activeOrdersWithSubscription = ordersWithSameSubscription.filter(
                        (o) => o.id !== updated.orderId && o.status !== "cancelled" && o.monthlyAmount && o.monthlyAmount > 0
                      );

                      // Only schedule subscription cancellation if no other orders are using it
                      if (activeOrdersWithSubscription.length === 0) {
                        await stripe.subscriptions.update(order.stripeSubscriptionId, {
                          cancel_at_period_end: true,
                        });
                        console.log(
                          `✅ Stripe subscription ${order.stripeSubscriptionId} scheduled to cancel at period end - no other active orders using it`,
                        );
                      } else {
                        console.log(
                          `ℹ️ Stripe subscription ${order.stripeSubscriptionId} kept active - ${activeOrdersWithSubscription.length} other orders still using it`,
                        );
                      }
                    } catch (stripeError) {
                      console.error(
                        `❌ Error managing Stripe subscription for damage report:`,
                        stripeError,
                      );
                    }
                  }

                  console.log(
                    `✅ Order ${updated.orderId} cancelled due to damage report`,
                  );
                }
              }
            } else {
              // For other return types (exchange, early return), use normal flow
              await this.adjustMonthlyRentalForReturn(deviceId);
            }
          } catch (returnRequestError) {
            console.error(
              `Failed to update return request for device ${deviceId}:`,
              returnRequestError,
            );
          }
        }
        return updated;
      }

      console.log(`❌ No device found with ID ${deviceId}`);
      return null;
    } catch (error) {
      console.error(
        `Error processing device return for device ${deviceId}:`,
        error,
      );
      throw error;
    }
  }

  async adjustMonthlyRentalForReturn(deviceId: number): Promise<void> {
    try {
      // 1. Retrieve the device serial number to get the order ID and product ID
      const device = await this.getDeviceSerialNumber(deviceId);
      if (!device || !device.orderId) {
        console.warn(
          `Device with ID ${deviceId} not found or order ID is missing. Skipping billing adjustment.`,
        );
        return;
      }

      // 2. Get return request to determine if it's an exchange or end_rental
      const returnRequest = await this.getReturnRequestByDeviceId(deviceId);
      const isExchange = returnRequest?.reason === "exchange";
      const isEndRental = returnRequest?.reason === "end_rental";

      console.log(`📋 Processing return for device ${deviceId}:`, {
        type: isEndRental
          ? "END_RENTAL"
          : isExchange
            ? "EXCHANGE"
            : "EARLY RETURN",
        reason: returnRequest?.reason,
        requestType: returnRequest?.requestType,
      });
      // 3. First adjust quantity and monthly amount
      await this.adjustQuantityAndAmount(device.orderId, deviceId);
      // Skip penalty for end_rental - only adjust quantity, no penalty
      if (isEndRental) {
        console.log(
          `ℹ️ End rental return - no penalty will be charged for device ${deviceId}`,
        );
        return;
      }
      // 4. Retrieve the updated order details
      const order = await this.getOrder(device.orderId);
      if (!order) {
        console.warn(
          `Order with ID ${device.orderId} not found. Skipping billing adjustment.`,
        );
        return;
      }

      // 5. Check if the order is a rental order and get the userId
      if (!order.userId) {
        console.warn(
          `Order with ID ${device.orderId} missing user ID. Skipping billing adjustment.`,
        );
        return;
      }

      // 6. Check if order should be cancelled when monthly amount becomes 0
        const orderItems = typeof order.items === "string" ? JSON.parse(order.items) : order.items;
        const totalRemainingQty = (orderItems || []).reduce((sum: number, item: any) => {
          if (item.bundleId && item.bundleItemQTY !== undefined) return sum + (item.bundleItemQTY || 0);
          return sum + (item.quantity || 0);
        }, 0);
        if ( totalRemainingQty === 0) {
        console.log(
          `🚫 Order ${device.orderId} monthly amount is now 0, cancelling order...`,
        );

        try {
          // Cancel the order
          await this.updateOrderBilling(device.orderId, {
            status: "cancelled",
            paymentStatus: "completed",
            cancelledAt: new Date(),
            remainingPayments: 0,
            nextBillingDate: null,
          });

          // Remove Stripe subscription item and check if subscription should be cancelled
          if (order.stripeSubscriptionId && order.stripeSubscriptionItemId) {
            try {
              const { stripe } = await import("./stripe");
              // Remove only the subscription item without proration
              await stripe.subscriptionItems.del(
                order.stripeSubscriptionItemId,
                {
                  proration_behavior: "none",
                },
              );
              console.log(
                `✅ Stripe subscription item ${order.stripeSubscriptionItemId} removed for order ${device.orderId}`,
              );

              // Clear the subscription item ID on the order to prevent future operations on deleted item
              await this.updateOrderBilling(device.orderId, {
                stripeSubscriptionItemId: null,
              });

              // Check if any other active orders are using this subscription
              const ordersWithSameSubscription = await this.getOrdersByStripeSubscriptionId(order.stripeSubscriptionId);
              const activeOrdersWithSubscription = ordersWithSameSubscription.filter(
                (o) => o.id !== device.orderId && o.status !== "cancelled" && o.monthlyAmount && o.monthlyAmount > 0
              );

              // Only schedule subscription cancellation if no other orders are using it
              // Using cancel_at_period_end allows admin to resume it if needed
              if (activeOrdersWithSubscription.length === 0) {
                await stripe.subscriptions.update(order.stripeSubscriptionId, {
                  cancel_at_period_end: true,
                });
                console.log(
                  `✅ Stripe subscription ${order.stripeSubscriptionId} scheduled to cancel at period end - no other active orders using it`,
                );
              } else {
                console.log(
                  `ℹ️ Stripe subscription ${order.stripeSubscriptionId} kept active - ${activeOrdersWithSubscription.length} other orders still using it`,
                );
              }
            } catch (stripeError) {
              console.error(
                `❌ Error managing Stripe subscription for order ${device.orderId}:`,
                stripeError,
              );
            }
          }

          console.log(
            `✅ Order ${device.orderId} successfully cancelled due to no remaining devices`,
          );

          // Send cancellation notification to user
          try {
            const user = await this.getUser(order.userId);
            if (user?.email) {
              const { sendEmail } = await import("./emailService");

              await sendEmail({
                to: user.email,
                subject: `Order #${device.orderId} Cancelled - All Devices Returned`,
                content: `
                      <h2 style="color: #333; margin-bottom: 20px;">Order Cancelled</h2>
                      <p style="color: #666; line-height: 1.6; margin-bottom: 20px;">
                        Your order #${device.orderId} has been automatically cancelled as all devices have been returned.
                      </p>
                      <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px; margin: 20px 0;">
                        <p style="margin: 5px 0;"><strong>Order ID:</strong> ${device.orderId}</p>
                        <p style="margin: 5px 0;"><strong>Status:</strong> Cancelled</p>
                        <p style="margin: 5px 0;"><strong>Cancellation Date:</strong> ${new Date().toLocaleDateString()}</p>
                        <p style="margin: 5px 0;"><strong>Reason:</strong> All devices returned</p>
                      </div>
                      <p style="color: #666; line-height: 1.6; margin-bottom: 20px;">
                        No further charges will be applied to this order. Thank you for using our service.
                      </p>
                    `,
                isHtml: true,
              });

              console.log(
                `📧 Order cancellation notification sent to ${user.email} for order ${device.orderId}`,
              );
            }
          } catch (emailError) {
            console.error(
              `Failed to send order cancellation notification for order ${device.orderId}:`,
              emailError,
            );
          }
        } catch (cancellationError) {
          console.error(
            `❌ Error cancelling order ${device.orderId}:`,
            cancellationError,
          );
        }
      }

      if (isExchange) {
        // For exchanges, process prorated refund
        console.log(`💰 Processing exchange refund for device ${deviceId}`);
        await this.processExchangeRefund(device, order, deviceId);
      } else {
        // For early returns, no refund - penalty will be handled elsewhere
        console.log(
          `🚫 Early return detected for device ${deviceId} - no refund processed`,
        );

        // Send notification about early return (without refund)
        try {
          const user = await this.getUser(order.userId);
          if (user?.email) {
            const { sendDeviceReturnNotificationEmail } = await import(
              "./emailService"
            );

            await sendDeviceReturnNotificationEmail(user.email, {
              deviceId: deviceId,
              serialNumber: device.serialNumber,
              status: "returned",
              returnCondition: "good", // Default condition, can be made dynamic
              processedAt: new Date(),
              returnReason: returnRequest?.reason || "early_return",
              invoiceType: "penalty", // Indicate this will generate penalty
            });

            console.log(
              `📧 Early return notification sent to ${user.email} for device ${deviceId}`,
            );
          }
        } catch (emailError) {
          console.error(
            `Failed to send early return notification email for device ${deviceId}:`,
            emailError,
          );
        }

        console.log(
          `✅ Early return processed for device ${deviceId} - penalty invoice will be generated separately`,
        );
      }
    } catch (error) {
      console.error(
        `❌ Error adjusting monthly rental billing for device ${deviceId}:`,
        error,
      );
    }
  }
  // Admin Permissions methods
  async getAllRoles() {
    return await this.db.select().from(adminRoles).orderBy(adminRoles.name);
  }

  async getRole(id: number) {
    const result = await this.db
      .select()
      .from(adminRoles)
      .where(eq(adminRoles.id, id));
    return result[0];
  }

  async createRole(data: { name: string; description?: string }) {
    try {
      const [role] = await this.db
        .insert(adminRoles) // Corrected from 'roles' to 'adminRoles'
        .values({
          name: data.name,
          description: data.description || null,
        })
        .returning();
      if (!role) {
        throw new Error("Failed to create role - no data returned");
      }
      return role;
    } catch (error: any) {
      console.error("Database error creating role:", error);
      throw new Error(
        `Failed to create role: ${error.message || "Unknown database error"}`,
      );
    }
  }

  async updateRole(id: number, data: any) {
    const result = await this.db
      .update(adminRoles)
      .set(data)
      .where(eq(adminRoles.id, id))
      .returning();
    return result[0];
  }

  async deleteRole(id: number) {
    await this.db.delete(adminRoles).where(eq(adminRoles.id, id));
  }

  async getPermissionsByRole(roleId: number) {
    return await this.db
      .select()
      .from(adminPermissions)
      .where(eq(adminPermissions.roleId, roleId));
  }

  async setPermission(permissionData: any) {
    const existingPermission = await this.db
      .select()
      .from(adminPermissions)
      .where(
        and(
          eq(adminPermissions.roleId, permissionData.roleId),
          eq(adminPermissions.resource, permissionData.resource),
        ),
      )
      .limit(1);

    if (existingPermission.length > 0) {
      const [updated] = await this.db
        .update(adminPermissions)
        .set({
          canView: permissionData.canView,
          canCreate: permissionData.canCreate,
          canEdit: permissionData.canEdit,
          canDelete: permissionData.canDelete,
          updatedAt: new Date(),
        })
        .where(eq(adminPermissions.id, existingPermission[0].id))
        .returning();

      return updated;
    } else {
      const [created] = await this.db
        .insert(adminPermissions)
        .values({
          roleId: permissionData.roleId,
          resource: permissionData.resource,
          canView: permissionData.canView || false,
          canCreate: permissionData.canCreate || false,
          canEdit: permissionData.canEdit || false,
          canDelete: permissionData.canDelete || false,
        })
        .returning();

      return created;
    }
  }

  async getUserRoles(userId: number) {
    const result = await this.db
      .select({
        roleId: userRoles.roleId,
        roleName: adminRoles.name,
        roleDescription: adminRoles.description,
      })
      .from(userRoles)
      .innerJoin(adminRoles, eq(userRoles.roleId, adminRoles.id))
      .where(eq(userRoles.userId, userId));
    return result;
  }

  async getUserPermissions(userId: number) {
    try {
      const userRoles = await this.getUserRoles(userId);

      // If user has no roles assigned, return empty permissions array
      if (!userRoles || userRoles.length === 0) {
        console.log(
          `User ${userId} has no roles assigned, returning empty permissions`,
        );
        return [];
      }

      const roleIds = userRoles.map((ur) => ur.roleId);

      const permissions = await this.db
        .select()
        .from(adminPermissions)
        .where(inArray(adminPermissions.roleId, roleIds));

      console.log(`User ${userId} permissions:`, permissions);
      return permissions;
    } catch (error) {
      console.error(`Error fetching permissions for user ${userId}:`, error);
      return [];
    }
  }

  async assignRoleToUser(userId: number, roleId: number, assignedBy: number) {
    const result = await this.db
      .insert(userRoles)
      .values({ userId, roleId, assignedBy })
      .returning();
    return result[0];
  }

  async removeRoleFromUser(userId: number, roleId: number) {
    await this.db
      .delete(userRoles)
      .where(and(eq(userRoles.userId, userId), eq(userRoles.roleId, roleId)));
  }

  async getAllRedirects() {
    return this.db.select().from(urlRedirects).orderBy(urlRedirects.createdAt);
  }

  async getActiveRedirects() {
    return this.db.select().from(urlRedirects).where(eq(urlRedirects.isActive, true));
  }

  async createRedirect(data: { oldUrl: string; newUrl: string; redirectType: number; isActive: boolean; description?: string }) {
    const [redirect] = await this.db.insert(urlRedirects).values(data).returning();
    return redirect;
  }

  async updateRedirect(id: number, data: Partial<{ oldUrl: string; newUrl: string; redirectType: number; isActive: boolean; description: string }>) {
    const [redirect] = await this.db
      .update(urlRedirects)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(urlRedirects.id, id))
      .returning();
    return redirect;
  }

  async deleteRedirect(id: number) {
    await this.db.delete(urlRedirects).where(eq(urlRedirects.id, id));
  }

  async incrementRedirectHit(id: number) {
    await this.db
      .update(urlRedirects)
      .set({ hitCount: sql`hit_count + 1`, updatedAt: new Date() })
      .where(eq(urlRedirects.id, id));
  }
}
export const storage = new Storage();
