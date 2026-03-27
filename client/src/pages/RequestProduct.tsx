import { useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import MainLayout from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { Search, Check, Laptop, Smartphone, Briefcase, User, Palette, Loader2, Upload, Clock, DollarSign, ShoppingCart, FileText, CheckCircle2, Calendar as CalendarIcon, MessageSquare, Send, } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useCart } from '@/context/CartContext';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const RequestProduct = () => {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { user, isAuthenticated } = useAuth();
  const { dispatch: cartDispatch } = useCart();
  const queryClient = useQueryClient();
  const [currentStep, setCurrentStep] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProducts, setSelectedProducts] = useState<any[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [requestId, setRequestId] = useState<string | null>(null);

  // Get request number from URL if exists
  const urlParams = new URLSearchParams(window.location.search);
  const requestNumberFromUrl = urlParams.get('requestNumber');
  const [uploadedDocs, setUploadedDocs] = useState<{
    idCardFront: File | null;
    idCardBack: File | null;
    bankStatement: File | null;
    tradeLicense: File | null;
    vatId: File | null;
  }>({
    idCardFront: null,
    idCardBack: null,
    bankStatement: null,
    tradeLicense: null,
    vatId: null,
  });
  const [showDocUpload, setShowDocUpload] = useState(false);
  const [createdUserId, setCreatedUserId] = useState<number | null>(null);
  const [negotiationMessage, setNegotiationMessage] = useState("");
  const [proposedPrice, setProposedPrice] = useState("");

  const [formData, setFormData] = useState({
    deviceType: '',
    deviceTypeSelection: '',
    purpose: '',
    customerName: '',
    customerEmail: '',
    customerMobile: '',
    businessName: '',
    customerNotes: '',
    currency: 'USD',
  });

  // Track which sections are visible - must be declared before any conditional returns
  const [visibleSections, setVisibleSections] = useState({
    personalInfo: true,
    deviceSelection: false,
    productSelection: false,
  });

  // Auto-detect currency based on user location
  useEffect(() => {
    const detectCurrency = async () => {
      try {
        const { detectUserCurrency } = await import('@/lib/geolocation');
        const detectedCurrency = await detectUserCurrency();
        setFormData(prev => ({ ...prev, currency: detectedCurrency }));
      } catch (error) {
        console.error('Failed to detect currency:', error);
        // Keep default USD if detection fails
      }
    };

    detectCurrency();
  }, []);

  // Fetch user profile data if logged in
  const { data: userProfile } = useQuery({
    queryKey: ['/api/user/profile'],
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      if (!token) return null;

      const response = await fetch('/api/user/profile', {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });

      if (!response.ok) throw new Error('Failed to fetch user profile');
      return response.json();
    },
    enabled: isAuthenticated,
  });

  // Fetch company information if logged in
  const { data: companyInfo } = useQuery({
    queryKey: ['/api/user/company-information'],
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      if (!token) return null;

      const response = await fetch('/api/user/company-information', {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });

      if (!response.ok) return null;
      return response.json();
    },
    enabled: isAuthenticated,
  });

  // Fetch bundle categories
  const { data: allBundleCategories } = useQuery({
    queryKey: ['/api/bundle-categories'],
    queryFn: async () => {
      const response = await fetch('/api/bundle-categories');
      if (!response.ok) throw new Error('Failed to fetch bundle categories');
      return response.json();
    },
  });

  // Filter out excluded categories - add category names or IDs you want to exclude here
  const EXCLUDED_CATEGORIES = ['Mixed']; // Replace with actual category names to exclude
  // OR use IDs: const EXCLUDED_CATEGORY_IDS = [1, 2, 3]; // Replace with actual category IDs to exclude

  const bundleCategories = allBundleCategories?.filter((category: any) =>
    !EXCLUDED_CATEGORIES.includes(category.name)
    // OR filter by ID: !EXCLUDED_CATEGORY_IDS.includes(category.id)
  );

  // Pre-fill form when user data is loaded
  useEffect(() => {
    if (userProfile) {
      setFormData(prev => ({
        ...prev,
        customerName: userProfile.name || '',
        customerEmail: userProfile.email || '',
        customerMobile: userProfile.mobileNumber || '',
        businessName: companyInfo?.businessName || '',
      }));
    }
  }, [userProfile, companyInfo]);

  // Fetch products for search - filtered by device type and category
  const { data: products } = useQuery({
    queryKey: ['/api/products', searchQuery, formData.deviceTypeSelection, formData.deviceType],
    queryFn: async () => {
      const response = await fetch(`/api/products?search=${searchQuery}`);
      const allProducts = await response.json();

      if (!allProducts) return [];

      console.log('All products:', allProducts);
      console.log('Selected category:', formData.deviceTypeSelection);

      // Filter by device type/category if selected
      let filteredProducts = allProducts;

      if (formData.deviceTypeSelection) {
        // Find the selected category ID from the category name
        const selectedCategory = bundleCategories?.find(
          (cat: any) => cat.name === formData.deviceTypeSelection
        );

        console.log('Selected category object:', selectedCategory);

        filteredProducts = allProducts.filter((product: any) => {
        // Only match by category ID - strict filtering
          if (product.categoryId && selectedCategory) {
            const matches = product.categoryId === selectedCategory.id;
            if (matches) {
              console.log('Product matched by category:', product.name, 'Category ID:', product.categoryId);
            }
            return matches;
          }

          // If product has no categoryId, don't show it
          return false;
        });

        console.log(`Filtered ${filteredProducts.length} products for category ${selectedCategory?.name}`);
      }

      console.log('Filtered products:', filteredProducts);

      // Further filter by search query if provided
      if (searchQuery.length > 0) {
        const query = searchQuery.toLowerCase();
        filteredProducts = filteredProducts.filter((product: any) =>
          product.name.toLowerCase().includes(query) ||
          product.sku?.toLowerCase().includes(query)
        );
      }

      return filteredProducts;
    },
    enabled: !!formData.deviceTypeSelection, // Only need category selected, not search query
  });

  // Load existing request if requestNumber is in URL
      const { data: existingRequest, isLoading: loadingExistingRequest } = useQuery({
        queryKey: [`/api/product-requests/${requestNumberFromUrl || 'none'}`],
        queryFn: async () => {
          if (!requestNumberFromUrl) return null;
      const response = await fetch(`/api/product-requests/${requestNumberFromUrl}`);
      if (!response.ok) throw new Error('Request not found');
      return response.json();
    },
    enabled: !!requestNumberFromUrl,
  });

  // Poll for request status after submission
      const requestIdOrNumber = requestId || requestNumberFromUrl;
      const { data: requestStatus } = useQuery({
        queryKey: [`/api/product-requests/${requestIdOrNumber || 'none'}`],
        queryFn: async () => {
          if (!requestIdOrNumber) return null;
          const response = await fetch(`/api/product-requests/${requestIdOrNumber}`);
      if (!response.ok) throw new Error('Request not found');
      return response.json();
    },
        enabled: !!requestIdOrNumber && currentStep === 2,
          refetchInterval: 5000,
  });

  // Auto-populate form and navigate to appropriate step when loading existing request
  useEffect(() => {
    if (existingRequest?.request) {
      const req = existingRequest.request;

      // Set form data from existing request
      setFormData({
        deviceType: req.deviceType,
        deviceTypeSelection: req.deviceType,
        purpose: req.purpose,
        customerName: req.customerName,
        customerEmail: req.customerEmail,
        customerMobile: req.customerMobile,
        businessName: req.businessName || '',
        customerNotes: req.customerNotes || '',
        currency: req.currency || 'USD',
      });

      // Set request number for tracking
      setRequestId(req.requestNumber);

      // Determine which step to show based on status
      if (req.status === 'approved') {
        setCurrentStep(3); // Review & Checkout
      } else if (req.status === 'price_sent' || req.status === 'negotiation') {
        setCurrentStep(2); // Pricing & Documents
      } else {
        setCurrentStep(2); // Default to step 2 for submitted requests
      }

      toast({
        title: 'Request Loaded',
        description: `Viewing request ${req.requestNumber}`,
      });
    }
  }, [existingRequest]);

  const handleAddProduct = (product: any, isCustom = false) => {
    const newProduct = {
      productId: isCustom ? null : product.id,
      productName: isCustom ? product : product.name,
      customProductName: isCustom ? product : null,
      quantity: 1,
      duration: 3, // Default to 3 months
    };
    setSelectedProducts([...selectedProducts, newProduct]);
    setSearchQuery('');
  };

  const handleUpdateQuantity = (index: number, quantity: number) => {
    const updated = [...selectedProducts];
    updated[index].quantity = quantity;
    setSelectedProducts(updated);
  };

  const handleUpdateDuration = (index: number, duration: number) => {
    const updated = [...selectedProducts];
    updated[index].duration = duration;
    setSelectedProducts(updated);
  };

  const handleRemoveProduct = (index: number) => {
    setSelectedProducts(selectedProducts.filter((_, i) => i !== index));
  };

  // Create or get user when personal info is complete
  const handleCreateOrGetUser = async () => {
    if (!formData.customerName || !formData.customerEmail || !formData.customerMobile) {
      return null;
    }

    try {
      // Try to create user - backend will handle if user already exists
      const response = await fetch('/api/auth/register-step1', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: formData.customerName,
          businessName: formData.businessName,
          email: formData.customerEmail,
          phoneNumber: formData.customerMobile,
          password: Math.random().toString(36).slice(-8), // Generate random password
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Failed to save information');
      }

      setCreatedUserId(result.userId);

      if (result.existingUser) {
        toast({
          title: 'Existing Account Found',
          description: 'We found your account. You can now upload documents.',
        });
      }
      return result.userId;
    } catch (error) {
      console.error('Error creating/getting user:', error);
      toast({
        title: 'Error',
        description: 'An error occurred while processing your information.',
        variant: 'destructive',
      });
      return null;
    }
  };

  const handleFileChange = async (field: keyof typeof uploadedDocs, file: File | null) => {
    setUploadedDocs(prev => ({ ...prev, [field]: file }));

    if (file && createdUserId) {
      // Upload immediately when file is selected
      await uploadDocument(file, field);
    }
  };

  const uploadDocument = async (file: File, documentType: string) => {
    if (!createdUserId) {
      toast({
        title: 'Error',
        description: 'Please complete personal information first.',
        variant: 'destructive',
      });
      return;
    }

    const formDataToSend = new FormData();
    formDataToSend.append('file', file);
    formDataToSend.append('userId', createdUserId.toString());

    // Map document types
    const documentTypeMap: Record<string, string> = {
      idCardFront: 'id_card_front',
      idCardBack: 'id_card_back',
      bankStatement: 'bank_statement',
      tradeLicense: 'trade_license',
      vatId: 'vat_certificate',
    };

    formDataToSend.append('documentType', documentTypeMap[documentType] || documentType);

    try {
      const endpoint = documentType === 'idCardFront' || documentType === 'idCardBack'
        ? '/api/auth/register-step2'
        : '/api/auth/register-step3';

      const response = await fetch(endpoint, {
        method: 'POST',
        body: formDataToSend,
      });

      if (response.ok) {
        toast({
          title: 'Document Uploaded',
          description: `${documentType.replace(/([A-Z])/g, ' $1').trim()} uploaded successfully.`,
        });
      } else {
        throw new Error('Failed to upload document');
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to upload document. Please try again.',
        variant: 'destructive',
      });
    }
  };

  const handleDocumentUpload = async () => {
    // This function is no longer needed as documents upload immediately
    toast({
      title: 'Documents Uploaded',
      description: 'Your documents have been uploaded successfully.',
    });
    setShowDocUpload(false);
  };

  const handleSubmitRequest = async () => {
    setIsSubmitting(true);
    try {
      const response = await fetch('/api/product-requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          customerName: formData.customerName,
          customerEmail: formData.customerEmail,
          customerMobile: formData.customerMobile,
          businessName: formData.businessName,
          deviceType: formData.deviceType,
          purpose: formData.purpose,
          items: selectedProducts,
          customerNotes: formData.customerNotes,
          currency: formData.currency,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setRequestId(data.requestNumber);
        setCurrentStep(2);
        toast({
          title: 'Request Submitted!',
          description: 'Your request has been submitted. Waiting for pricing...',
        });
      } else {
        throw new Error(data.message);
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to submit request. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Negotiation mutation
  const negotiateMutation = useMutation({
    mutationFn: async (data: { message: string; proposedPrice?: number }) => {
      const res = await fetch(
        `/api/product-requests/${requestId || requestNumberFromUrl}/negotiate`,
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
        queryKey: [`/api/product-requests/${requestId || requestNumberFromUrl}`],
      });
      setNegotiationMessage("");
      setProposedPrice("");
      toast({
        title: "Message Sent",
        description: "Your negotiation message has been sent to our team.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to send negotiation",
        variant: "destructive",
      });
    },
  });

  const handleNegotiate = () => {
    if (!negotiationMessage && !proposedPrice) {
      toast({
        title: "Error",
        description: "Please provide a message or proposed price",
        variant: "destructive",
      });
      return;
    }

    negotiateMutation.mutate({
      message: negotiationMessage,
      proposedPrice: proposedPrice ? parseFloat(proposedPrice) : undefined,
    });
  };

  // Check if step 2 is complete (price sent and approved)
  useEffect(() => {
    if (requestStatus?.request?.status === 'approved') {
      setCurrentStep(3);
    }
  }, [requestStatus]);

  const handleProceedToCheckout = async () => {
    try {
      const res = await fetch(
        `/api/product-requests/${requestId || requestNumberFromUrl}/approve`,
        {
          method: "POST",
        },
      );
      if (!res.ok) throw new Error("Failed to approve request");
      const data = await res.json();

      // Clear existing cart first
      cartDispatch({ type: "CLEAR_CART" });

      // Add request items to cart before redirecting
      const items = requestStatus?.items;
      const request = requestStatus?.request;

      if (items && items.length > 0 && request) {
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
                condition: "used",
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
    } catch (error) {
      console.error('Checkout error:', error);
      toast({
        title: 'Error',
        description: 'Failed to proceed to checkout. Please try again.',
        variant: 'destructive',
      });
    }
  };

  const steps = [
    { number: 1, title: 'Request Details', icon: FileText },
    { number: 2, title: 'Pricing & Documents', icon: Clock },
    { number: 3, title: 'Review & Checkout', icon: ShoppingCart },
  ];

  const getStepStatus = (stepNum: number) => {
    if (stepNum < currentStep) return 'complete';
    if (stepNum === currentStep) return 'active';
    return 'upcoming';
  };

  // Show loading state while fetching existing request
  if (loadingExistingRequest) {
    return (
      <MainLayout>
        <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 py-8 flex items-center justify-center">
          <Card className="p-8">
            <CardContent>
              <div className="flex items-center gap-3">
                <Loader2 className="h-6 w-6 animate-spin" />
                <p className="text-lg">Loading your request...</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </MainLayout>
    );
  }

  // Track which sections are completed
  const isSectionCompleted = {
    personalInfo: formData.customerName && formData.customerEmail && formData.customerMobile,
    deviceSelection: formData.deviceType && formData.purpose,
    productSelection: selectedProducts.length > 0,
  };

  return (
    <MainLayout>
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 py-8">
        <div className="container mx-auto px-4 max-w-6xl">
          {/* Modern Step Indicator */}
          <div className="mb-8">
            <div className="flex items-center justify-between relative">
              {/* Progress Line */}
              <div className="absolute top-8 left-0 right-0 h-1 bg-gray-200 -z-10">
                <div
                  className="h-full bg-gradient-to-r from-blue-600 to-indigo-600 transition-all duration-500"
                  style={{ width: `${((currentStep - 1) / (steps.length - 1)) * 100}%` }}
                />
              </div>

              {steps.map((step) => {
                const status = getStepStatus(step.number);
                const StepIcon = step.icon;

                return (
                  <div className="flex flex-col items-center flex-1">
                    <div className={`
                      w-16 h-16 rounded-full flex items-center justify-center transition-all duration-300
                      ${status === 'complete' ? 'bg-green-500 text-white shadow-lg scale-110' : ''}
                      ${status === 'active' ? 'bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xl scale-125 ring-4 ring-blue-200' : ''}
                      ${status === 'upcoming' ? 'bg-white border-4 border-gray-300 text-gray-400' : ''}
                    `}>
                      {status === 'complete' ? (
                        <Check className="w-8 h-8" />
                      ) : (
                        <StepIcon className="w-7 h-7" />
                      )}
                    </div>
                    <p className={`
                      mt-3 text-sm font-semibold text-center max-w-[120px]
                      ${status === 'active' ? 'text-blue-700' : ''}
                      ${status === 'complete' ? 'text-green-600' : ''}
                      ${status === 'upcoming' ? 'text-gray-500' : ''}
                    `}>
                      {step.title}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Step Content */}
          <Card className="shadow-2xl">
            <CardContent className="p-8">
              {/* Step 1: Request Details */}
              {currentStep === 1 && (
                <div className="space-y-8 animate-in fade-in slide-in-from-right-10">
                  <div className="text-center mb-6">
                    <h2 className="text-3xl font-bold text-gray-900 mb-2">Request Details</h2>
                    <p className="text-gray-600">Fill in your details and select products</p>
                  </div>

                  {/* Section 1: Your Information */}
                  {visibleSections.personalInfo && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-right-5">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
                          <User className="w-6 h-6 text-blue-600 animate-pulse" />
                          Your Information
                        </h3>
                        <span className="text-sm text-gray-500">Step 1 of 3</span>
                      </div>

                      {/* Informative Banner */}
                      <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-lg animate-fade-in">
                        <div className="flex items-start gap-3">
                          <div className="flex-shrink-0 mt-1">
                            <svg className="w-5 h-5 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                            </svg>
                          </div>
                          <div className="flex-1">
                            <h4 className="text-sm font-semibold text-blue-900 mb-1">Why we need this information</h4>
                            <p className="text-xs text-blue-700">
                              We use your contact details to send order updates, pricing information, and delivery notifications. Your business name helps us prepare accurate documentation.
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <Label htmlFor="customerName">Full Name *</Label>
                          <Input
                            id="customerName"
                            value={formData.customerName}
                            onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                            placeholder="John Doe"
                            className="mt-1"
                          />
                        </div>
                        <div>
                          <Label htmlFor="customerEmail">Email Address *</Label>
                          <Input
                            id="customerEmail"
                            type="email"
                            value={formData.customerEmail}
                            onChange={(e) => setFormData({ ...formData, customerEmail: e.target.value })}
                            placeholder="john@example.com"
                            className="mt-1"
                          />
                        </div>
                        <div>
                          <Label htmlFor="customerMobile">Mobile Number *</Label>
                          <Input
                            id="customerMobile"
                            value={formData.customerMobile}
                            onChange={(e) => setFormData({ ...formData, customerMobile: e.target.value })}
                            placeholder="+1234567890"
                            className="mt-1"
                          />
                        </div>
                        <div>
                          <Label htmlFor="businessName">Business Name</Label>
                          <Input
                            id="businessName"
                            value={formData.businessName}
                            onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
                            placeholder="Your Company Ltd."
                            className="mt-1"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Next Button for Section 1 - Show when section is visible and completed */}
                  {visibleSections.personalInfo && isSectionCompleted.personalInfo && (
                    <div className="flex justify-end pt-4 border-t mt-6">
                      <Button
                        onClick={() => {
                          handleCreateOrGetUser().then((userId) => {
                            if (userId) {
                              setVisibleSections({
                                personalInfo: false,
                                deviceSelection: true,
                                productSelection: false,
                              });
                            } else {
                              toast({
                                title: 'Error',
                                description: 'Failed to process user information. Please try again.',
                                variant: 'destructive',
                              });
                            }
                          });
                        }}
                        className="bg-gradient-to-r from-blue-600 to-indigo-600 px-6"
                      >
                        Next: Device & Purpose
                      </Button>
                    </div>
                  )}

                  {/* Collapsed Sections - Show in one line */}
                  {(!visibleSections.personalInfo && isSectionCompleted.personalInfo) || (!visibleSections.deviceSelection && isSectionCompleted.deviceSelection) ? (
                    <div className="mb-6 flex items-center gap-4">
                      {!visibleSections.personalInfo && isSectionCompleted.personalInfo && (
                        <>
                          <div className="flex items-center gap-2 whitespace-nowrap">
                            <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
                            <span className="font-medium text-green-700 text-sm">Your Information Completed</span>
                          </div>
                          <div className="flex-1 h-px bg-gradient-to-r from-green-300 to-transparent"></div>
                        </>
                      )}
                      {!visibleSections.deviceSelection && isSectionCompleted.deviceSelection && (
                        <>
                          <div className="flex items-center gap-2 whitespace-nowrap">
                            <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
                            <span className="font-medium text-green-700 text-sm">Device & Purpose Completed</span>
                          </div>
                          <div className="flex-1 h-px bg-gradient-to-r from-green-300 to-transparent"></div>
                        </>
                      )}
                    </div>
                  ) : null}

                  {/* Section 2: Device & Purpose */}
                  {visibleSections.deviceSelection && (
                    <>
                      <div className="space-y-4 animate-in fade-in slide-in-from-right-5">
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
                            <Laptop className="w-6 h-6 text-blue-600 animate-pulse" />
                            Device & Purpose
                          </h3>
                          <span className="text-sm text-gray-500">Step 2 of 3</span>
                        </div>

                        {/* Informative Banner */}
                        <div className="p-4 bg-gradient-to-r from-purple-50 to-pink-50 border border-purple-200 rounded-lg animate-fade-in">
                          <div className="flex items-start gap-3">
                            <div className="flex-shrink-0 mt-1">
                              <Briefcase className="w-5 h-5 text-purple-600" />
                            </div>
                            <div className="flex-1">
                              <h4 className="text-sm font-semibold text-purple-900 mb-1">Choose the right device for your needs</h4>
                              <p className="text-xs text-purple-700 mb-2">
                                Select the device category and usage purpose to help us recommend the best specifications and pricing for your business needs.
                              </p>
                              <div className="flex flex-wrap gap-2 mt-2">
                                <span className="inline-flex items-center text-xs bg-white px-2 py-1 rounded-full border border-purple-200">
                                  <Check className="w-3 h-3 mr-1 text-green-600" />
                                  Flexible rental periods
                                </span>
                                <span className="inline-flex items-center text-xs bg-white px-2 py-1 rounded-full border border-purple-200">
                                  <Check className="w-3 h-3 mr-1 text-green-600" />
                                  Latest models available
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>

                        <h4 className="text-lg font-semibold text-gray-700">Device Category *</h4>
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                          {bundleCategories?.map((category: any, index: number) => {
                            // Determine icon based on category name
                            const getIcon = (name: string) => {
                              const lowerName = name.toLowerCase();
                              if (lowerName.includes('iphone') || lowerName.includes('smartphone')) {
                                return Smartphone;
                              } else if (lowerName.includes('ipad') || lowerName.includes('tablet')) {
                                return Smartphone;
                              } else if (lowerName.includes('laptop') || lowerName.includes('macbook')) {
                                return Laptop;
                              }
                              return Laptop;
                            };

                            const CategoryIcon = getIcon(category.name);
                            const deviceType = category.name.toLowerCase().includes('laptop') || category.name.toLowerCase().includes('macbook') ? 'laptop' : 'mobile';

                            return (
                              <button
                                key={`category-${category.id}`}
                                onClick={() => setFormData({
                                  ...formData,
                                  deviceType: deviceType,
                                  deviceTypeSelection: category.name
                                })}
                                className={`group p-4 rounded-xl border-2 transition-all duration-300 transform hover:-translate-y-1 animate-fade-in-up ${
                                  formData.deviceTypeSelection === category.name
                                    ? 'border-blue-600 bg-gradient-to-br from-blue-50 to-indigo-50 shadow-lg scale-105'
                                    : 'border-gray-200 hover:border-blue-300 hover:shadow-md bg-white'
                                }`}
                                style={{ animationDelay: `${index * 0.1}s` }}
                              >
                                <CategoryIcon className={`h-10 w-10 mx-auto mb-2 transition-transform duration-300 group-hover:scale-110 ${
                                  formData.deviceTypeSelection === category.name ? 'text-blue-600' : 'text-gray-400 group-hover:text-blue-500'
                                }`} />
                                <div className={`font-semibold text-sm transition-colors ${
                                  formData.deviceTypeSelection === category.name ? 'text-blue-700' : 'text-gray-700 group-hover:text-blue-600'
                                }`}>
                                  {category.name}
                                </div>
                                {formData.deviceTypeSelection === category.name && (
                                  <div className="mt-2">
                                    <Check className="w-4 h-4 mx-auto text-green-600 animate-bounce" />
                                  </div>
                                )}
                              </button>
                            );
                          })}</div>

                        <div className="space-y-4">
                          <h4 className="text-lg font-semibold text-gray-700">Purpose *</h4>
                          <div className="grid grid-cols-2 gap-3">
                            {[
                              { value: 'business', icon: User, label: 'General Use', description: 'Business, personal, everyday tasks' },
                              { value: 'graphics', icon: Palette, label: 'Graphics/Design', description: 'Photo/video editing, design work' },
                            ].map((item) => (
                              <button
                                key={item.value}
                                onClick={() => setFormData({ ...formData, purpose: item.value })}
                                className={`p-4 rounded-xl border-2 transition-all ${
                                  formData.purpose === item.value
                                    ? 'border-blue-600 bg-blue-50'
                                    : 'border-gray-200 hover:border-blue-300'
                                }`}
                              >
                                <item.icon className={`h-8 w-8 mx-auto mb-2 ${
                                  formData.purpose === item.value ? 'text-blue-600' : 'text-gray-400'
                                }`} />
                                <div className="text-sm font-medium mb-1">{item.label}</div>
                                <div className="text-xs text-gray-500">{item.description}</div>
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Next Button for Section 2 */}
                      {isSectionCompleted.deviceSelection && (
                        <div className="flex justify-end pt-4 border-t mt-6">
                          <Button
                            onClick={() => {
                              setVisibleSections({
                                personalInfo: false,
                                deviceSelection: false,
                                productSelection: true,
                              });
                            }}
                            className="bg-gradient-to-r from-blue-600 to-indigo-600 px-6"
                          >
                            Next: Select Products
                          </Button>
                        </div>
                      )}
                    </>
                  )}

                  {/* Section 3: Product Selection */}
                  {visibleSections.productSelection && (
                    <>
                      <div className="space-y-4 animate-in fade-in slide-in-from-right-5">
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
                            <ShoppingCart className="w-6 h-6 text-blue-600 animate-pulse" />
                            Select Products
                          </h3>
                          <span className="text-sm text-gray-500">Step 3 of 3</span>
                        </div>

                        {/* Informative Banner */}
                        <div className="p-4 bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-lg animate-fade-in mb-4">
                          <div className="flex items-start gap-3">
                            <div className="flex-shrink-0 mt-1">
                              <svg className="w-5 h-5 text-green-600" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 001.745-.723 3.066 3.066 0 013.976 0 3.066 3.066 0 001.745.723 3.066 3.066 0 012.812 2.812c.051.643.304 1.254.723 1.745a3.066 3.066 0 010 3.976 3.066 3.066 0 00-.723 1.745 3.066 3.066 0 01-2.812 2.812 3.066 3.066 0 00-1.745.723 3.066 3.066 0 01-3.976 0 3.066 3.066 0 00-1.745-.723 3.066 3.066 0 01-2.812-2.812 3.066 3.066 0 00-.723-1.745 3.066 3.066 0 010-3.976 3.066 3.066 0 00.723-1.745 3.066 3.066 0 012.812-2.812zm7.44 5.252a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                              </svg>
                            </div>
                            <div className="flex-1">
                              <h4 className="text-sm font-semibold text-green-900 mb-1">How to select products</h4>
                              <ul className="text-xs text-green-700 space-y-1">
                                <li className="flex items-start gap-2">
                                  <Check className="w-3 h-3 mt-0.5 flex-shrink-0 text-green-600" />
                                  <span>Search for products by name or add custom products not in our catalog</span>
                                </li>
                                <li className="flex items-start gap-2">
                                  <Check className="w-3 h-3 mt-0.5 flex-shrink-0 text-green-600" />
                                  <span>Set quantity and rental duration (6 or 12 months) for each product</span>
                                </li>
                                <li className="flex items-start gap-2">
                                  <Check className="w-3 h-3 mt-0.5 flex-shrink-0 text-green-600" />
                                  <span>We'll prepare a custom quote based on your selections</span>
                                </li>
                              </ul>
                            </div>
                          </div>
                        </div>
                        <div className="relative">
                          <Search className="absolute left-3 top-1/3 -translate-y-1/2 h-5 w-5 text-gray-400" />
                          <Input
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder={
                              formData.deviceTypeSelection
                                ? `Search ${formData.deviceTypeSelection}...`
                                : "Search products or enter custom product name..."
                            }
                            className="pl-10"
                          />
                          {formData.deviceTypeSelection && (
                            <div className="mt-1 text-xs text-blue-600">
                              Filtering: {formData.deviceTypeSelection}
                            </div>
                          )}
                        </div>

                        {/* Search Results */}
                        {/* Show results if category is selected, regardless of search query length */}
                        {formData.deviceTypeSelection && (
                          <div className="border rounded-lg bg-white max-h-60 overflow-y-auto">
                            {products?.length > 0 ? (
                              <>
                                <div className="p-3 bg-gray-50 border-b">
                                  <p className="text-sm font-medium text-gray-700">
                                    {searchQuery ? 'Search Results' : `Available ${formData.deviceTypeSelection}`} ({products.length})
                                  </p>
                                </div>
                                {products.map((product: any) => (
                                  <div
                                    key={product.id}
                                    className="flex items-center justify-between p-3 hover:bg-gray-50 border-b last:border-b-0 cursor-pointer"
                                    onClick={() => handleAddProduct(product)}
                                  >
                                    <div className="flex items-center space-x-3">
                                      <img
                                        src={product.imageUrl}
                                        alt={product.name}
                                        className="w-12 h-12 object-cover rounded"
                                      />
                                      <div>
                                        <div className="font-medium">{product.name}</div>
                                        <div className="text-sm text-gray-500">{product.sku}</div>
                                      </div>
                                    </div>
                                    <Button size="sm">Add</Button>
                                  </div>
                                ))}
                                {searchQuery.length >= 1 && (
                                  <div className="p-3 bg-gray-50 border-t">
                                    <Button
                                      onClick={() => handleAddProduct(searchQuery, true)}
                                      variant="outline"
                                      className="w-full"
                                    >
                                      Add "{searchQuery}" as custom product
                                    </Button>
                                  </div>
                                )}
                              </>
                            ) : (
                              <div className="p-4 text-center">
                                <p className="text-gray-500 mb-3">
                                  {searchQuery ? 'No products found matching your search' : 'No products available in this category'}
                                </p>
                                {searchQuery.length >= 1 && (
                                  <Button
                                    onClick={() => handleAddProduct(searchQuery, true)}
                                    variant="outline"
                                    className="w-full"
                                  >
                                    Add "{searchQuery}" as custom product
                                  </Button>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Selected Products */}
                        {selectedProducts.length > 0 && (
                          <div className="space-y-3 mt-4">
                            <h4 className="font-semibold">Selected Products ({selectedProducts.length})</h4>
                            {selectedProducts.map((product, index) => (
                              <div key={index} className="p-4 bg-blue-50 rounded-lg">
                                <div className="flex items-center justify-between mb-3">
                                  <div className="flex-1">
                                    <div className="font-medium">{product.productName || product.customProductName}</div>
                                    {product.customProductName && (
                                      <div className="text-xs text-blue-600">Custom Product</div>
                                    )}
                                  </div>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleRemoveProduct(index)}
                                    className="text-red-600"
                                  >
                                    Remove
                                  </Button>
                                </div>
                                  <div className="grid grid-cols-2 gap-4">
                                  <div className="grid items-center justify-between">
                                    <Label className="text-xs mb-1 block">Quantity</Label>
                                    <Input
                                      type="number"
                                      min="1"
                                      value={product.quantity}
                                      onChange={(e) => handleUpdateQuantity(index, parseInt(e.target.value))}
                                      className="w-full"
                                    />
                                  </div>
                                  <div>
                                    <Label className="text-xs mb-2 block">Rental Duration</Label>
                                    <div className="grid grid-cols-2 gap-4">
                                      {[
                                        // { value: 3, label: '3 Months', icon: '3M' },
                                        { value: 6, label: '6 Months', icon: '6M' },
                                        { value: 12, label: '12 Months', icon: '12M' },
                                      ].map((option) => (
                                        <button
                                          key={option.value}
                                          type="button"
                                          onClick={() => handleUpdateDuration(index, option.value)}
                                          className={`p-3 rounded-lg border-2 transition-all text-center ${
                                            product.duration === option.value
                                              ? 'border-purple-600 bg-blue-50 shadow-md'
                                              : 'border-purple-300 hover:border-blue-300 hover:bg-gray-50'
                                          }`}
                                        >
                                          <Clock className={`h-5 w-5 mx-auto mb-1 ${
                                            product.duration === option.value ? 'text-blue-600' : 'text-gray-400'
                                          }`} />
                                          <div className={`text-sm font-semibold ${
                                            product.duration === option.value ? 'text-blue-700' : 'text-gray-600'
                                          }`}>
                                            {option.icon}
                                          </div>
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Additional Notes */}
                      <div>
                        <Label htmlFor="notes">Additional Notes (Optional)</Label>
                        <Textarea
                          id="notes"
                          value={formData.customerNotes}
                          onChange={(e) => setFormData({ ...formData, customerNotes: e.target.value })}
                          placeholder="Any special requirements..."
                          rows={3}
                          className="mt-1"
                        />
                      </div>

                      {/* Submit Button */}
                      <div className="flex justify-end pt-6 border-t">
                        <Button
                          onClick={handleSubmitRequest}
                          disabled={
                            isSubmitting ||
                            !formData.customerName ||
                            !formData.customerEmail ||
                            !formData.customerMobile ||
                            !formData.deviceType ||
                            !formData.purpose ||
                            selectedProducts.length === 0
                          }
                          className="bg-gradient-to-r from-blue-600 to-indigo-600 px-8 py-3 text-lg"
                        >
                          {isSubmitting ? (
                            <>
                              <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                              Submitting...
                            </>
                          ) : (
                            'Submit Request'
                          )}
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Step 2: Pricing & Documents */}
              {currentStep === 2 && (
                <div className="space-y-8 animate-in fade-in slide-in-from-right-10">
                  <div className="text-center mb-6">
                    <h2 className="text-3xl font-bold text-gray-900 mb-2">Request Submitted Successfully</h2>
                    <p className="text-gray-600">Request ID: {requestId}</p>
                  </div>

                  {/* Status Display */}
                  <Card className="bg-gradient-to-br from-blue-50 to-indigo-50 border-2 border-blue-200">
                    <CardContent className="p-6">
                      <div className="flex items-center justify-center space-x-4 mb-4">
                        {requestStatus?.request?.status === 'submitted' || requestStatus?.request?.status === 'preparing_price' ? (
                          <>
                            <Clock className="h-12 w-12 text-blue-600 animate-pulse" />
                            <div>
                              <h3 className="text-xl font-bold text-blue-900">Preparing Your Quote</h3>
                              <p className="text-blue-700">Our team is working on your pricing...</p>
                            </div>
                          </>
                        ) : requestStatus?.request?.status === 'price_sent' ? (
                          <>
                            <DollarSign className="h-12 w-12 text-green-600" />
                            <div>
                              <h3 className="text-xl font-bold text-green-900">Price Ready!</h3>
                              <p className="text-green-700">Your pricing is available below</p>
                            </div>
                          </>
                        ) : requestStatus?.request?.status === 'negotiation' ? (
                          <>
                            <MessageSquare className="h-8 w-8 text-orange-600" />
                            <div className="flex-1">
                              <h3 className="text-xl font-bold text-orange-900">In Negotiation</h3>
                              <p className="text-orange-700">We're reviewing your counter-offer</p>
                              <Button
                                onClick={() => window.location.href = '/book-meeting'}
                                variant="outline"
                                size="sm"
                                className="mt-3 border-blue-600 text-blue-600 hover:bg-blue-50"
                              >
                                <CalendarIcon className="h-4 w-4 mr-2" />
                                Book a Meeting
                              </Button>
                            </div>
                          </>
                        ) : null}
                      </div>

                      {/* Show pricing if available */}
                      {requestStatus?.request?.totalPrice && (
                        <div className="mt-6 p-4 bg-white rounded-lg">
                          <div className="flex justify-between items-center mb-4">
                            <span className="text-lg font-semibold">Total Price:</span>
                            <span className="text-2xl font-bold text-blue-600">
                              {requestStatus.request.totalPrice} {requestStatus.request.currency}
                            </span>
                          </div>

                          {/* Items Breakdown */}
                          <div className="space-y-2 border-t pt-4">
                            <h4 className="font-semibold text-gray-700">Items:</h4>
                            {requestStatus.items?.map((item: any) => (
                              <div key={item.id} className="flex justify-between text-sm">
                                <span>{item.productName || item.customProductName} (x{item.quantity})</span>
                                {item.totalPrice && (
                                  <span className="font-medium">{item.totalPrice} {requestStatus.request.currency}</span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Document Upload Section */}
                  <Card>
                    <CardContent className="p-6">
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <h3 className="text-lg font-bold text-gray-900">Upload Documents (Optional)</h3>
                          <p className="text-sm text-gray-600">Speed up your approval by uploading documents now</p>
                        </div>
                        <Button
                          onClick={() => setShowDocUpload(!showDocUpload)}
                          variant="outline"
                        >
                          <Upload className="h-4 w-4 mr-2" />
                          {showDocUpload ? 'Hide' : 'Upload Documents'}
                        </Button>
                      </div>

                      {showDocUpload && (
                        <div className="space-y-4 mt-4 p-4 bg-gray-50 rounded-lg">
                          {!createdUserId ? (
                            <div className="text-center py-4">
                              <p className="text-sm text-orange-600">
                                Please complete the personal information section first to upload documents.
                              </p>
                            </div>
                          ) : (
                            <>
                              <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                                <p className="text-sm text-blue-800">
                                  ✓ User account ready. Documents will be uploaded for User ID: {createdUserId}
                                </p>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {[
                                  { key: 'idCardFront', label: 'ID Card (Front)' },
                                  { key: 'idCardBack', label: 'ID Card (Back)' },
                                  { key: 'bankStatement', label: 'Bank Statement' },
                                  { key: 'tradeLicense', label: 'Trade License' },
                                  { key: 'vatId', label: 'VAT ID' },
                                ].map((doc) => (
                                  <div key={doc.key}>
                                    <Label htmlFor={doc.key}>{doc.label}</Label>
                                    <Input
                                      id={doc.key}
                                      type="file"
                                      accept=".pdf,.jpg,.jpeg,.png"
                                      onChange={(e) => handleFileChange(doc.key as keyof typeof uploadedDocs, e.target.files?.[0] || null)}
                                      className="mt-1"
                                    />
                                    {uploadedDocs[doc.key as keyof typeof uploadedDocs] && (
                                      <p className="text-xs text-green-600 mt-1">
                                        ✓ {uploadedDocs[doc.key as keyof typeof uploadedDocs]?.name}
                                      </p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Negotiation or Approval */}
                  {(requestStatus?.request?.status === 'price_sent' || requestStatus?.request?.status === 'negotiation') && (
                    <Card>
                      <CardContent className="p-6 space-y-4">
                        <div>
                          <h3 className="text-lg font-bold text-gray-900 mb-4">Take Action</h3>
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
                        </div>
                        <div className="flex gap-3">
                          <Button
                            onClick={handleNegotiate}
                            disabled={(!negotiationMessage && !proposedPrice) || negotiateMutation.isPending}
                            variant="outline"
                            className="flex-1"
                          >
                            {negotiateMutation.isPending ? (
                              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            ) : (
                              <MessageSquare className="w-4 w-4 mr-2" />
                            )}
                            {requestStatus?.request?.status === "negotiation"
                              ? "Send Reply"
                              : "Request Negotiation"}
                          </Button>
                          <Button
                            onClick={() => {
                              // Approve and move to step 3
                              fetch(`/api/product-requests/${requestId || requestNumberFromUrl}/approve`, { method: 'POST' })
                                .then(() => setCurrentStep(3));
                            }}
                            className="flex-1 bg-gradient-to-r from-green-600 to-emerald-600"
                          >
                            <CheckCircle2 className="w-4 h-4 mr-2" />
                            Accept Price & Checkout
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </div>
              )}

              {/* Step 3: Review & Checkout */}
              {currentStep === 3 && (
                <div className="space-y-8 animate-in fade-in slide-in-from-right-10">
                  <div className="text-center mb-6">
                    <h2 className="text-3xl font-bold text-gray-900 mb-2">Review Your Order</h2>
                    <p className="text-gray-600">Everything looks good? Proceed to checkout</p>
                  </div>

                  {/* Order Summary */}
                  <Card className="bg-gradient-to-br from-green-50 to-emerald-50 border-2 border-green-200">
                    <CardContent className="p-6">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between pb-4 border-b">
                          <h3 className="text-xl font-bold text-green-900">Order Summary</h3>
                          <CheckCircle2 className="h-8 w-8 text-green-600" />
                        </div>

                        {/* Customer Info */}
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <p className="text-sm text-gray-600">Customer Name</p>
                            <p className="font-semibold">{formData.customerName}</p>
                          </div>
                          <div>
                            <p className="text-sm text-gray-600">Email</p>
                            <p className="font-semibold">{formData.customerEmail}</p>
                          </div>
                          <div>
                            <p className="text-sm text-gray-600">Mobile</p>
                            <p className="font-semibold">{formData.customerMobile}</p>
                          </div>
                          <div>
                            <p className="text-sm text-gray-600">Duration</p>
                            <p className="font-semibold">{formData.rentalDuration} Months</p>
                          </div>
                        </div>

                        {/* Items */}
                        <div className="border-t pt-4">
                          <h4 className="font-semibold text-gray-700 mb-3">Products:</h4>
                          <div className="space-y-2">
                            {requestStatus?.items?.map((item: any) => (
                              <div key={item.id} className="flex justify-between items-center p-3 bg-white rounded-lg">
                                <div>
                                  <p className="font-medium">{item.productName || item.customProductName}</p>
                                  <p className="text-sm text-gray-600">Quantity: {item.quantity} | Duration: {item.duration} months</p>
                                </div>
                                {item.totalPrice && (
                                  <p className="font-bold text-green-600">
                                    {item.totalPrice} {requestStatus.request.currency}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Total */}
                        <div className="border-t pt-4 flex justify-between items-center">
                          <span className="text-xl font-bold">Total Amount:</span>
                          <span className="text-3xl font-bold text-green-600">
                            {requestStatus?.request?.totalPrice} {requestStatus?.request?.currency}
                          </span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Checkout Button */}
                  <div className="flex justify-center">
                    <Button
                      onClick={handleProceedToCheckout}
                      size="lg"
                      className="bg-gradient-to-r from-green-600 to-emerald-600 px-12 py-6 text-xl"
                    >
                      <ShoppingCart className="h-6 w-6 mr-3" />
                      Proceed to Checkout
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </MainLayout>
  );
};

export default RequestProduct;