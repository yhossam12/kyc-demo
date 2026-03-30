import {
  pgTable,
  text,
  serial,
  integer,
  boolean,
  timestamp,
  decimal,
  numeric,
  real,
  varchar,
  date,
  json,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { relations, sql } from "drizzle-orm";

export const insertQuotationSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  currency: z.enum(["USD", "AED", "SAR"]).default("USD"),
  status: z.enum(["draft", "active", "expired", "completed"]).default("draft"),
  validUntil: z.date().optional(),
  items: z.array(
    z.object({
      productId: z.number(),
      productName: z.string(),
      variantId: z.number().optional(),
      variantName: z.string().optional(),
      quantity: z.number().min(1),
      duration: z.number().min(1),
      customPrice: z.number().min(0),
      notes: z.string().optional(),
    }),
  ),
  taxRate: z.number().min(0).max(1).default(0),
  customerEmail: z.string().email().optional(),
  customerName: z.string().optional(),
  notes: z.string().optional(),
});

// User schema
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  mobileNumber: text("mobile_number"),
  designation: text("designation"),
  isAdmin: boolean("is_admin").default(false).notNull(),
  isVerified: boolean("is_verified").default(false).notNull(), // New field for admin approval
  role: text("role").default("user").notNull(), // For multi-role admin support
  stripeCustomerId: text("stripe_customer_id"), // For Stripe integration
  walletBalance: integer("wallet_balance").default(0).notNull(), // For wallet feature (USD)
  walletBalanceAED: integer("wallet_balance_aed").default(0).notNull(), // AED wallet balance
  walletBalanceSAR: integer("wallet_balance_sar").default(0).notNull(), // SAR wallet balance
  promotionBalance: integer("promotion_balance").default(0).notNull(), // Partner promotion credits (invoice use only, USD)
  promotionBalanceAED: integer("promotion_balance_aed").default(0).notNull(), // Partner promotion credits AED
  promotionBalanceSAR: integer("promotion_balance_sar").default(0).notNull(), // Partner promotion credits SAR
  languagePreference: text("language_preference").default("en").notNull(), // For multilingual support
  savedCart: json("saved_cart").$type<any>(), // Added savedCart field
  promotionCode: text("promotion_code"), // Added promotionCode field
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
  name: true,
  email: true,
  mobileNumber: true,
  designation: true,
  isAdmin: true,
  isVerified: true,
  role: true,
  stripeCustomerId: true,
  walletBalance: true,
  languagePreference: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// Product schema
// Product variants schema
export const productVariants = pgTable("product_variants", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull(),
  storage: text("storage").notNull(),
  condition: text("condition").notNull(),
  color: text("color").notNull(),
  price3Months: integer("price_3_months").notNull(),
  price6Months: integer("price_6_months").notNull(),
  price12Months: integer("price_12_months").notNull(),
  price3MonthsSAR: integer("price_3_months_sar").default(0).notNull(),
  price6MonthsSAR: integer("price_6_months_sar").default(0).notNull(),
  price12MonthsSAR: integer("price_12_months_sar").default(0).notNull(),
  price3MonthsAED: integer("price_3_months_aed").default(0).notNull(),
  price6MonthsAED: integer("price_6_months_aed").default(0).notNull(),
  price12MonthsAED: integer("price_12_months_aed").default(0).notNull(),
  stock: integer("stock").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  imageUrl: text("image_url").notNull(),
  imagePath: text("image_path"),
  categoryId: integer("category_id").references(() => bundleCategories.id, {
    onDelete: "set null",
  }),
  // USD prices (default)
  price3Months: integer("price_3_months").notNull(),
  price6Months: integer("price_6_months").notNull(),
  price12Months: integer("price_12_months").notNull(),
  // SAR prices (Saudi Riyal)
  price3MonthsSAR: integer("price_3_months_sar").default(0).notNull(),
  price6MonthsSAR: integer("price_6_months_sar").default(0).notNull(),
  price12MonthsSAR: integer("price_12_months_sar").default(0).notNull(),
  // AED prices (UAE Dirham)
  price3MonthsAED: integer("price_3_months_aed").default(0).notNull(),
  price6MonthsAED: integer("price_6_months_aed").default(0).notNull(),
  price12MonthsAED: integer("price_12_months_aed").default(0).notNull(),
  stock: integer("stock").notNull(),
  status: text("status").default("active").notNull(),
  sku: text("sku").notNull(),
  slug: text("slug").notNull(),
  isPopular: boolean("is_popular").default(false).notNull(),
  isNew: boolean("is_new").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertProductSchema = z.object({
  name: z.string().min(1, "Product name is required"),
  description: z.string().min(1, "Description is required"),
  imageUrl: z.string(),
  sku: z.string().min(1, "SKU is required"),
  categoryId: z.number().optional().nullable(),
  status: z.enum(["active", "inactive"]).default("active"),
  isPopular: z.boolean().default(false),
  isNew: z.boolean().default(false),
  variants: z
    .array(
      z.object({
        storage: z.string().min(1, "Storage is required"),
        condition: z.enum(["new", "like-new", "good", "fair"]).default("new"),
        color: z.string().min(1, "Color is required"),
        price3Months: z.number().min(0, "Price is required"),
        price6Months: z.number().min(0, "Price is required"),
        price12Months: z.number().min(0, "Price is required"),
        price3MonthsSAR: z.number().min(0).optional(),
        price6MonthsSAR: z.number().min(0).optional(),
        price12MonthsSAR: z.number().min(0).optional(),
        price3MonthsAED: z.number().min(0).optional(),
        price6MonthsAED: z.number().min(0).optional(),
        price12MonthsAED: z.number().min(0).optional(),
        stock: z.number().min(0, "Stock must be 0 or higher"),
      }),
    )
    .min(1, "At least one variant is required"),
});

export type InsertProduct = z.infer<typeof insertProductSchema>;
export type Product = typeof products.$inferSelect;

// Blog post schema
export const blogPosts = pgTable("blog_posts", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  excerpt: text("excerpt").notNull(),
  imageUrl: text("image_url").notNull(),
  author: text("author").notNull(),
  publishedDate: timestamp("published_date"),
  status: text("status").default("draft").notNull(),
  slug: text("slug").unique(),
  postType: text("post_type").default("blog").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertBlogPostSchema = z.object({
  title: z.string().min(1, "Title is required"),
  content: z.string().min(1, "Content is required"),
  excerpt: z.string().min(1, "Excerpt is required"),
  imageUrl: z
    .string()
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  author: z.string().min(1, "Author is required"),
  status: z.enum(["published", "draft"]).default("draft"),
  slug: z.string().optional(),
  postType: z.enum(["blog", "knowledgebase"]).default("blog"),
  publishedDate: z
    .union([
      z
        .string()
        .datetime()
        .transform((str) => new Date(str)),
      z.date(),
      z.null(),
      z.undefined(),
      z.literal("").transform(() => null),
    ])
    .optional()
    .nullable(),
});

export type InsertBlogPost = z.infer<typeof insertBlogPostSchema>;
export type BlogPost = typeof blogPosts.$inferSelect;

// Document uploads schema
export const documentUploads = pgTable("document_uploads", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  documentType: text("document_type").notNull(), // Trade License, VAT Certificate, Bank Statement, ID Card
  filePath: text("file_path").notNull(),
  status: text("status").default("pending").notNull(), // pending, approved, rejected, expired
  uploadDate: timestamp("upload_date").defaultNow().notNull(),
  approvalDate: timestamp("approval_date"),
  rejectionReason: text("rejection_reason"),
  adminNotes: text("admin_notes"),
  actionBy: text("action_by"),
  expiryDate: timestamp("expiry_date"),
});

export const insertDocumentUploadSchema = createInsertSchema(
  documentUploads,
).pick({
  userId: true,
  documentType: true,
  filePath: true,
  status: true,
  expiryDate: true,
  adminNotes: true,
});

export type InsertDocumentUpload = z.infer<typeof insertDocumentUploadSchema>;
export type DocumentUpload = typeof documentUploads.$inferSelect;
// Serial Number Management - Status Constants
// Active statuses: Device is currently in use and serial cannot be reused
export const DEVICE_SERIAL_ACTIVE_STATUSES = ['with-client', 'assigned', 'pending_return'] as const;
// Inactive statuses: Device has been returned/cancelled and serial can be reused in new orders
export const DEVICE_SERIAL_INACTIVE_STATUSES = ['returned', 'cancelled', 'refunded', 'damaged'] as const;

// Serial Number Management schema
export const deviceSerialNumbers = pgTable("device_serial_numbers", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").notNull(), // Link to order instead of rental
  productId: integer("product_id").notNull(),
  userId: integer("user_id").notNull(),
  serialNumber: text("serial_number").notNull(), // Unique validation done at application level to allow reuse when order is returned/cancelled
  assignedDate: timestamp("assigned_date").defaultNow().notNull(),
  status: text("status").default("with-client").notNull(), // with-client, assigned, returned, damaged, pending_return
  notes: text("notes"),
  // Employee assignment fields
  assignedToEmployee: text("assigned_to_employee"),
  employeeEmail: text("employee_email"),
  employeeAddress: text("employee_address"),
  employeeAssignedDate: timestamp("employee_assigned_date"),
  expectedReturnDate: timestamp("expected_return_date"),
  actualReturnDate: timestamp("actual_return_date"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertDeviceSerialNumberSchema = createInsertSchema(
  deviceSerialNumbers,
).pick({
  orderId: true,
  productId: true,
  userId: true,
  serialNumber: true,
  status: true,
  notes: true,
  assignedToEmployee: true,
  employeeAssignedDate: true,
  expectedReturnDate: true,
});

export type InsertDeviceSerialNumber = z.infer<
  typeof insertDeviceSerialNumberSchema
>;
export type DeviceSerialNumber = typeof deviceSerialNumbers.$inferSelect;
// Return Requests schema
export const returnRequests = pgTable("return_requests", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  orderId: integer("order_id").notNull(),
  deviceSerialId: integer("device_serial_id").references(
    () => deviceSerialNumbers.id,
  ),
  requestType: text("request_type").notNull(),
  reason: text("reason").notNull(),
  description: text("description"),
  preferredReturnDate: timestamp("preferred_return_date"),
  status: text("status").default("pending").notNull(),
  customerImages: text("customer_images"),
  adminResponse: text("admin_response"),
  processedBy: text("processed_by"),
  processedAt: timestamp("processed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertReturnRequestSchema = createInsertSchema(
  returnRequests,
).pick({
  userId: true,
  orderId: true,
  deviceSerialId: true,
  requestType: true,
  reason: true,
  description: true,
  preferredReturnDate: true,
  customerImages: true,
});

export type InsertReturnRequest = z.infer<typeof insertReturnRequestSchema>;
export type ReturnRequest = typeof returnRequests.$inferSelect;
// Login schema
export const loginSchema = z.object({
  username: z.string().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

export type LoginCredentials = z.infer<typeof loginSchema>;

// Settings schema
export const settings = pgTable("settings", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
});

export const insertSettingSchema = createInsertSchema(settings).pick({
  key: true,
  value: true,
});

export type InsertSetting = z.infer<typeof insertSettingSchema>;
export type Setting = typeof settings.$inferSelect;

// Theme settings schema
export const themeSettings = pgTable("theme_settings", {
  id: serial("id").primaryKey(),
  mode: text("mode").notNull(), // 'light' or 'dark'
  background: text("background").notNull(),
  foreground: text("foreground").notNull(),
  card: text("card").notNull(),
  cardForeground: text("card_foreground").notNull(),
  popover: text("popover").notNull(),
  popoverForeground: text("popover_foreground").notNull(),
  primary: text("primary").notNull(),
  primaryForeground: text("primary_foreground").notNull(),
  secondary: text("secondary").notNull(),
  secondaryForeground: text("secondary_foreground").notNull(),
  muted: text("muted").notNull(),
  mutedForeground: text("muted_foreground").notNull(),
  accent: text("accent").notNull(),
  accentForeground: text("accent_foreground").notNull(),
  destructive: text("destructive").notNull(),
  destructiveForeground: text("destructive_foreground").notNull(),
  border: text("border").notNull(),
  input: text("input").notNull(),
  ring: text("ring").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertThemeSettingsSchema = createInsertSchema(themeSettings);

export type InsertThemeSettings = z.infer<typeof insertThemeSettingsSchema>;
export type ThemeSettings = typeof themeSettings.$inferSelect;

// Orders schema
export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  items: text("items", { mode: "json" }).notNull(),
  billingDetails: text("billing_details", { mode: "json" }).notNull(),
  status: text("status").default("pending").notNull(),
  paymentMethod: text("payment_method").notNull(),
  paymentStatus: text("payment_status").default("pending").notNull(),
  currency: text("currency").default("USD").notNull(),
  totalAmount: numeric("total_amount", { precision: 10, scale: 2 }).notNull(),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  stripePaymentIntentId: text("stripe_payment_intent_id"),
  stripePriceId: text("stripe_price_id"),
  stripeSubscriptionItemId: text("stripe_subscription_item_id"),
  nextBillingDate: timestamp("next_billing_date"),
  remainingPayments: integer("remaining_payments").default(0),
  monthlyAmount: integer("monthly_amount"),
  rentalDuration: integer("rental_duration"),
  billingDay: integer("billing_day").default(1).notNull(), // Custom billing day (1-28)
  taxRate: decimal("tax_rate"), // Add tax_rate field
  taxAmount: decimal("tax_amount"), // Add tax_amount field
  totalWithTax: decimal("total_with_tax"), // Add total_with_tax field
  deliveryProofUrl: text("delivery_proof_url"), // Add delivery proof field
  securityDepositRequired: boolean("security_deposit_required")
    .default(false)
    .notNull(),
  securityDepositAmount: integer("security_deposit_amount")
    .default(0)
    .notNull(),
  securityDepositPaid: boolean("security_deposit_paid")
    .default(false)
    .notNull(),
  securityDepositRefunded: boolean("security_deposit_refunded")
    .default(false)
    .notNull(),
  cancelledAt: timestamp("cancelled_at"),
  cancelledBy: integer("cancelled_by").references(() => users.id),
  promotionSlug: text("promotion_slug"),
  promotionFreeMonths: integer("promotion_free_months"),
  promotionMonthsUsed: integer("promotion_months_used").default(0),
  directDebitStatus: text("direct_debit_status"), // null for non-DD orders; dd_captured | dd_sms_sent | dd_active
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const paymentMethods = pgTable("payment_methods", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  stripePaymentMethodId: text("stripe_payment_method_id").notNull(),
  last4: text("last4").notNull(),
  brand: text("brand").notNull(),
  expMonth: integer("exp_month").notNull(),
  expYear: integer("exp_year").notNull(),
  isDefault: boolean("is_default").default(false),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`),
});

export type Order = typeof orders.$inferSelect;

// Bundle categories schema
export const bundleCategories = pgTable("bundle_categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  description: text("description"),
  status: text("status", { enum: ["active", "inactive"] }).default("active"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertBundleCategorySchema = createInsertSchema(
  bundleCategories,
).pick({
  name: true,
  description: true,
  status: true,
});

export type BundleCategory = typeof bundleCategories.$inferSelect;
export type InsertBundleCategory = z.infer<typeof insertBundleCategorySchema>;

// Product bundles schema
export const productBundles = pgTable("product_bundles", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  imageUrl: text("image_url"),
  categoryId: integer("category_id").references(() => bundleCategories.id, {
    onDelete: "set null",
  }),
  status: text("status", { enum: ["active", "inactive"] }).default("active"),
  discountType: text("discount_type", {
    enum: ["percentage", "fixed"],
  }).default("percentage"),
  discountValue: real("discount_value").notNull().default(0),
  price3Months: integer("price_3_months"),
  price6Months: integer("price_6_months"),
  price12Months: integer("price_12_months"),
  price3MonthsAED: integer("price_3_months_aed"),
  price6MonthsAED: integer("price_6_months_aed"),
  price12MonthsAED: integer("price_12_months_aed"),
  price3MonthsSAR: integer("price_3_months_sar"),
  price6MonthsSAR: integer("price_6_months_sar"),
  price12MonthsSAR: integer("price_12_months_sar"),
  isFeatured: integer("is_featured", { mode: "boolean" }).default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const bundleItems = pgTable("bundle_items", {
  id: serial("id").primaryKey(),
  bundleId: integer("bundle_id")
    .notNull()
    .references(() => productBundles.id, { onDelete: "cascade" }),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  variantId: integer("variant_id").references(() => productVariants.id, {
    onDelete: "set null",
  }),
  quantity: integer("quantity").default(1),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertBundleSchema = createInsertSchema(productBundles)
  .pick({
    name: true,
    description: true,
    imageUrl: true,
    categoryId: true,
    status: true,
    discountType: true,
    discountValue: true,
    price3Months: true,
    price6Months: true,
    price12Months: true,
    price3MonthsAED: true,
    price6MonthsAED: true,
    price12MonthsAED: true,
    price3MonthsSAR: true,
    price6MonthsSAR: true,
    price12MonthsSAR: true,
    isFeatured: true,
  })
  .extend({
    isFeatured: z.boolean().optional(),
  });

export const insertBundleItemSchema = createInsertSchema(bundleItems).pick({
  bundleId: true,
  productId: true,
  variantId: true,
  quantity: true,
});

export type ProductBundle = typeof productBundles.$inferSelect;
export type InsertProductBundle = z.infer<typeof insertBundleSchema>;
export type BundleItem = typeof bundleItems.$inferSelect;
export type InsertBundleItem = z.infer<typeof insertBundleItemSchema>;

// Billing Addresses schema
export const billingAddresses = pgTable("billing_addresses", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id),
  fullName: text("full_name").notNull(),
  mobileNumber: text("mobile_number").notNull(),
  address: text("address").notNull(),
  city: text("city").notNull(),
  country: text("country").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertBillingAddressSchema = createInsertSchema(
  billingAddresses,
).pick({
  userId: true,
  fullName: true,
  mobileNumber: true,
  address: true,
  city: true,
  country: true,
});

export type InsertBillingAddress = z.infer<typeof insertBillingAddressSchema>;
export type BillingAddress = typeof billingAddresses.$inferSelect;

// Company Information schema
export const companyInformation = pgTable("company_information", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id),
  businessName: text("business_name").notNull(),
  vatNumber: text("vat_number"),
  authorisedSignatoryName: text("authorised_signatory_name"),
  authorisedSignatoryEmail: text("authorised_signatory_email"),
  authorisedSignatoryDesignation: text("authorised_signatory_designation"),
  ccEmail: text("cc_email"),
  businessSize: text("business_size"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertCompanyInformationSchema = createInsertSchema(
  companyInformation,
).pick({
  userId: true,
  businessName: true,
  vatNumber: true,
  authorisedSignatoryName: true,
  authorisedSignatoryEmail: true,
  authorisedSignatoryDesignation: true,
  ccEmail: true,
  businessSize: true,
});

export type InsertCompanyInformation = z.infer<
  typeof insertCompanyInformationSchema
>;
export type CompanyInformation = typeof companyInformation.$inferSelect;

// Rental Agreements schema
export const rentalAgreements = pgTable("rental_agreements", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  orderId: integer("order_id").notNull(),
  agreementVersion: text("agreement_version").notNull().default("1.0"),
  signedAt: timestamp("signed_at").notNull(),
  ipAddress: text("ip_address").notNull(),
  userAgent: text("user_agent").notNull(),
  agreementText: text("agreement_text").notNull(),
  digitalSignature: text("digital_signature").notNull(),
  drawnSignature: text("drawn_signature"),
  signatureMethod: text("signature_method", { enum: ["type", "draw"] })
    .notNull()
    .default("type"),
  witnessEmail: text("witness_email"),
  status: text("status").notNull().default("active"),
  terminationDate: timestamp("termination_date"),
  terminationReason: text("termination_reason"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
export const userAgreementAcceptance = pgTable("user_agreement_acceptance", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  agreementVersion: text("agreement_version").notNull().default("1.0"),
  acceptedAt: timestamp("accepted_at").defaultNow().notNull(),
  ipAddress: text("ip_address").notNull(),
  deviceName: text("device_name"),
  browserName: text("browser_name"),
  userAgent: text("user_agent"),
  platform: text("platform"),
  screenResolution: text("screen_resolution"),
  timezone: text("timezone"),
  agreementText: text("agreement_text").notNull(),
  activePlans: text("active_plans"),
  monthlyInvoices: text("monthly_invoices"),
});
export const insertAgreementAcceptanceSchema = createInsertSchema(
  userAgreementAcceptance,
);
export type UserAgreementAcceptance =
  typeof userAgreementAcceptance.$inferSelect;
export type insertAgreementAcceptanceSchema =
  typeof userAgreementAcceptance.$inferInsert;

export const agreementTerms = pgTable("agreement_terms", {
  id: serial("id").primaryKey(),
  version: text("version").notNull().default("1.0"),
  termType: text("term_type").notNull(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  orderIndex: integer("order_index").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertRentalAgreementSchema = createInsertSchema(rentalAgreements);
export const insertAgreementTermsSchema = createInsertSchema(agreementTerms);

export type RentalAgreement = typeof rentalAgreements.$inferSelect;
export type InsertRentalAgreement = typeof rentalAgreements.$inferInsert;
export type AgreementTerms = typeof agreementTerms.$inferSelect;
export type InsertAgreementTerms = z.infer<typeof insertAgreementTermsSchema>;

// Invoices schema
export const invoices = pgTable("invoices", {
  id: text("id").primaryKey(),
  userId: integer("user_id").references(() => users.id),
  month: text("month").notNull(),
  year: integer("year").notNull(),
  items: text("items").notNull(), // JSON string
  totalAmount: decimal("total_amount", { precision: 10, scale: 2 }).notNull(),
  currency: text("currency").notNull().default("USD"),
  status: text("status").notNull().default("generated"), // generated, paid, failed
  paymentMethod: text("payment_method").notNull(),
  generatedAt: timestamp("generated_at").notNull().defaultNow(),
  paidAt: timestamp("paid_at"),
  chargeDate: timestamp("actual_billing_date"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  invoiceType: text("invoice_type").default("subscription"), // subscription, manual, prorated, penalty, refund
  description: text("description"),
  lineItems: text("line_items"), // JSON array for manual invoices
  createdBy: integer("created_by").references(() => users.id),
  stripePaymentIntentId: text("stripe_payment_intent_id"),
  shareToken: text("share_token"),
  shareTokenCreatedAt: timestamp("share_token_created_at"),
});

export const billing_history = pgTable("billing_history", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id")
    .notNull()
    .references(() => orders.id),
  amount: integer("amount").notNull(),
  currency: text("currency").notNull(),
  status: text("status").notNull(),
  paymentMethod: text("payment_method").notNull(),
  stripePaymentIntentId: text("stripe_payment_intent_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  adminNotes: text("admin_notes"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  paidAt: timestamp("paid_at"),
});
export type Invoice = typeof invoices.$inferSelect;
//wallet transactions schema
export const wallet_transactions = pgTable("wallet_transactions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
  type: varchar("type", { length: 10 }).notNull(), // 'credit' or 'debit'
  description: text("description"),
  currency: varchar("currency", { length: 3 }).default("USD"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertWalletTransactionSchema = createInsertSchema(
  wallet_transactions,
).pick({
  userId: true,
  amount: true,
  type: true,
  description: true,
  currency: true,
});

export type InsertWalletTransaction = z.infer<
  typeof insertWalletTransactionSchema
>;
export type WalletTransaction = typeof wallet_transactions.$inferSelect;

// Quotations schema
export const quotations = pgTable("quotations", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  currency: text("currency").notNull().default("USD"),
  status: text("status").notNull().default("draft"),
  validUntil: timestamp("valid_until"),
  items: text("items").notNull(), // JSON string of quotation items
  taxRate: decimal("tax_rate").notNull().default("0"),
  taxAmount: decimal("tax_amount").notNull().default("0"),
  totalAmount: decimal("total_amount").notNull().default("0"),
  totalWithTax: decimal("total_with_tax").notNull().default("0"),
  createdBy: integer("created_by").notNull(),
  customerEmail: text("customer_email"),
  customerName: text("customer_name"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type Quotation = typeof quotations.$inferSelect;
export type InsertQuotation = z.infer<typeof insertQuotationSchema>;

// Language settings schema
export const languageStrings = pgTable("language_strings", {
  id: serial("id").primaryKey(),
  languageCode: text("language_code").notNull(), // en, ar, fr, etc.
  stringKey: text("string_key").notNull(),
  stringValue: text("string_value").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertLanguageStringSchema = createInsertSchema(
  languageStrings,
).pick({
  languageCode: true,
  stringKey: true,
  stringValue: true,
});

export type InsertLanguageString = z.infer<typeof insertLanguageStringSchema>;
export type LanguageString = typeof languageStrings.$inferSelect;

// Employees schema
export const employees = pgTable("employees", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).unique().notNull(),
  password: varchar("password", { length: 500 }).notNull(),
  role: varchar("role", { length: 50 }).default("employee").notNull(),
  companyId: integer("company_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertEmployeeSchema = createInsertSchema(employees).pick({
  name: true,
  email: true,
  password: true,
  role: true,
  companyId: true,
});

export type Employee = typeof employees.$inferSelect;
export type InsertEmployee = z.infer<typeof insertEmployeeSchema>;
// Admin Permissions schema
export const adminRoles = pgTable("admin_roles", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull().unique(),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const adminPermissions = pgTable("admin_permissions", {
  id: serial("id").primaryKey(),
  roleId: integer("role_id")
    .notNull()
    .references(() => adminRoles.id, { onDelete: "cascade" }),
  resource: varchar("resource", { length: 100 }).notNull(),
  canView: boolean("can_view").default(false).notNull(),
  canCreate: boolean("can_create").default(false).notNull(),
  canEdit: boolean("can_edit").default(false).notNull(),
  canDelete: boolean("can_delete").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const userRoles = pgTable("user_roles", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  roleId: integer("role_id")
    .notNull()
    .references(() => adminRoles.id, { onDelete: "cascade" }),
  assignedBy: integer("assigned_by").references(() => users.id),
  assignedAt: timestamp("assigned_at").defaultNow().notNull(),
});

export const insertAdminRoleSchema = createInsertSchema(adminRoles).pick({
  name: true,
  description: true,
});

export const insertAdminPermissionSchema = createInsertSchema(
  adminPermissions,
).pick({
  roleId: true,
  resource: true,
  canView: true,
  canCreate: true,
  canEdit: true,
  canDelete: true,
});

export const insertUserRoleSchema = createInsertSchema(userRoles).pick({
  userId: true,
  roleId: true,
  assignedBy: true,
});

export type AdminRole = typeof adminRoles.$inferSelect;
export type AdminPermission = typeof adminPermissions.$inferSelect;
export type UserRole = typeof userRoles.$inferSelect;
// Ticketing system schema
export const tickets = pgTable("tickets", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  status: text("status", {
    enum: ["open", "in_progress", "resolved", "closed"],
  })
    .notNull()
    .default("open"),
  priority: text("priority", {
    enum: ["low", "medium", "high", "urgent"],
  })
    .notNull()
    .default("medium"),
  category: text("category", {
    enum: [
      "technical",
      "billing",
      "account",
      "general",
      "bug_report",
      "feature_request",
      "hardware",
      "software",
      "network",
      "other",
    ],
  })
    .notNull()
    .default("general"),
  userId: integer("user_id").references(() => users.id),
  assignedTo: integer("assigned_to").references(() => users.id),
  createdByName: text("created_by_name").notNull(),
  createdByEmail: text("created_by_email").notNull(),
  isEmployeeTicket: boolean("is_employee_ticket").default(false).notNull(),
  employeeId: integer("employee_id").references(() => employees.id, {
    onDelete: "cascade",
  }),
  deviceSerialNumber: text("device_serial_number"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  resolvedAt: timestamp("resolved_at"),
  closedAt: timestamp("closed_at"),
});

export const ticketReplies = pgTable("ticket_replies", {
  id: serial("id").primaryKey(),
  ticketId: integer("ticket_id")
    .notNull()
    .references(() => tickets.id, { onDelete: "cascade" }),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id),
  replyText: text("reply_text").notNull(),
  isAdminReply: boolean("is_admin_reply").notNull().default(false),
  attachments: text("attachments", { mode: "json" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const ticketAttachments = pgTable("ticket_attachments", {
  id: serial("id").primaryKey(),
  ticketId: integer("ticket_id")
    .notNull()
    .references(() => tickets.id, { onDelete: "cascade" }),
  replyId: integer("reply_id").references(() => ticketReplies.id, {
    onDelete: "cascade",
  }),
  fileName: text("file_name").notNull(),
  filePath: text("file_path").notNull(),
  fileSize: integer("file_size").notNull(),
  mimeType: text("mime_type").notNull(),
  uploadedBy: integer("uploaded_by")
    .notNull()
    .references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertTicketSchema = createInsertSchema(tickets).pick({
  title: true,
  description: true,
  status: true,
  priority: true,
  category: true,
  userId: true,
  assignedTo: true,
  createdByName: true,
  createdByEmail: true,
  isEmployeeTicket: true,
  employeeId: true,
  deviceSerialNumber: true,
});

export const insertTicketReplySchema = createInsertSchema(ticketReplies).pick({
  ticketId: true,
  userId: true,
  replyText: true,
  isAdminReply: true,
  attachments: true,
});

export type Ticket = typeof tickets.$inferSelect;
export type InsertTicket = z.infer<typeof insertTicketSchema>;
export type TicketReply = typeof ticketReplies.$inferSelect;
export type InsertTicketReply = z.infer<typeof insertTicketReplySchema>;
export type TicketAttachment = typeof ticketAttachments.$inferSelect;

export const promotions = pgTable("promotions", {
  id: serial("id").primaryKey(),
  partnerName: varchar("partner_name", { length: 255 }).notNull(),
  partnerSlug: varchar("partner_slug", { length: 255 }).notNull().unique(),
  partnerLogoUrl: text("partner_logo_url"),
  partnerDescription: text("partner_description"),
  partnerWebsite: varchar("partner_website", { length: 255 }),
  freeMonths: integer("free_months").notNull(),
  expiryDate: timestamp("expiry_date").notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  totalUses: integer("total_uses").default(0).notNull(),
});

export const promotionUses = pgTable("promotion_uses", {
  id: serial("id").primaryKey(),
  promotionId: integer("promotion_id").references(() => promotions.id, {
    onDelete: "cascade",
  }),
  userId: integer("user_id").references(() => users.id),
  orderId: integer("order_id").references(() => orders.id),
  discountMonth: integer("discount_month").notNull().default(0),
  usedAt: timestamp("used_at").defaultNow(),
});
export const insertPromotionSchema = createInsertSchema(promotions).pick({
  partnerName: true,
  partnerSlug: true,
  partnerLogoUrl: true,
  partnerDescription: true,
  partnerWebsite: true,
  freeMonths: true,
  expiryDate: true,
  isActive: true,
});

export const insertPromotionUseSchema = createInsertSchema(promotionUses).pick({
  promotionId: true,
  userId: true,
  orderId: true,
  discountAmount: true,
});

export type Promotion = typeof promotions.$inferSelect;
export type InsertPromotion = z.infer<typeof insertPromotionSchema>;
export type PromotionUse = typeof promotionUses.$inferSelect;
export type InsertPromotionUse = z.infer<typeof insertPromotionUseSchema>;

export const meetings = pgTable("meetings", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, {
    onDelete: "cascade",
  }),
  meetingDate: date("meeting_date").notNull(),
  meetingTime: varchar("meeting_time", { length: 10 }).notNull(),
  purpose: text("purpose").notNull(),
  notes: text("notes"),
  meetingLink: text("meeting_link"),
  googleEventId: text("googleeventid"),
  status: varchar("status", { length: 20 }).default("confirmed"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});
export const insertMeetingSchema = createInsertSchema(meetings).pick({
  userId: true,
  meetingDate: true,
  meetingTime: true,
  purpose: true,
  notes: true,
  meetingLink: true,
  status: true,
});
export type Meeting = typeof meetings.$inferSelect;
export type InsertMeeting = z.infer<typeof insertMeetingSchema>;
export const productRequests = pgTable("product_requests", {
  id: serial("id").primaryKey(),
  requestNumber: varchar("request_number", { length: 50 }).notNull().unique(),
  customerName: varchar("customer_name", { length: 255 }).notNull(),
  customerEmail: varchar("customer_email", { length: 255 }).notNull(),
  customerMobile: varchar("customer_mobile", { length: 50 }).notNull(),
  businessName: varchar("business_name", { length: 255 }),
  deviceType: varchar("device_type", { length: 50 }).notNull(),
  purpose: varchar("purpose", { length: 100 }).notNull(),
  status: varchar("status", { length: 50 }).notNull().default("submitted"),
  totalPrice: decimal("total_price"),
  currency: varchar("currency", { length: 10 }).default("USD"),
  customerNotes: text("customer_notes"),
  adminNotes: text("admin_notes"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const productRequestItems = pgTable("product_request_items", {
  id: serial("id").primaryKey(),
  requestId: integer("request_id").references(() => productRequests.id, { onDelete: "cascade" }),
  productId: integer("product_id").references(() => products.id),
  customProductName: varchar("custom_product_name", { length: 255 }),
  quantity: integer("quantity").notNull().default(1),
  unitPrice: decimal("unit_price"),
  totalPrice: decimal("total_price"),
  duration: integer("duration").default(3),
  storage: varchar("storage", { length: 100 }),
  color: varchar("color", { length: 100 }),
  condition: varchar("condition", { length: 100 }),
  adminNotes: text("admin_notes"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const productRequestStatusHistory = pgTable("product_request_status_history", {
  id: serial("id").primaryKey(),
  requestId: integer("request_id").references(() => productRequests.id, { onDelete: "cascade" }),
  status: varchar("status", { length: 50 }).notNull(),
  notes: text("notes"),
  changedBy: integer("changed_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
});

export const productRequestNegotiations = pgTable("product_request_negotiations", {
  id: serial("id").primaryKey(),
  requestId: integer("request_id").references(() => productRequests.id, { onDelete: "cascade" }),
  message: text("message").notNull(),
  proposedPrice: decimal("proposed_price"),
  isFromCustomer: boolean("is_from_customer").default(true),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertProductRequestSchema = createInsertSchema(productRequests);
export const insertProductRequestItemSchema = createInsertSchema(productRequestItems);
export const insertProductRequestStatusHistorySchema = createInsertSchema(productRequestStatusHistory);
export const insertProductRequestNegotiationSchema = createInsertSchema(productRequestNegotiations);

export type ProductRequest = typeof productRequests.$inferSelect;
export type InsertProductRequest = z.infer<typeof insertProductRequestSchema>;
export type ProductRequestItem = typeof productRequestItems.$inferSelect;
export type InsertProductRequestItem = z.infer<typeof insertProductRequestItemSchema>;
export type ProductRequestStatusHistory = typeof productRequestStatusHistory.$inferSelect;
export type InsertProductRequestStatusHistory = z.infer<typeof insertProductRequestStatusHistorySchema>;
export type ProductRequestNegotiation = typeof productRequestNegotiations.$inferSelect;
export type InsertProductRequestNegotiation = z.infer<typeof insertProductRequestNegotiationSchema>;

export const urlRedirects = pgTable("url_redirects", {
  id: serial("id").primaryKey(),
  oldUrl: varchar("old_url", { length: 2048 }).notNull().unique(),
  newUrl: varchar("new_url", { length: 2048 }).notNull(),
  redirectType: integer("redirect_type").default(301).notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  description: text("description"),
  hitCount: integer("hit_count").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertUrlRedirectSchema = createInsertSchema(urlRedirects).pick({
  oldUrl: true,
  newUrl: true,
  redirectType: true,
  isActive: true,
  description: true,
});

export type UrlRedirect = typeof urlRedirects.$inferSelect;
export type InsertUrlRedirect = z.infer<typeof insertUrlRedirectSchema>;
// KYC Assessments table — KYC module's own storage
export const kycAssessments = pgTable("kyc_assessments", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  overallScore: integer("overall_score"),
  recommendation: text("recommendation"),
  status: text("status").default("processing").notNull(),
  documentValidityScore: integer("document_validity_score"),
  businessHealthScore: integer("business_health_score"),
  socialPresenceScore: integer("social_presence_score"),
  documentExpiryResults: json("document_expiry_results"),
  bankStatementAnalysis: json("bank_statement_analysis"),
  socialMediaFindings: json("social_media_findings"),
  businessName: text("business_name"),
  ownerName: text("owner_name"),
  riskFlags: json("risk_flags"),
  adminOverride: boolean("admin_override").default(false),
  adminOverrideBy: integer("admin_override_by"),
  adminOverrideReason: text("admin_override_reason"),
  adminOverrideAt: timestamp("admin_override_at"),
  assessmentStartedAt: timestamp("assessment_started_at"),
  assessmentCompletedAt: timestamp("assessment_completed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertKycAssessmentSchema = createInsertSchema(kycAssessments);
export type KycAssessment = typeof kycAssessments.$inferSelect;
export type InsertKycAssessment = typeof kycAssessments.$inferInsert;
