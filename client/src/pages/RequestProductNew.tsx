import { useState, useEffect, useRef } from "react";
import mixpanel from "mixpanel-browser";
import { useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useCart } from "@/context/CartContext";
import { useToast } from "@/hooks/use-toast";
import { useLoading } from "@/context/LoadingContext";
import {
  Check,
  ArrowRight,
  ArrowLeft,
  Monitor,
  Smartphone,
  Printer,
  HelpCircle,
  Laptop,
  Briefcase,
  Palette,
  Code,
  Headphones,
  MoreHorizontal,
  Info,
  X,
  ChevronRight,
  Trash2,
  Minus,
  Plus,
  Upload,
  Copy,
  FileText,
  Loader2,
  Tablet,
  Package,
  Clock,
  Mail,
  AlertCircle,
} from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";

const CATEGORY_ICON_MAP: Record<string, any> = {
  iPhones: Smartphone,
  Smartphones: Smartphone,
  iPads: Tablet,
  Macbooks: Laptop,
  "Windows Laptops": Laptop,
  Mixed: Package,
  Laptop: Laptop,
  Desktop: Monitor,
  Mobile: Smartphone,
  Printer: Printer,
  Tablet: Tablet,
  Monitor: Monitor,
  Accessories: MoreHorizontal,
};

const STEPS = [
  { number: 1, label: "About you" },
  { number: 2, label: "Contact Details" },
  { number: 3, label: "Device Request" },
  { number: 4, label: "Quote & Documents" },
  { number: 5, label: "Review" },
];

const COUNTRY_CODES = [
  { label: "UAE", code: "+971" },
  { label: "KSA", code: "+966" },
  { label: "Other", code: "" },
];

const USAGE_OPTIONS = [
  {
    id: "office",
    title: "Office & Admin",
    description: "Email, Documents, Spreadsheets, Browsing",
    icon: Briefcase,
  },
  {
    id: "design",
    title: "Create & Design",
    description: "UI/UX, Graphics, Video, Content editor",
    icon: Palette,
  },
  {
    id: "development",
    title: "Software Development",
    description: "Coding, Testing, DevOps",
    icon: Code,
  },
  {
    id: "sales",
    title: "Sales & Field Work",
    description: "CRM, Field Visits, Mobility, Data Entry.",
    icon: Briefcase,
  },
  {
    id: "support",
    title: "Customer Support",
    description: "Help-desks, Call, Ticketing",
    icon: Headphones,
  },
  {
    id: "other",
    title: "Something Else",
    description: "Tell us your need, our CS team will help you.",
    icon: MoreHorizontal,
  },
];

const CATEGORY_FALLBACK = [
  { name: "Laptop" },
  { name: "Desktop" },
  { name: "Mobile" },
  { name: "Printer" },
  { name: "Other" },
];

const NEXT_STEPS_LABELS = [
  "Request submitted",
  "Quote in progress",
  "Upload documents",
  "Checkout",
];

type SubStep =
  | "contact"
  | "usage"
  | "category"
  | "details"
  | "browse"
  | "review"
  | "exact"
  | "submitted"
  | "quoteReady"
  | "reviewCheckout";

interface DocUpload {
  name: string;
  fileName: string | null;
  required: boolean;
  category: string;
}

const DOCUMENT_SLOTS: DocUpload[] = [
  {
    name: "ID Front",
    fileName: null,
    required: true,
    category: "Identity documents",
  },
  {
    name: "ID Back",
    fileName: null,
    required: false,
    category: "Identity documents",
  },
  {
    name: "Trade License",
    fileName: null,
    required: true,
    category: "Company documents",
  },
  {
    name: "Vat Certificate",
    fileName: null,
    required: false,
    category: "Company documents",
  },
  {
    name: "Bank Statement",
    fileName: null,
    required: true,
    category: "Financial documents",
  },
];

interface ExactItem {
  id: number;
  name: string;
  storage: string | null;
  condition: string | null;
  color: string | null;
  duration: string | null;
  notes: string;
}

const REVIEW_DURATIONS = ["6 months", "12 months", "24 months"];

const FALLBACK_COLORS = ["Black", "White", "Silver", "Gold", "Blue"];
const FALLBACK_STORAGE = ["64GB", "128GB", "256GB", "512GB", "1TB"];
const FALLBACK_CONDITIONS = ["New", "Like New", "Good"];
const DURATION_OPTIONS = ["6 months", "12 months", "24 months"];

const WIZARD_STORAGE_KEY = 'revent_product_request_wizard';

const getSavedWizard = () => {
  try {
    const saved = localStorage.getItem(WIZARD_STORAGE_KEY);
    return saved ? JSON.parse(saved) : null;
  } catch { return null; }
};

const RequestProductNew = () => {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { dispatch: cartDispatch } = useCart();
  const queryClient = useQueryClient();
  const { setLoading, setLoadingMessage } = useLoading();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const urlParams = new URLSearchParams(window.location.search);
  const requestNumberFromUrl = urlParams.get('requestNumber');

  const saved = getSavedWizard();

  const [createdUserId, setCreatedUserId] = useState<number | null>(saved?.createdUserId ?? null);
  const [currentStep, setCurrentStep] = useState(saved?.currentStep ?? 0);
  const [fullName, setFullName] = useState(saved?.fullName ?? "");
  const [workEmail, setWorkEmail] = useState(saved?.workEmail ?? "");
  const [emailVerified, setEmailVerified] = useState(saved?.emailVerified ?? false);
  const [selectedCountry, setSelectedCountry] = useState(
    saved?.selectedCountry ? COUNTRY_CODES.find(c => c.code === saved.selectedCountry.code) || COUNTRY_CODES[0] : COUNTRY_CODES[0]
  );
  const [mobileNumber, setMobileNumber] = useState(saved?.mobileNumber ?? "");
  const [companyName, setCompanyName] = useState(saved?.companyName ?? "");
  const [selectedUsage, setSelectedUsage] = useState<string | null>(saved?.selectedUsage ?? null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(saved?.selectedCategory ?? null);
  const [usageDescription, setUsageDescription] = useState(saved?.usageDescription ?? "");
  const [subStep, setSubStep] = useState<SubStep>(saved?.subStep ?? "contact");
  const [selectedColor, setSelectedColor] = useState<string | null>(saved?.selectedColor ?? null);
  const [selectedStorage, setSelectedStorage] = useState<string | null>(saved?.selectedStorage ?? null);
  const [selectedCondition, setSelectedCondition] = useState<string | null>(
    saved?.selectedCondition ?? null,
  );
  const [selectedDuration, setSelectedDuration] = useState<string | null>(saved?.selectedDuration ?? null);
  const [additionalNotes, setAdditionalNotes] = useState(saved?.additionalNotes ?? "");
  const [browseFilter, setBrowseFilter] = useState(saved?.browseFilter ?? "All");
  const [selectedProducts, setSelectedProducts] = useState<number[]>(saved?.selectedProducts ?? []);
  const [expandedProduct, setExpandedProduct] = useState<number | null>(null);
  const [productQuantities, setProductQuantities] = useState<
    Record<number, number>
  >(saved?.productQuantities ?? {});
  const [productDurations, setProductDurations] = useState<
    Record<number, string>
  >(saved?.productDurations ?? {});
  const [reviewNotes, setReviewNotes] = useState(saved?.reviewNotes ?? "");
  const [exactItems, setExactItems] = useState<ExactItem[]>(
    saved?.exactItems ?? [
      {
        id: Date.now(),
        name: "",
        storage: null,
        condition: null,
        color: null,
        duration: null,
        notes: "",
      },
    ],
  );
  const [documentUploads, setDocumentUploads] = useState<
    Record<string, string | null>
  >(saved?.documentUploads ?? Object.fromEntries(DOCUMENT_SLOTS.map((d) => [d.name, null])));
  const [docUploading, setDocUploading] = useState<Record<string, boolean>>({});
  const [requestNumber, setRequestNumber] = useState<string | null>(requestNumberFromUrl || saved?.requestNumber || null);
  const [copiedId, setCopiedId] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [faqCategory, setFaqCategory] = useState("General");
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const [helpModalDetail, setHelpModalDetail] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [currency, setCurrency] = useState(saved?.currency ?? 'USD');
  const [reviewSource, setReviewSource] = useState<"browse" | "exact">(
    saved?.reviewSource ?? "browse",
  );

  const { data: userProfile } = useQuery({
    queryKey: ['/api/user/profile'],
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      if (!token) return null;
      const response = await fetch('/api/user/profile', {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
      if (!response.ok) throw new Error('Failed to fetch user profile');
      return response.json();
    },
    enabled: isAuthenticated,
  });

  const { data: companyInfo } = useQuery({
    queryKey: ['/api/user/company-information'],
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      if (!token) return null;
      const response = await fetch('/api/user/company-information', {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
      if (!response.ok) return null;
      return response.json();
    },
    enabled: isAuthenticated,
  });

  const submittedRef = useRef(false);

  useEffect(() => {
    mixpanel.track('Quote Request Opened', { source: 'request_product_page' });
    return () => {
      if (!submittedRef.current) {
        mixpanel.track('Quote Request Abandoned', { source: 'request_product_page' });
      }
    };
  }, []);

  useEffect(() => {
    const s = getSavedWizard();
    const hasContactSaved = s?.fullName || s?.workEmail;
    if (userProfile && !hasContactSaved) {
      setFullName(userProfile.name || '');
      setWorkEmail(userProfile.email || '');
      const rawMobile = userProfile.mobileNumber || '';
      const matchedCountry = COUNTRY_CODES.find(c => rawMobile.startsWith(c.code));
      if (matchedCountry) {
        setSelectedCountry(matchedCountry);
        setMobileNumber(rawMobile.slice(matchedCountry.code.length));
      } else {
        setMobileNumber(rawMobile);
      }
    }
    if (companyInfo && !hasContactSaved) {
      setCompanyName(companyInfo.businessName || '');
    }
    if (isAuthenticated && userProfile) {
      setEmailVerified(true);
    }
  }, [userProfile, companyInfo, isAuthenticated]);

  useEffect(() => {
    if (getSavedWizard()?.currency) return;
    const detectCurrency = async () => {
      try {
        const { detectUserCurrency } = await import('@/lib/geolocation');
        const detectedCurrency = await detectUserCurrency();
        setCurrency(detectedCurrency);
      } catch (error) {
        console.error('Failed to detect currency:', error);
      }
    };
    detectCurrency();
  }, []);

  useEffect(() => {
    if (requestNumber) {
      const postSubmitState = {
        currentStep: 4,
        subStep,
        requestNumber,
        createdUserId,
        fullName,
        workEmail,
        emailVerified: true,
        mobileNumber,
        companyName,
        selectedCountry: selectedCountry ? { code: selectedCountry.code } : null,
        documentUploads,
      };
      localStorage.setItem(WIZARD_STORAGE_KEY, JSON.stringify(postSubmitState));
      return;
    }
    const wizardState = {
      currentStep, subStep, fullName, workEmail, emailVerified,
      selectedCountry: { code: selectedCountry.code, name: selectedCountry.name, flag: selectedCountry.flag },
      mobileNumber, companyName, selectedUsage, selectedCategory,
      usageDescription, selectedColor, selectedStorage, selectedCondition,
      selectedDuration, additionalNotes, browseFilter, selectedProducts,
      productQuantities, productDurations, reviewNotes, exactItems,
      documentUploads, reviewSource, currency, requestNumber, createdUserId,
    };
    localStorage.setItem(WIZARD_STORAGE_KEY, JSON.stringify(wizardState));
  }, [
    currentStep, subStep, fullName, workEmail, emailVerified,
    selectedCountry, mobileNumber, companyName, selectedUsage,
    selectedCategory, usageDescription, selectedColor, selectedStorage,
    selectedCondition, selectedDuration, additionalNotes, browseFilter,
    selectedProducts, productQuantities, productDurations, reviewNotes,
    exactItems, documentUploads, reviewSource, currency, requestNumber,
    createdUserId,
  ]);

  const { data: allBundleCategories } = useQuery({
    queryKey: ['/api/bundle-categories'],
    queryFn: async () => {
      const response = await fetch('/api/bundle-categories');
      if (!response.ok) throw new Error('Failed to fetch bundle categories');
      return response.json();
    },
  });

  const EXCLUDED_CATEGORIES = ['Mixed'];
  const bundleCategories = allBundleCategories?.filter((category: any) =>
    !EXCLUDED_CATEGORIES.includes(category.name)
  );

  const { data: userDocuments } = useQuery({
    queryKey: ['/api/documents/user'],
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      if (!token) return [];
      const response = await fetch('/api/documents/user', {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
      if (!response.ok) return [];
      return response.json();
    },
    enabled: isAuthenticated,
  });

  const getExistingDoc = (docName: string) => {
    if (!userDocuments || !Array.isArray(userDocuments)) return null;
    const typeMap: Record<string, string[]> = {
      'ID Front': ['ID Card', 'ID Front', 'Emirates ID', 'id_front', 'id_card', 'id_card_front'],
        'ID Back': ['ID Back', 'id_back', 'id_card_back'],
      'Trade License': ['Trade License', 'trade_license'],
      'Vat Certificate': ['VAT Certificate', 'Vat Certificate', 'vat_certificate'],
      'Bank Statement': ['Bank Statement', 'bank_statement'],
    };
    const matchTypes = typeMap[docName] || [docName];
    return userDocuments.find((d: any) =>
      matchTypes.some(t => d.documentType?.toLowerCase() === t.toLowerCase())
    ) || null;
  };

  const { data: apiProducts, isLoading: isProductsLoading } = useQuery({
    queryKey: ['/api/products', searchQuery, selectedCategory],
    queryFn: async () => {
      const response = await fetch(`/api/products?search=${searchQuery}`);
      const allProducts = await response.json();
      if (!allProducts) return [];

      let filteredProducts = allProducts;

      if (selectedCategory) {
        const selectedCat = bundleCategories?.find(
          (cat: any) => cat.name === selectedCategory
        );
        if (selectedCat) {
          filteredProducts = allProducts.filter((product: any) =>
            product.categoryId === selectedCat.id
          );
        }
      }

      if (searchQuery.length > 0) {
        const query = searchQuery.toLowerCase();
        filteredProducts = filteredProducts.filter((product: any) =>
          product.name.toLowerCase().includes(query) ||
          product.sku?.toLowerCase().includes(query)
        );
      }

      return filteredProducts;
    },
    enabled: true,
  });

  const mapProduct = (product: any) => {
    const variants = product.variants || [];
    const categoryName = bundleCategories?.find((c: any) => c.id === product.categoryId)?.name || 'Other';

    let bestVariant = variants[0];
    if (variants.length > 1 && (selectedColor || selectedStorage || selectedCondition)) {
      const scored = variants.map((v: any) => {
        let score = 0;
        if (selectedStorage && v.storage === selectedStorage) score += 3;
        if (selectedColor && v.color?.toLowerCase() === selectedColor.toLowerCase()) score += 2;
        if (selectedCondition && v.condition?.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') === selectedCondition) score += 1;
        return { v, score };
      });
      scored.sort((a: any, b: any) => b.score - a.score);
      if (scored[0].score > 0) bestVariant = scored[0].v;
    }

    const durationNum = selectedDuration ? parseInt(selectedDuration) : 6;
    const is24Month = durationNum === 24;
    const priceDuration = is24Month ? 12 : durationNum;
    let price = 0;
    if (bestVariant) {
      const currencySuffix = currency === 'AED' ? 'AED' : currency === 'SAR' ? 'SAR' : '';
      const priceKey = `price${priceDuration}Months${currencySuffix}`;
      const fallbackKey = `price${priceDuration}Months`;
      price = bestVariant[priceKey] ?? bestVariant[fallbackKey] ?? bestVariant.price6Months ?? 0;
      if (is24Month) price = Math.round(price * 0.95);
    }

    const variantSpecs = bestVariant
      ? [bestVariant.storage, bestVariant.color, bestVariant.condition?.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')].filter(Boolean).join(', ')
      : '';

    return {
      id: product.id,
      category: categoryName,
      name: product.name,
      specs: variantSpecs || product.description?.substring(0, 60) || '',
      fullSpecs: product.description || '',
      price,
      currency: currency,
      image: product.imageUrl || '/images/sample-laptop.jpg',
      inStock: bestVariant ? bestVariant.stock > 0 : true,
    };
  };

  const variantOptions = (() => {
    const allVariants = (apiProducts || []).flatMap((p: any) => p.variants || []);
    const colors = [...new Set(allVariants.map((v: any) => v.color).filter(Boolean))].map(
      (c: string) => c.charAt(0).toUpperCase() + c.slice(1)
    );
    const storages = [...new Set(allVariants.map((v: any) => v.storage).filter(Boolean))];
    const conditions = [...new Set(allVariants.map((v: any) => v.condition).filter(Boolean))].map(
      (c: string) => c.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
    );
    return {
      colors: colors.length > 0 ? colors : FALLBACK_COLORS,
      storages: storages.length > 0 ? storages : FALLBACK_STORAGE,
      conditions: conditions.length > 0 ? conditions : FALLBACK_CONDITIONS,
    };
  })();

  const mappedProducts = (apiProducts || []).map(mapProduct);

  const filteredProducts =
    browseFilter === "All"
      ? mappedProducts
      : mappedProducts.filter((p: any) => p.category === browseFilter);

  const browseCategories = ["All", ...new Set(mappedProducts.map((p: any) => p.category))];

  const { data: existingRequest } = useQuery({
    queryKey: [`/api/product-requests/${requestNumberFromUrl || 'none'}`],
    queryFn: async () => {
      if (!requestNumberFromUrl) return null;
      const response = await fetch(`/api/product-requests/${requestNumberFromUrl}`);
      if (!response.ok) throw new Error('Request not found');
      return response.json();
    },
    enabled: !!requestNumberFromUrl,
  });

  useEffect(() => {
    if (existingRequest?.request) {
      const req = existingRequest.request;
      setFullName(req.customerName || '');
      setWorkEmail(req.customerEmail || '');
      const rawMobile = req.customerMobile || '';
      const matchedCountry = COUNTRY_CODES.find(c => rawMobile.startsWith(c.code));
      if (matchedCountry) {
        setSelectedCountry(matchedCountry);
        setMobileNumber(rawMobile.slice(matchedCountry.code.length));
      } else {
        setMobileNumber(rawMobile);
      }
      setCompanyName(req.businessName || '');
      setRequestNumber(req.requestNumber);
      setCurrentStep(1);
      setEmailVerified(true);

      if (req.status === 'approved') {
        setSubStep('reviewCheckout');
      } else if (req.status === 'price_sent' || req.status === 'negotiation') {
        setSubStep('quoteReady');
      } else {
        setSubStep('submitted');
      }
    }
  }, [existingRequest]);

  const { data: requestStatus, isLoading: isRequestStatusLoading } = useQuery({
    queryKey: [`/api/product-requests/${requestNumber || 'none'}`],
    queryFn: async () => {
      if (!requestNumber) return null;
      const response = await fetch(`/api/product-requests/${requestNumber}`);
      if (!response.ok) throw new Error('Request not found');
      return response.json();
    },
    enabled: !!requestNumber && (subStep === 'submitted' || subStep === 'quoteReady' || subStep === 'reviewCheckout'),
    refetchInterval: 5000,
  });

  useEffect(() => {
    const pageLoading = isProductsLoading || (!!requestNumberFromUrl && isRequestStatusLoading);
    if (pageLoading) {
      setLoadingMessage('Loading your request...');
      setLoading(true);
    } else {
      setLoading(false);
    }
    return () => setLoading(false);
  }, [isProductsLoading, isRequestStatusLoading, requestNumberFromUrl]);

  useEffect(() => {
    if (requestStatus?.request) {
      const status = requestStatus.request.status;
      if (status === 'price_sent' || status === 'negotiation') {
        if (subStep === 'submitted') setSubStep('quoteReady');
      } else if (status === 'approved') {
        if (subStep !== 'reviewCheckout') setSubStep('reviewCheckout');
      }
    }
  }, [requestStatus]);

  const activeStepNumber = (() => {
    if (currentStep === 0) return 1;
    if (subStep === "contact") return 2;
    if (subStep === "usage") return 3;
    if (subStep === "category") return 3;
    if (subStep === "details") return 3;
    if (subStep === "browse") return 3;
    if (subStep === "exact") return 3;
    if (subStep === "review") return 3;
    if (subStep === "submitted") return 4;
    if (subStep === "quoteReady") return 4;
    if (subStep === "reviewCheckout") return 5;
    return 2;
  })();

  const completedMainSteps = (() => {
    if (currentStep === 0) return [] as number[];
    if (subStep === "contact") return [1];
    if (subStep === "usage" || subStep === "category" || subStep === "details" || subStep === "browse" || subStep === "exact" || subStep === "review") return [1, 2];
    if (subStep === "submitted") return [1, 2, 3];
    if (subStep === "quoteReady") return [1, 2, 3];
    if (subStep === "reviewCheckout") return [1, 2, 3, 4];
    return [1];
  })();

  const progressPercent = (() => {
    if (currentStep === 0) return 0;
    if (subStep === "contact") return 20;
    if (subStep === "usage") return 30;
    if (subStep === "category") return 40;
    if (subStep === "details") return 45;
    if (subStep === "browse") return 50;
    if (subStep === "exact") return 60;
    if (subStep === "review") return 70;
    if (subStep === "submitted") return 80;
    if (subStep === "quoteReady") return 90;
    if (subStep === "reviewCheckout") return 100;
    return 20;
  })();

  const allDocsUploaded = DOCUMENT_SLOTS.filter(d => d.required).every(d => documentUploads[d.name] || getExistingDoc(d.name));

  const quoteIsReady = requestStatus?.request?.status && ['price_sent', 'negotiation', 'approved'].includes(requestStatus.request.status);

  const nextStepsActiveIndex = (() => {
    if (subStep === "submitted") return 0;
    if (subStep === "quoteReady") return 1;
    if (subStep === "reviewCheckout") return 3;
    return -1;
  })();

  const nextSteps = NEXT_STEPS_LABELS.map((label, index) => {
    if (index === 0) {
      return {
        label,
        active: index === nextStepsActiveIndex && !quoteIsReady,
        completed: true,
      };
    }
    if (index === 1) {
      return {
        label,
        active: index === nextStepsActiveIndex,
        completed: !!quoteIsReady,
      };
    }
    if (index === 2) {
      return {
        label,
        active: index === nextStepsActiveIndex,
        completed: allDocsUploaded,
      };
    }
    return {
      label,
      active: index === nextStepsActiveIndex,
      completed: index < nextStepsActiveIndex,
    };
  });

  const [checkingEmail, setCheckingEmail] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState(['', '', '', '', '', '']);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  const [showLoginOtp, setShowLoginOtp] = useState(false);
  const [loginOtpMaskedEmail, setLoginOtpMaskedEmail] = useState('');
  const [loginOtpCode, setLoginOtpCode] = useState(['', '', '', '', '', '']);
  const [loginOtpError, setLoginOtpError] = useState('');
  const [loginOtpVerifying, setLoginOtpVerifying] = useState(false);
  const [loginOtpSending, setLoginOtpSending] = useState(false);
  const [loginOtpResendCooldown, setLoginOtpResendCooldown] = useState(0);
  const [loginOtpRequestNumber, setLoginOtpRequestNumber] = useState('');

  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  useEffect(() => {
    if (loginOtpResendCooldown > 0) {
      const timer = setTimeout(() => setLoginOtpResendCooldown(loginOtpResendCooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [loginOtpResendCooldown]);

  useEffect(() => {
    if (requestNumberFromUrl && !authLoading && !isAuthenticated && !showLoginOtp && !loginOtpSending) {
      const sendLoginOtp = async () => {
        setLoginOtpSending(true);
        setLoginOtpRequestNumber(requestNumberFromUrl);
        try {
          const res = await fetch(`/api/product-requests/${requestNumberFromUrl}/send-login-otp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
          });
          const data = await res.json();
          if (res.ok && data.success) {
            setLoginOtpMaskedEmail(data.maskedEmail);
            setShowLoginOtp(true);
            setLoginOtpResendCooldown(60);
          } else if (res.status === 429) {
            const infoRes = await fetch(`/api/product-requests/${requestNumberFromUrl}/email-info`);
            const infoData = await infoRes.json();
            if (infoRes.ok) {
              setLoginOtpMaskedEmail(infoData.maskedEmail);
              setShowLoginOtp(true);
              setLoginOtpResendCooldown(30);
            }
          } else {
            toast({ title: 'Error', description: data.message || 'Failed to send verification code', variant: 'destructive' });
          }
        } catch (err) {
          console.error('Error sending login OTP:', err);
        } finally {
          setLoginOtpSending(false);
        }
      };
      sendLoginOtp();
    }
  }, [requestNumberFromUrl, isAuthenticated, authLoading]);

  const handleSendOtp = async () => {
    if (!fullName || !workEmail) return;

    setCheckingEmail(true);
    setOtpError('');
    try {
      const checkRes = await fetch(`/api/product-requests/check-email/${encodeURIComponent(workEmail)}`);
      const checkData = await checkRes.json();

      if (checkData.hasActiveRequest) {
        setRequestNumber(checkData.requestNumber);
        setSubStep("submitted");
        setCurrentStep(4);
        toast({
          title: 'Existing request found',
          description: `You already have an active request (${checkData.requestNumber}). Redirecting to your request status.`,
        });
        return;
      }

      const res = await fetch('/api/product-requests/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: fullName, email: workEmail }),
      });
      const data = await res.json();

      if (res.ok) {
        setOtpSent(true);
        setOtpCode(['', '', '', '', '', '']);
        setResendCooldown(60);
        toast({ title: 'Code Sent', description: 'A verification code has been sent to your email.' });
      } else {
        toast({ title: 'Error', description: data.message || 'Failed to send code', variant: 'destructive' });
      }
    } catch (err) {
      console.error('Error sending OTP:', err);
      toast({ title: 'Error', description: 'Failed to send verification code', variant: 'destructive' });
    } finally {
      setCheckingEmail(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    if (value.length > 1) value = value.slice(-1);
    if (value && !/^\d$/.test(value)) return;

    const newOtp = [...otpCode];
    newOtp[index] = value;
    setOtpCode(newOtp);
    setOtpError('');

    if (value && index < 5) {
      const nextInput = document.getElementById(`otp-input-${index + 1}`);
      nextInput?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !otpCode[index] && index > 0) {
      const prevInput = document.getElementById(`otp-input-${index - 1}`);
      prevInput?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length === 6) {
      setOtpCode(pasted.split(''));
      const lastInput = document.getElementById('otp-input-5');
      lastInput?.focus();
    }
  };

  const handleVerifyOtp = async () => {
    const code = otpCode.join('');
    if (code.length !== 6) {
      setOtpError('Please enter the full 6-digit code');
      return;
    }

    setVerifyingOtp(true);
    setOtpError('');
    try {
      const res = await fetch('/api/product-requests/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: workEmail, otp: code }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        localStorage.setItem('authToken', data.token);
        localStorage.setItem('authUser', JSON.stringify(data.user));

        const verifiedWizardState = {
          currentStep: 1,
          subStep: "contact",
          fullName,
          workEmail,
          emailVerified: true,
          selectedCountry: selectedCountry ? { code: selectedCountry.code, name: selectedCountry.name, flag: selectedCountry.flag } : null,
          mobileNumber,
          companyName,
          createdUserId: data.user.id,
          currency,
        };
        localStorage.setItem(WIZARD_STORAGE_KEY, JSON.stringify(verifiedWizardState));

        window.location.reload();
      } else {
        setOtpError(data.message || 'Invalid code');
      }
    } catch (err) {
      console.error('Error verifying OTP:', err);
      setOtpError('Failed to verify code. Please try again.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleVerifyEmail = handleSendOtp;

  const handleLoginOtpChange = (index: number, value: string) => {
    if (value.length > 1) value = value.slice(-1);
    if (value && !/^\d$/.test(value)) return;

    const newOtp = [...loginOtpCode];
    newOtp[index] = value;
    setLoginOtpCode(newOtp);
    setLoginOtpError('');

    if (value && index < 5) {
      const nextInput = document.getElementById(`login-otp-input-${index + 1}`);
      nextInput?.focus();
    }
  };

  const handleLoginOtpKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !loginOtpCode[index] && index > 0) {
      const prevInput = document.getElementById(`login-otp-input-${index - 1}`);
      prevInput?.focus();
    }
  };

  const handleLoginOtpPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length === 6) {
      setLoginOtpCode(pasted.split(''));
      const lastInput = document.getElementById('login-otp-input-5');
      lastInput?.focus();
    }
  };

  const handleLoginOtpVerify = async () => {
    const code = loginOtpCode.join('');
    if (code.length !== 6) {
      setLoginOtpError('Please enter the full 6-digit code');
      return;
    }

    setLoginOtpVerifying(true);
    setLoginOtpError('');
    try {
      const res = await fetch('/api/product-requests/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: '', otp: code, requestNumber: loginOtpRequestNumber }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        localStorage.setItem('authToken', data.token);
        localStorage.setItem('authUser', JSON.stringify(data.user));
        window.location.reload();
      } else {
        setLoginOtpError(data.message || 'Invalid code');
      }
    } catch (err) {
      console.error('Error verifying login OTP:', err);
      setLoginOtpError('Failed to verify code. Please try again.');
    } finally {
      setLoginOtpVerifying(false);
    }
  };

  const handleLoginOtpResend = async () => {
    if (loginOtpResendCooldown > 0) return;
    setLoginOtpSending(true);
    try {
      const res = await fetch(`/api/product-requests/${loginOtpRequestNumber}/send-login-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setLoginOtpResendCooldown(60);
        setLoginOtpCode(['', '', '', '', '', '']);
        setLoginOtpError('');
        toast({ title: 'Code Sent', description: 'A new verification code has been sent.' });
      } else {
        toast({ title: 'Error', description: data.message || 'Failed to resend code', variant: 'destructive' });
      }
    } catch (err) {
      console.error('Error resending login OTP:', err);
    } finally {
      setLoginOtpSending(false);
    }
  };

  const handleContactContinue = () => {
    setSubStep("usage");
  };

  const handleUsageContinue = () => {
    setSubStep("category");
  };

  const handleCategoryContinue = () => {
    setSubStep("details");
  };

  const handleCategoryBack = () => {
    setSubStep("usage");
  };

  const handleDetailsContinue = () => {
    setSubStep("browse");
  };

  const handleDetailsBack = () => {
    setSubStep("category");
  };

  const handleBrowseContinue = () => {
    selectedProducts.forEach((id) => {
      if (!productQuantities[id])
        setProductQuantities((prev) => ({ ...prev, [id]: 1 }));
      if (!productDurations[id])
        setProductDurations((prev) => ({ ...prev, [id]: selectedDuration || "6 months" }));
    });
    setReviewSource("browse");
    setSubStep("review");
  };

  const handleBrowseBack = () => {
    setSubStep("details");
  };

  const handleReviewBack = () => {
    setSubStep(reviewSource);
  };

  const removeFromReview = (productId: number) => {
    setSelectedProducts((prev) => prev.filter((id) => id !== productId));
    setProductQuantities((prev) => {
      const n = { ...prev };
      delete n[productId];
      return n;
    });
    setProductDurations((prev) => {
      const n = { ...prev };
      delete n[productId];
      return n;
    });
  };

  const updateQuantity = (productId: number, delta: number) => {
    setProductQuantities((prev) => ({
      ...prev,
      [productId]: Math.max(1, (prev[productId] || 1) + delta),
    }));
  };

  const toggleProductSelection = (productId: number) => {
    setSelectedProducts((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId],
    );
  };

  const handleExactBack = () => {
    setSubStep("usage");
  };

  const updateExactItem = (
    id: number,
    field: keyof ExactItem,
    value: string | null,
  ) => {
    setExactItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
    );
  };

  const addExactItem = () => {
    setExactItems((prev) => [
      ...prev,
      {
        id: Date.now(),
        name: "",
        storage: null,
        condition: null,
        color: null,
        duration: null,
        notes: "",
      },
    ]);
  };

  const removeExactItem = (id: number) => {
    setExactItems((prev) =>
      prev.length > 1 ? prev.filter((item) => item.id !== id) : prev,
    );
  };

  const handleExactContinue = () => {
    setReviewSource("exact");
    setSubStep("review");
  };

  const handleRequestQuote = async () => {
    setIsSubmitting(true);
    try {
      const items = reviewSource === "browse"
        ? selectedProducts.map((productId) => {
            const product = mappedProducts.find((p: any) => p.id === productId);
            const rawProduct = (apiProducts || []).find((p: any) => p.id === productId);
            const dur = productDurations[productId] || selectedDuration || "6 months";
            const unitPrice = getProductPriceForDuration(productId, dur);
            const qty = productQuantities[productId] || 1;
            const variants = rawProduct?.variants || [];
            let bestVariant = variants[0];
            if (variants.length > 1 && (selectedColor || selectedStorage || selectedCondition)) {
              const scored = variants.map((v: any) => {
                let score = 0;
                if (selectedStorage && v.storage === selectedStorage) score += 3;
                if (selectedColor && v.color?.toLowerCase() === selectedColor.toLowerCase()) score += 2;
                if (selectedCondition && v.condition?.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') === selectedCondition) score += 1;
                return { v, score };
              });
              scored.sort((a: any, b: any) => b.score - a.score);
              if (scored[0].score > 0) bestVariant = scored[0].v;
            }
            return {
              productId: productId,
              productName: product?.name || 'Product',
              customProductName: null,
              quantity: qty,
              duration: parseInt(dur) || 6,
              unitPrice: unitPrice,
              totalPrice: unitPrice * qty,
              storage: bestVariant?.storage || null,
              color: bestVariant?.color || null,
              condition: bestVariant?.condition || null,
            };
          })
        : exactItems.filter(i => i.name.trim()).map((item) => ({
            productId: null,
            productName: item.name,
            customProductName: item.name,
            quantity: 1,
            duration: parseInt(item.duration || "12") || 12,
            unitPrice: 0,
            totalPrice: 0,
            storage: item.storage || null,
            color: item.color || null,
            condition: item.condition || null,
          }));

      const deviceType = selectedCategory || selectedUsage || 'General';
      const purpose = usageDescription || selectedUsage || 'Business use';

      const response = await fetch('/api/product-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: fullName,
          customerEmail: workEmail,
          customerMobile: `${selectedCountry.code}${mobileNumber}`,
          businessName: companyName,
          deviceType,
          purpose,
          items,
          customerNotes: additionalNotes || reviewNotes || '',
          currency,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setRequestNumber(data.requestNumber);
        submittedRef.current = true;
        mixpanel.track('Quote Request Submitted', {
          request_number: data.requestNumber,
          device_type: deviceType,
          purpose,
          item_count: items.length,
        });
        setSubStep("submitted");
        const postSubmitState = {
          currentStep: 4,
          subStep: "submitted",
          requestNumber: data.requestNumber,
          createdUserId,
          fullName,
          workEmail,
          emailVerified: true,
          mobileNumber,
          companyName,
          selectedCountry: selectedCountry ? { code: selectedCountry.code } : null,
        };
        localStorage.setItem(WIZARD_STORAGE_KEY, JSON.stringify(postSubmitState));
        toast({
          title: 'Request Submitted!',
          description: `Your request ${data.requestNumber} has been submitted.`,
        });
      } else {
        throw new Error(data.message || 'Failed to submit request');
      }
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to submit request. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyRequestId = () => {
    navigator.clipboard.writeText(requestNumber || '').catch(() => {});
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleDocUpload = async (docName: string) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.jpg,.jpeg,.png,.pdf';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) {
        toast({ title: 'Error', description: 'File size must be under 5MB', variant: 'destructive' });
        return;
      }
      setDocUploading(prev => ({ ...prev, [docName]: true }));

      const documentTypeMap: Record<string, string> = {
        'ID Front': 'id_card_front',
        'ID Back': 'id_card_back',
        'Bank Statement': 'bank_statement',
        'Trade License': 'trade_license',
        'Vat Certificate': 'vat_certificate',
      };

      const formDataToSend = new FormData();
      formDataToSend.append('file', file);

      let userId = createdUserId;
      if (!userId) {
        try {
          const registerResponse = await fetch('/api/auth/register-step1', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: fullName,
              businessName: companyName,
              email: workEmail,
              phoneNumber: `${selectedCountry.code}${mobileNumber}`,
              password: Math.random().toString(36).slice(-8),
            }),
          });
          const registerResult = await registerResponse.json();
          if (registerResponse.ok) {
            userId = registerResult.userId;
            setCreatedUserId(userId);
          }
        } catch (err) {
          console.error('Error creating user for doc upload:', err);
        }
      }

      if (!userId) {
        toast({ title: 'Error', description: 'Please complete your contact details first.', variant: 'destructive' });
        return;
      }

      formDataToSend.append('userId', userId.toString());
      formDataToSend.append('documentType', documentTypeMap[docName] || docName);

      const existingDoc = getExistingDoc(docName);
      if (existingDoc?.filePath) {
        formDataToSend.append('oldFileUrl', existingDoc.filePath);
      }

      try {
        const endpoint = (docName === 'ID Front' || docName === 'ID Back')
          ? '/api/auth/register-step2'
          : '/api/auth/register-step3';

        const response = await fetch(endpoint, {
          method: 'POST',
          body: formDataToSend,
        });

        if (response.ok) {
          setDocumentUploads((prev) => ({ ...prev, [docName]: file.name }));
          queryClient.invalidateQueries({ queryKey: ['/api/documents/user'] });
          toast({ title: 'Uploaded', description: `${docName} uploaded successfully.` });
        } else {
          throw new Error('Upload failed');
        }
      } catch (err) {
        toast({ title: 'Error', description: 'Failed to upload document.', variant: 'destructive' });
      } finally {
        setDocUploading(prev => ({ ...prev, [docName]: false }));
      }
    };
    input.click();
  };

  const removeDocUpload = (docName: string) => {
    setDocumentUploads((prev) => ({ ...prev, [docName]: null }));
  };

  const handleUsageBack = () => {
    setSubStep("contact");
  };

  const handleContactBack = () => {
    setCurrentStep(0);
    setEmailVerified(false);
  };

  const breadcrumbs = (() => {
    if (subStep === "contact") return ["Contact", "Device", "Products"];
    if (subStep === "usage") return ["Contact", "Usage", "Category", "Details"];
    if (subStep === "category")
      return ["Contact", "Usage", "Category", "Details"];
    if (subStep === "details")
      return ["Contact", "Usage", "Category", "Details"];
    if (subStep === "browse")
      return ["Contact", "Usage", "Category", "Details", "Browse"];
    if (subStep === "exact") return ["Contact", "Usage", "Specify", "Review"];
    if (subStep === "review")
      return ["Contact", "Usage", "Category", "Details", "Browse", "Review"];
    if (subStep === "submitted") return ["Submitted", "Documents"];
    if (subStep === "quoteReady") return ["Quote", "Review", "Checkout"];
    if (subStep === "reviewCheckout") return ["Review", "Checkout"];
    return [];
  })();

  const activeBreadcrumb = (() => {
    if (subStep === "contact") return "Contact";
    if (subStep === "usage") return "Usage";
    if (subStep === "category") return "Category";
    if (subStep === "details") return "Details";
    if (subStep === "browse") return "Browse";
    if (subStep === "exact") return "Specify";
    if (subStep === "review") return "Review";
    if (subStep === "submitted") return "Documents";
    if (subStep === "quoteReady") return "Review";
    if (subStep === "reviewCheckout") return "Checkout";
    return "";
  })();

  const getProductPriceForDuration = (productId: number, durationStr: string) => {
    const apiProduct = (apiProducts || []).find((p: any) => p.id === productId);
    if (!apiProduct) return 0;
    const variants = apiProduct.variants || [];
    let bestVariant = variants[0];
    if (variants.length > 1 && (selectedColor || selectedStorage || selectedCondition)) {
      const scored = variants.map((v: any) => {
        let score = 0;
        if (selectedStorage && v.storage === selectedStorage) score += 3;
        if (selectedColor && v.color?.toLowerCase() === selectedColor.toLowerCase()) score += 2;
        if (selectedCondition && v.condition?.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') === selectedCondition) score += 1;
        return { v, score };
      });
      scored.sort((a: any, b: any) => b.score - a.score);
      if (scored[0].score > 0) bestVariant = scored[0].v;
    }
    if (!bestVariant) return 0;
    const durationNum = parseInt(durationStr) || 6;
    const is24Month = durationNum === 24;
    const priceDuration = is24Month ? 12 : durationNum;
    const currencySuffix = currency === 'AED' ? 'AED' : currency === 'SAR' ? 'SAR' : '';
    const priceKey = `price${priceDuration}Months${currencySuffix}`;
    const fallbackKey = `price${priceDuration}Months`;
    let price = bestVariant[priceKey] ?? bestVariant[fallbackKey] ?? bestVariant.price6Months ?? 0;
    if (is24Month) price = Math.round(price * 0.95);
    return price;
  };

  const reviewProducts = mappedProducts.filter((p: any) =>
    selectedProducts.includes(p.id),
  );
  const totalUnits = reviewProducts.reduce(
    (sum: number, p: any) => sum + (productQuantities[p.id] || 1),
    0,
  );
  const estimatedTotal = reviewProducts.reduce(
    (sum: number, p: any) => {
      const dur = productDurations[p.id] || selectedDuration || "6 months";
      const priceForDur = getProductPriceForDuration(p.id, dur);
      return sum + priceForDur * (productQuantities[p.id] || 1);
    },
    0,
  );

  const uploadedDocCount =
    DOCUMENT_SLOTS.filter(d => d.required && (documentUploads[d.name] || getExistingDoc(d.name))).length;
  const totalDocCount = DOCUMENT_SLOTS.filter(d => d.required).length;

  const quoteItems = (() => {
    if (requestStatus?.items && (subStep === 'quoteReady' || subStep === 'reviewCheckout')) {
      return requestStatus.items.map((item: any) => ({
        name: item.customProductName || item.productName || 'Product',
        specs: '',
        image: item.imageUrl || '',
        qty: item.quantity || 1,
        duration: `${item.duration || 6} months`,
        price: item.unitPrice || 0,
        currency: requestStatus.request?.currency || currency,
      }));
    }
    return reviewSource === "browse"
      ? reviewProducts.map((p: any) => {
          const dur = productDurations[p.id] || selectedDuration || "6 months";
          return {
            name: p.name,
            specs: p.specs,
            image: p.image || '',
            qty: productQuantities[p.id] || 1,
            duration: dur,
            price: getProductPriceForDuration(p.id, dur),
            currency: p.currency,
          };
        })
      : exactItems
          .filter((i) => i.name.trim())
          .map((i) => ({
            name: i.name,
            specs: [i.storage, i.condition, i.color].filter(Boolean).join(", "),
            image: '',
            qty: 1,
            duration: i.duration || "12 months",
            price: 0,
            currency: currency,
          }));
  })();

  const quoteMonthlyTotal = quoteItems.reduce(
    (sum: number, item: any) => sum + item.price * item.qty,
    0,
  );
  const quoteSecurityDeposit = quoteMonthlyTotal;
  const quoteCurrency = quoteItems[0]?.currency || currency;

  if (showLoginOtp) {
    return (
      <MainLayout>
        <div className="min-h-screen bg-gradient-to-b from-gray-100 to-white relative overflow-hidden flex items-center justify-center px-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8 space-y-6">
            <div className="text-center">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-purple-100 flex items-center justify-center">
                <Mail className="w-8 h-8 text-purple-600" />
              </div>
              <h2 className="text-2xl font-bold text-gray-900">Verify your identity</h2>
              <p className="text-sm text-gray-500 mt-2">
                We sent a 6-digit code to <span className="font-semibold text-gray-700">{loginOtpMaskedEmail}</span> to access your request.
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-900 mb-3 text-center">
                Enter verification code
              </label>
              <div className="flex justify-center gap-2" onPaste={handleLoginOtpPaste}>
                {loginOtpCode.map((digit, index) => (
                  <input
                    key={index}
                    id={`login-otp-input-${index}`}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleLoginOtpChange(index, e.target.value)}
                    onKeyDown={(e) => handleLoginOtpKeyDown(index, e)}
                    className={`w-12 h-14 text-center text-xl font-bold border-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all ${
                      loginOtpError ? 'border-red-300 bg-red-50' : 'border-gray-200'
                    }`}
                    autoFocus={index === 0}
                  />
                ))}
              </div>
              {loginOtpError && (
                <p className="text-red-500 text-xs text-center mt-2">{loginOtpError}</p>
              )}
            </div>

            <button
              onClick={handleLoginOtpVerify}
              disabled={loginOtpCode.join('').length !== 6 || loginOtpVerifying}
              className="w-full py-3.5 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-semibold rounded-xl flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-purple-200"
            >
              {loginOtpVerifying ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Verifying...</>
              ) : (
                <>Verify & View Request <ArrowRight className="w-4 h-4" /></>
              )}
            </button>

            <div className="text-center">
              <button
                onClick={handleLoginOtpResend}
                disabled={loginOtpResendCooldown > 0 || loginOtpSending}
                className="text-sm text-purple-600 hover:text-purple-700 font-medium disabled:text-gray-400 disabled:cursor-not-allowed"
              >
                {loginOtpSending ? 'Sending...' : loginOtpResendCooldown > 0 ? `Resend in ${loginOtpResendCooldown}s` : 'Resend code'}
              </button>
            </div>
          </div>
        </div>
      </MainLayout>
    );
  }

  if (currentStep === 0) {
    return (
      <MainLayout>
        <div className="min-h-screen bg-gradient-to-b from-gray-100 to-white relative overflow-hidden">
          <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1440 1436" fill="none" preserveAspectRatio="xMidYMid slice" style={{ zIndex: 0 }}>
            <g opacity=".25">
              <g filter="url(#bgA)"><path fillRule="evenodd" clipRule="evenodd" d="M1106.97 521.309c56.1 10.883 122.4 21.106 145.49 73.381 23.43 53.04-8.58 112.759-42.5 159.78-28.75 39.838-73.95 59.268-122.2 68.484-50.28 9.602-105.159 14.786-144.898-17.471-41.714-33.86-58.853-90.101-53.485-143.56 5.118-50.972 37.136-94.311 80.162-122.116 40.841-26.395 89.691-27.759 137.431-18.498" fill="#13c3cd"/></g>
              <g filter="url(#bgB)"><path fillRule="evenodd" clipRule="evenodd" d="M1355.39 568.307c56.1 10.883 122.41 21.106 145.5 73.381 23.42 53.04-8.58 112.759-42.51 159.78-28.75 39.838-73.95 59.268-122.2 68.484-50.27 9.602-105.16 14.786-144.9-17.471-41.71-33.86-58.85-90.101-53.48-143.56 5.12-50.972 37.13-94.311 80.16-122.116 40.85-26.395 89.69-27.759 137.43-18.498" fill="#9f49e0"/></g>
              <g filter="url(#bgC)"><path fillRule="evenodd" clipRule="evenodd" d="M1186.56 764.819c56.1 10.882 122.4 21.105 145.49 73.38 23.43 53.041-8.58 112.76-42.51 159.781-28.74 39.84-73.94 59.27-122.2 68.48-50.27 9.61-105.15 14.79-144.89-17.47-41.716-33.86-58.855-90.099-53.487-143.557 5.118-50.972 37.137-94.311 80.167-122.116 40.84-26.395 89.68-27.759 137.43-18.498" fill="#5787d9"/></g>
            </g>
            <g opacity=".25">
              <g filter="url(#bgD)"><path fillRule="evenodd" clipRule="evenodd" d="M303.935 336.694c78.607 10.265 171.284 18.743 207.728 89.144 36.978 71.431-2.225 156.856-45.176 224.864-36.389 57.619-97.306 88.39-163.327 105.282-68.785 17.598-144.329 29.475-202.111-11.784-60.655-43.311-89.2-119.713-86.345-194.188 2.723-71.013 43.343-133.759 100.535-175.94 54.292-40.042 121.803-46.113 188.696-37.378" fill="#13c3cd"/></g>
              <g filter="url(#bgE)"><path fillRule="evenodd" clipRule="evenodd" d="M651.911 380.497c78.608 10.265 171.284 18.743 207.729 89.143 36.978 71.432-2.226 156.857-45.176 224.865-36.389 57.619-97.307 88.39-163.328 105.281-68.785 17.599-144.329 29.475-202.111-11.784-60.654-43.31-89.199-119.712-86.344-194.187 2.723-71.013 43.343-133.759 100.535-175.94 54.292-40.042 121.802-46.113 188.695-37.378" fill="#9f49e0"/></g>
              <g filter="url(#bgF)"><path fillRule="evenodd" clipRule="evenodd" d="M434.958 667.036c78.607 10.265 171.284 18.743 207.728 89.143 36.978 71.432-2.225 156.857-45.175 224.865-36.389 57.616-97.307 88.386-163.328 105.286-68.785 17.59-144.329 29.47-202.111-11.79-60.654-43.31-89.2-119.711-86.344-194.186 2.722-71.013 43.342-133.759 100.535-175.94 54.292-40.042 121.802-46.113 188.695-37.378" fill="#5787d9"/></g>
            </g>
            <defs>
              <filter id="bgA" x="648.211" y="275.898" width="852.491" height="794.578" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB"><feFlood floodOpacity="0" result="BackgroundImageFix"/><feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape"/><feGaussianBlur stdDeviation="120.105" result="effect1_foregroundBlur"/></filter>
              <filter id="bgB" x="896.633" y="322.896" width="852.491" height="794.578" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB"><feFlood floodOpacity="0" result="BackgroundImageFix"/><feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape"/><feGaussianBlur stdDeviation="120.105" result="effect1_foregroundBlur"/></filter>
              <filter id="bgC" x="727.797" y="519.408" width="852.491" height="794.578" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB"><feFlood floodOpacity="0" result="BackgroundImageFix"/><feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape"/><feGaussianBlur stdDeviation="120.105" result="effect1_foregroundBlur"/></filter>
              <filter id="bgD" x="-318.708" y=".001" width="1178.32" height="1105.38" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB"><feFlood floodOpacity="0" result="BackgroundImageFix"/><feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape"/><feGaussianBlur stdDeviation="166.609" result="effect1_foregroundBlur"/></filter>
              <filter id="bgE" x="29.268" y="43.804" width="1178.32" height="1105.38" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB"><feFlood floodOpacity="0" result="BackgroundImageFix"/><feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape"/><feGaussianBlur stdDeviation="166.609" result="effect1_foregroundBlur"/></filter>
              <filter id="bgF" x="-187.685" y="330.343" width="1178.32" height="1105.38" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB"><feFlood floodOpacity="0" result="BackgroundImageFix"/><feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape"/><feGaussianBlur stdDeviation="166.609" result="effect1_foregroundBlur"/></filter>
            </defs>
          </svg>
          <svg className="absolute inset-0 w-full h-cover pointer-events-none" viewBox="0 60 1410 1155" fill="none" preserveAspectRatio="xMidYMid slice" style={{ zIndex: 0 }}>
            <path d="M9.608 968.089s461.335-319.355 807.37-126.305c286.562 159.866 379.072-110.713 402.402-208.448 9.01-37.746 49.05-115.076 78.74-143.882 58.68-56.926 265.35-138.157 441.36 90.263" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M.898 955.177s461.335-319.355 807.369-126.306C1094.83 988.74 1187.34 718.159 1210.67 620.424c9.01-37.746 49.05-115.076 78.74-143.882 58.67-56.926 265.35-138.158 441.36 90.263" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-7.807 942.255S453.528 622.9 799.562 815.95c286.558 159.869 379.068-110.713 402.408-208.448 9.01-37.746 49.04-115.076 78.73-143.882 58.68-56.926 265.35-138.157 441.36 90.263" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-16.514 929.339s461.335-319.355 807.369-126.305c286.565 159.869 379.065-110.713 402.405-208.448 9.01-37.746 49.05-115.076 78.74-143.882 58.67-56.926 265.34-138.157 441.36 90.263" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-25.224 916.427s461.335-319.355 807.369-126.306C1068.71 949.99 1161.21 679.409 1184.55 581.674c9.01-37.746 49.05-115.076 78.74-143.882 58.67-56.926 265.34-138.158 441.36 90.263" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-33.929 903.507S427.406 584.152 773.44 777.202c286.56 159.869 379.07-110.713 402.4-208.448 9.02-37.746 49.05-115.076 78.74-143.882 58.68-56.926 265.35-138.157 441.36 90.263" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-42.639 890.597S418.696 571.242 764.73 764.291c286.56 159.869 379.07-110.712 402.4-208.447 9.02-37.746 49.05-115.076 78.74-143.883 58.68-56.926 265.35-138.157 441.36 90.264" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-51.345 877.679s461.334-319.355 807.369-126.306c286.556 159.869 379.066-110.712 402.406-208.447 9.01-37.746 49.05-115.076 78.74-143.882 58.67-56.927 265.34-138.158 441.36 90.263" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-60.052 864.759s461.334-319.355 807.369-126.305c286.563 159.868 379.073-110.713 402.403-208.448 9.01-37.746 49.05-115.076 78.74-143.882 58.67-56.926 265.35-138.158 441.36 90.263" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-68.763 851.845S392.572 532.49 738.606 725.539c286.564 159.869 379.074-110.712 402.404-208.447 9.01-37.746 49.05-115.076 78.74-143.882 58.67-56.927 265.34-138.158 441.36 90.263" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-77.47 838.925S383.865 519.57 729.9 712.62c286.56 159.868 379.07-110.713 402.4-208.448 9.02-37.746 49.05-115.076 78.74-143.882 58.68-56.926 265.35-138.158 441.36 90.263" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-86.177 826.013s461.334-319.355 807.369-126.306C1007.75 859.576 1100.26 588.995 1123.6 491.26c9.01-37.746 49.04-115.076 78.73-143.883 58.68-56.926 265.35-138.157 441.36 90.264" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-94.884 813.095S366.45 493.74 712.485 686.789c286.56 159.869 379.065-110.712 402.405-208.447 9.01-37.746 49.05-115.076 78.74-143.882 58.67-56.927 265.34-138.158 441.36 90.263" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-103.595 800.183s461.335-319.355 807.37-126.306c286.56 159.869 379.065-110.712 402.405-208.447 9.01-37.746 49.05-115.076 78.74-143.883 58.67-56.926 265.34-138.157 441.36 90.264" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-112.299 787.263S349.035 467.908 695.07 660.957c286.56 159.869 379.07-110.712 402.4-208.447 9.02-37.746 49.05-115.076 78.74-143.882 58.68-56.927 265.35-138.158 441.36 90.263" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-121.009 774.343s461.335-319.355 807.37-126.305c286.56 159.868 379.069-110.713 402.409-208.448 9.01-37.746 49.04-115.076 78.73-143.882 58.68-56.926 265.35-138.158 441.36 90.263" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-129.716 761.433s461.334-319.355 807.369-126.306c286.56 159.869 379.067-110.712 402.407-208.447 9.01-37.746 49.04-115.076 78.74-143.883 58.67-56.926 265.34-138.157 441.36 90.264" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-138.423 748.513s461.334-319.355 807.369-126.306c286.56 159.869 379.074-110.712 402.404-208.447 9.01-37.746 49.05-115.076 78.74-143.883 58.67-56.926 265.34-138.157 441.36 90.264" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-147.133 735.601s461.334-319.355 807.369-126.306c286.56 159.869 379.074-110.712 402.404-208.447 9.01-37.746 49.05-115.076 78.74-143.883 58.67-56.926 265.34-138.157 441.36 90.264" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-155.84 722.683s461.334-319.355 807.369-126.306C938.089 756.246 1030.6 485.665 1053.93 387.93c9.02-37.746 49.05-115.076 78.74-143.883 58.68-56.926 265.35-138.157 441.36 90.264" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-164.548 709.771s461.335-319.355 807.369-126.306c286.56 159.869 379.069-110.712 402.409-208.447 9.01-37.747 49.04-115.076 78.73-143.883 58.68-56.926 265.35-138.157 441.36 90.264" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
            <path d="M-173.255 696.851s461.334-319.355 807.369-126.306c286.56 159.869 379.066-110.712 402.406-208.447 9.01-37.747 49.05-115.076 78.74-143.883 58.67-56.926 265.34-138.157 441.36 90.264" stroke="#a940e3" strokeOpacity=".25" strokeWidth=".662" strokeMiterlimit="10"/>
          </svg>
          <div className="relative">
            <div className="relative h-[420px] overflow-hidden">
              <img
                src="/assets/laptop-typing-hero.webp"
                alt="Business devices"
                className="object-cover"
              loading="lazy"
              />
              <div className="absolute inset-0 bg-black/40" />
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <div className="w-24 h-24 mx-auto mb-6 rounded-full flex items-center justify-center">
                    <div className="w-24 h-24 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center mb-6">
                     <img src="/assets/fev.webp" alt="Revent Logo" className="p-2" loading="lazy" />
                    </div>
                  </div>
                  <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold text-white tracking-tight">
                    Get devices for your business in 48 hours.
                  </h1>
                </div>
              </div>
            </div>

            <div className="relative -mt-20 z-10 flex justify-center px-4">
              <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl p-8">
                <div className="space-y-5">
                  <div>
                    <label className="block text-sm font-semibold text-gray-900 mb-2">
                      Full name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="John Smith"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-4 py-3 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-900 mb-2">
                      Work email <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="email"
                        placeholder="john@company.com"
                        value={workEmail}
                        onChange={(e) => {
                          setWorkEmail(e.target.value);
                          setEmailVerified(false);
                        }}
                        className={`w-full px-4 py-3 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all ${emailVerified ? 'pr-28' : ''}`}
                      />
                      {emailVerified && (
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 bg-green-50 text-green-600 text-xs font-medium px-3 py-1 rounded-full border border-green-200">
                          <Check className="w-3 h-3" /> Verified
                        </span>
                      )}
                    </div>
                  </div>

                  {isAuthenticated && emailVerified ? (
                    <button
                      onClick={() => setCurrentStep(1)}
                      disabled={!fullName || !workEmail}
                      className="w-full py-3.5 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-semibold rounded-xl flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-purple-200"
                    >
                      Continue <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : !otpSent ? (
                    <>
                      <button
                        onClick={handleVerifyEmail}
                        disabled={!fullName || !workEmail || checkingEmail}
                        className="w-full py-3.5 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-semibold rounded-xl flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-purple-200"
                      >
                        {checkingEmail ? (
                          <><Loader2 className="w-4 h-4 animate-spin" /> Sending code...</>
                        ) : (
                          <>Verify Email & Continue <ArrowRight className="w-4 h-4" /></>
                        )}
                      </button>
                      <p className="text-center text-sm text-gray-400">
                        Takes under a minute
                      </p>
                    </>
                  ) : (
                    <div className="space-y-4">
                      <div className="bg-purple-50 border border-purple-100 rounded-xl p-4">
                        <p className="text-sm text-gray-700">
                          We sent a 6-digit code to <span className="font-semibold">{workEmail}</span>
                        </p>
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-gray-900 mb-3 text-center">
                          Enter verification code
                        </label>
                        <div className="flex justify-center gap-2" onPaste={handleOtpPaste}>
                          {otpCode.map((digit, index) => (
                            <input
                              key={index}
                              id={`otp-input-${index}`}
                              type="text"
                              inputMode="numeric"
                              maxLength={1}
                              value={digit}
                              onChange={(e) => handleOtpChange(index, e.target.value)}
                              onKeyDown={(e) => handleOtpKeyDown(index, e)}
                              className={`w-12 h-14 text-center text-xl font-bold border-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all ${
                                otpError ? 'border-red-300 bg-red-50' : 'border-gray-200'
                              }`}
                              autoFocus={index === 0}
                            />
                          ))}
                        </div>
                        {otpError && (
                          <p className="text-red-500 text-xs text-center mt-2">{otpError}</p>
                        )}
                      </div>

                      <button
                        onClick={handleVerifyOtp}
                        disabled={otpCode.join('').length !== 6 || verifyingOtp}
                        className="w-full py-3.5 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-semibold rounded-xl flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-purple-200"
                      >
                        {verifyingOtp ? (
                          <><Loader2 className="w-4 h-4 animate-spin" /> Verifying...</>
                        ) : (
                          <>Verify & Continue <ArrowRight className="w-4 h-4" /></>
                        )}
                      </button>

                      <div className="flex items-center justify-between text-sm">
                        <button
                          onClick={() => { setOtpSent(false); setOtpCode(['', '', '', '', '', '']); setOtpError(''); }}
                          className="text-purple-600 hover:text-purple-700 font-medium"
                        >
                          Change email
                        </button>
                        <button
                          onClick={handleSendOtp}
                          disabled={resendCooldown > 0 || checkingEmail}
                          className="text-purple-600 hover:text-purple-700 font-medium disabled:text-gray-400 disabled:cursor-not-allowed"
                        >
                          {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-8 pb-6">
              <div className="flex items-center justify-center gap-2 text-sm text-purple-600">
                <span>
                  Delivery within 48 hours (after approval & checkout)
                </span>
                <Info className="w-4 h-4 text-purple-400" />
              </div>
            </div>


            <div className="py-16">
              <div className="max-w-5xl mx-auto px-4 text-center">
                <h2 className="text-3xl font-bold text-gray-900 mb-2">
                  Why choose us?
                </h2>
                <p className="text-gray-500 text-sm max-w-lg mx-auto mb-12">
                  Everything you need to get your team equipped quickly, securely,
                  and hassle-free.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
                  {[
                    {
                      title: "48-hour delivery",
                      desc: "Devices are delivered within 48 hours after approval and checkout, so your team stays productive without delays.",
                      img: "/assets/48h.svg",
                    },
                    {
                      title: "Request in minutes",
                      desc: "Share your requirement, and we prepare a tailored quote based on your needs—no back-and-forth.",
                      img: "/assets/calman.svg",
                    },
                    {
                      title: "Clear next steps",
                      desc: "Track exactly where you are in the process, from request to approval, so you always know what's coming next.",
                      img: "/assets/clear-steps.svg",
                    },
                    {
                      title: "Upload documents",
                      desc: "Complete verification while we prepare your quote to avoid delays later. Simple, optional, and secure.",
                      img: "/assets/data-policy.svg",
                    },
                  ].map((feature) => (
                    <div
                      key={feature.title}
                      className="flex flex-col items-center text-center px-2"
                    >
                      <div className="w-32 h-32 mb-4 bg-purple-50 rounded-2xl flex items-center justify-center">
                        <img src={feature.img} alt={feature.title} className="w-32 h-32" />
                      </div>
                      <h3 className="font-bold text-gray-900 text-sm mb-2">
                        {feature.title}
                      </h3>
                      <p className="text-xs text-gray-500 leading-relaxed">
                        {feature.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="py-16">
          <div className="max-w-3xl mx-auto px-4">
            <h2 className="text-3xl font-bold text-gray-900 text-center mb-2">
              Frequently Asked Questions
            </h2>
            <p className="text-gray-500 text-sm text-center max-w-lg mx-auto mb-8">
              Find answers to common questions about our device rental service,
              billing, and support.
            </p>

            <div className="flex justify-center gap-2 mb-8">
              {["General", "Billing", "Support", "Product"].map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setFaqCategory(cat);
                    setOpenFaqIndex(null);
                  }}
                  className={`px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
                    faqCategory === cat
                      ? "bg-purple-600 text-white"
                      : "bg-white text-gray-600 border border-gray-200 hover:border-purple-300"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              {(() => {
                const faqs: Record<string, { q: string; a: string }[]> = {
                  General: [
                    {
                      q: "How does the device rental process work?",
                      a: "Simply submit your device requirements through our request form, and we'll prepare a tailored quote within hours. Once approved and documents are verified, devices are delivered to your office within 48 hours.",
                    },
                    {
                      q: "What is the minimum rental period?",
                      a: "Our minimum rental period is 3 months. We offer flexible plans of 3, 6, and 12 months, with longer terms offering better monthly rates.",
                    },
                    {
                      q: "Do I need to submit documents to rent devices?",
                      a: "Yes, we require basic business verification documents such as a trade license, Emirates ID, and a recent bank statement. You can upload these during the request process or after submitting your request.",
                    },
                    {
                      q: "Can I rent devices for my entire team?",
                      a: "Absolutely. You can request multiple devices in a single order. We support bulk rentals for teams of any size with dedicated account management for larger orders.",
                    },
                  ],
                  Billing: [
                    {
                      q: "What payment methods do you accept?",
                      a: "We accept credit and debit cards (Visa, Mastercard), bank transfers, and cash on delivery. Card payments are processed securely through Stripe with 3D Secure authentication.",
                    },
                    {
                      q: "How does monthly billing work?",
                      a: "You are billed monthly on the same date your rental started. Invoices are generated automatically and sent to your email. You can view and download all invoices from your dashboard.",
                    },
                    {
                      q: "Are there any upfront costs or deposits?",
                      a: "There are no hidden fees. Your first monthly payment is collected at checkout. No security deposits are required for verified business accounts.",
                    },
                    {
                      q: "Can I change my billing cycle or plan?",
                      a: "Yes, you can modify your plan by contacting our support team. Plan changes take effect from the next billing period. Early termination fees may apply depending on your agreement.",
                    },
                  ],
                  Support: [
                    {
                      q: "What happens if my rented device has an issue?",
                      a: "Contact our support team and we'll arrange a replacement or repair within 24 hours. All devices are covered under our standard maintenance agreement during the rental period.",
                    },
                    {
                      q: "How do I contact support?",
                      a: "You can reach us via email at support@revent.ae, by phone at +971 4 XXX XXXX, or through the support ticket system in your account dashboard. We respond within 2 hours during business hours.",
                    },
                    {
                      q: "What are your support hours?",
                      a: "Our support team is available Sunday through Thursday, 9 AM to 6 PM GST. Emergency device replacement requests are handled within 24 hours, including weekends.",
                    },
                    {
                      q: "Do you offer on-site support?",
                      a: "Yes, we provide on-site setup and support for orders of 10 or more devices within the UAE. For smaller orders, we offer remote setup assistance via video call.",
                    },
                  ],
                  Product: [
                    {
                      q: "What devices are available for rent?",
                      a: "We offer a wide range of devices including MacBooks, Windows laptops, iMacs, desktop workstations, monitors, iPhones, iPads, and accessories from Apple, Dell, HP, Lenovo, and Samsung.",
                    },
                    {
                      q: "Can I choose the device specifications?",
                      a: "Yes, you can specify your preferred storage, RAM, condition (new or refurbished), color, and rental duration for each device. We'll match your requirements or suggest the closest available option.",
                    },
                    {
                      q: "Can I extend or shorten my rental period?",
                      a: "You can extend your rental at any time — just let us know before your current term ends. Shortening a rental early may incur an early termination fee depending on how much time remains.",
                    },
                    {
                      q: "What condition are the devices in?",
                      a: "We offer both brand-new and certified refurbished devices. Refurbished devices go through rigorous quality checks and come with the same support coverage as new devices, at a lower monthly rate.",
                    },
                  ],
                };
                const items = faqs[faqCategory] || [];
                return items.map((faq, idx) => (
                  <div
                    key={idx}
                    className="bg-white rounded-xl border border-gray-200 overflow-hidden"
                  >
                    <button
                      onClick={() =>
                        setOpenFaqIndex(openFaqIndex === idx ? null : idx)
                      }
                      className="w-full flex items-center justify-between px-5 py-4 text-left"
                    >
                      <span className="text-sm font-medium text-gray-900">
                        {faq.q}
                      </span>
                      <span className="text-gray-400 flex-shrink-0 ml-4">
                        {openFaqIndex === idx ? (
                          <X className="w-4 h-4" />
                        ) : (
                          <Plus className="w-4 h-4" />
                        )}
                      </span>
                    </button>
                    {openFaqIndex === idx && (
                      <div className="px-5 pb-4 -mt-1">
                        <p className="text-sm text-gray-500 leading-relaxed">
                          {faq.a}
                        </p>
                      </div>
                    )}
                  </div>
                ));
              })()}
            </div>
          </div>
        </div>
      </MainLayout>
    );
  }

  if (requestNumberFromUrl && (authLoading || (!isAuthenticated && !showLoginOtp))) {
    return (
      <MainLayout>
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="text-center">
            <Loader2 className="w-10 h-10 animate-spin text-purple-600 mx-auto mb-4" />
            <p className="text-gray-600 text-sm">Loading your request...</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="min-h-screen bg-gray-50">
        <div className="border-b bg-white">
          <div className="max-w-5xl mx-auto px-4 py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-0">
                {STEPS.map((step, index) => (
                  <div key={step.number} className="flex items-center">
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold border-2 transition-all ${
                          completedMainSteps.includes(step.number)
                            ? "bg-purple-600 border-purple-600 text-white"
                            : step.number === activeStepNumber
                              ? "border-purple-600 text-purple-600 bg-white"
                              : "border-gray-300 text-gray-400 bg-white"
                        }`}
                      >
                        {completedMainSteps.includes(step.number) ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          step.number
                        )}
                      </div>
                      <span
                        className={`text-sm hidden sm:inline ${
                          completedMainSteps.includes(step.number) ||
                          step.number === activeStepNumber
                            ? "text-gray-900 font-medium"
                            : "text-gray-400"
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                    {index < STEPS.length - 1 && (
                      <div className="w-8 md:w-12 h-px bg-gray-300 mx-2" />
                    )}
                  </div>
                ))}
              </div>
              <span className="text-sm text-gray-500 hidden sm:inline">
                Step {activeStepNumber} of 5
              </span>
            </div>
            <div className="mt-3 h-1.5 bg-gray-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-purple-600 to-blue-500 rounded-full transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        <div className="max-w-5xl mx-auto px-4 py-3">
          <div className="flex items-center gap-2 text-sm">
            {breadcrumbs.map((crumb, index) => (
              <div key={crumb} className="flex items-center gap-2">
                {index > 0 && <span className="text-gray-400">{">"}</span>}
                <span
                  className={
                    crumb === activeBreadcrumb
                      ? "text-gray-900 font-medium"
                      : crumb === breadcrumbs[0] &&
                          completedMainSteps.includes(1)
                        ? "text-purple-600"
                        : "text-gray-400"
                  }
                >
                  {crumb}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="max-w-5xl mx-auto px-4 pb-12">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2">
              {subStep === "contact" && (
                <div className="bg-white rounded-2xl border border-gray-200 p-8">
                  <span className="text-purple-600 text-sm font-semibold">
                    Contact details
                  </span>
                  <h2 className="text-2xl font-bold text-gray-900 mt-1 mb-6">
                    Complete your contact information
                  </h2>

                  <div className="space-y-5">
                    <div>
                      <label className="block text-sm font-semibold text-gray-900 mb-2">
                        Mobile number <span className="text-purple-500">*</span>
                      </label>
                      <div className="flex gap-2 mb-3">
                        {COUNTRY_CODES.map((country) => (
                          <button
                            key={country.label}
                            onClick={() => setSelectedCountry(country)}
                            className={`px-4 py-2 rounded-full text-sm font-medium border transition-all ${
                              selectedCountry.label === country.label
                                ? "bg-purple-600 text-white border-purple-600"
                                : "bg-white text-gray-700 border-gray-300 hover:border-gray-400"
                            }`}
                          >
                            {country.label} {country.code && country.code}
                          </button>
                        ))}
                      </div>
                        <input
                          type="tel"
                          inputMode="numeric"
                          placeholder="50 123 4567"
                          value={mobileNumber}
                          onChange={(e) => setMobileNumber(e.target.value.replace(/[^0-9]/g, ''))}
                        className="w-full px-4 py-3 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-gray-900 mb-2">
                        Company name
                      </label>
                      <input
                        type="text"
                        placeholder="Acme Inc. (optional)"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        className="w-full px-4 py-3 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                      />
                    </div>

                    <button
                      onClick={handleContactContinue}
                      disabled={!mobileNumber || !companyName}
                      className="w-full py-3.5 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-semibold rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-purple-200"
                    >
                      Verify & Continue
                    </button>
                  </div>
                </div>
              )}

              {subStep === "usage" && (
                <div className="bg-white rounded-2xl border border-gray-200 p-8">
                  <h2 className="text-2xl font-bold text-gray-900 mb-1">
                    How will your team use these devices?
                  </h2>
                  <p className="text-purple-600 text-sm mb-6">
                    This helps us recommend the right equipment for your needs.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                    {USAGE_OPTIONS.map((option) => {
                      const Icon = option.icon;
                      return (
                        <button
                          key={option.id}
                          onClick={() => setSelectedUsage(option.id)}
                          className={`flex items-start gap-4 p-5 rounded-xl border-2 text-left transition-all hover:shadow-md ${
                            selectedUsage === option.id
                              ? "border-purple-500 bg-purple-50 shadow-md"
                              : "border-gray-200 bg-white hover:border-gray-300"
                          }`}
                        >
                          <div
                            className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
                              selectedUsage === option.id
                                ? "bg-purple-100 text-purple-600"
                                : "bg-gray-100 text-gray-500"
                            }`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="font-semibold text-gray-900">
                              {option.title}
                            </p>
                            <p className="text-sm text-gray-500 mt-0.5">
                              {option.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {selectedUsage === 'other' && (
                    <div className="mb-6">
                      <input
                        type="text"
                        placeholder="Describe how your team will use these devices"
                        value={usageDescription}
                        onChange={(e) => setUsageDescription(e.target.value)}
                        className="w-full px-4 py-3 border border-gray-200 rounded-xl ..."
                      />
                    </div>
                  )}

                  <div className="flex gap-3">
                    <button
                      onClick={handleUsageBack}
                      className="px-6 py-3 border-2 border-purple-200 text-purple-600 font-semibold rounded-xl hover:bg-purple-50 transition-all flex items-center gap-2"
                    >
                      <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button
                      onClick={handleUsageContinue}
                      disabled={!selectedUsage}
                      className="flex-1 py-3 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-semibold rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-purple-200"
                    >
                      Continue
                    </button>
                  </div>

                  <div className="border-t border-gray-200 mt-6 pt-6">
                    <button
                      onClick={() => setSubStep("exact")}
                      className="w-full py-3.5 rounded-xl font-semibold text-purple-600 bg-gradient-to-r from-purple-50 to-blue-50 border-2 border-purple-200 hover:from-purple-100 hover:to-blue-100 transition-all flex items-center justify-center gap-2"
                    >
                      <span className="text-lg">&#10024;</span> I know exactly
                      what I need
                    </button>
                    <p className="text-center text-sm text-gray-400 mt-2">
                      Specify your requirements directly
                    </p>
                  </div>
                </div>
              )}

              {subStep === "category" && (
                <div className="bg-white rounded-2xl border border-gray-200 p-8">
                  <h2 className="text-2xl font-bold text-gray-900 mb-1">
                    How will your team use these devices?
                  </h2>
                  <p className="text-purple-600 text-sm mb-6">
                    This helps us recommend the right equipment for your needs.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                    {(bundleCategories || CATEGORY_FALLBACK).map((option: any) => {
                      const catName = option.name;
                      const catId = option.name;
                      const Icon = CATEGORY_ICON_MAP[catName] || HelpCircle;
                      return (
                        <button
                          key={catId}
                          onClick={() => setSelectedCategory(catId)}
                          className={`flex flex-col items-center justify-center p-6 rounded-xl border-2 text-center transition-all hover:shadow-md ${
                            selectedCategory === catId
                              ? "border-purple-500 bg-purple-50 shadow-md"
                              : "border-gray-200 bg-white hover:border-gray-300"
                          }`}
                        >
                          <div
                            className={`w-12 h-12 rounded-lg flex items-center justify-center mb-3 ${
                              selectedCategory === catId
                                ? "bg-purple-100 text-purple-600"
                                : "bg-gray-100 text-gray-500"
                            }`}
                          >
                            <Icon className="w-6 h-6" />
                          </div>
                          <p className="font-semibold text-gray-900">
                            {catName}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-3">
                    <button
                      onClick={handleCategoryBack}
                      className="px-6 py-3 border-2 border-purple-200 text-purple-600 font-semibold rounded-xl hover:bg-purple-50 transition-all flex items-center gap-2"
                    >
                      <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button
                      onClick={handleCategoryContinue}
                      disabled={!selectedCategory}
                      className="flex-1 py-3 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-semibold rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-purple-200"
                    >
                      Continue
                    </button>
                  </div>
                </div>
              )}

              {subStep === "details" && (
                <div className="bg-white rounded-2xl border border-gray-200 p-8">
                  <h2 className="text-2xl font-bold text-gray-900 mb-1">
                    Any specific preferences?
                  </h2>
                  <p className="text-purple-600 text-sm mb-6">
                    These help us show you the most relevant options.
                  </p>
                  <div className="border-t border-gray-100 mb-6" />

                  <div className="space-y-7">
                    <div>
                      <h3 className="font-semibold text-gray-900 mb-3">
                        Color
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {variantOptions.colors.map((option) => (
                          <button
                            key={option}
                            onClick={() => setSelectedColor(option)}
                            className={`px-5 py-2.5 rounded-full text-sm font-medium border transition-all ${
                              selectedColor === option
                                ? "bg-gradient-to-r from-purple-600 to-blue-600 text-white border-transparent shadow-md"
                                : "bg-white text-gray-700 border-gray-300 hover:border-gray-400"
                            }`}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h3 className="font-semibold text-gray-900 mb-3">
                        Storage
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {variantOptions.storages.map((option) => (
                          <button
                            key={option}
                            onClick={() => setSelectedStorage(option)}
                            className={`px-5 py-2.5 rounded-full text-sm font-medium border transition-all ${
                              selectedStorage === option
                                ? "bg-gradient-to-r from-purple-600 to-blue-600 text-white border-transparent shadow-md"
                                : "bg-white text-gray-700 border-gray-300 hover:border-gray-400"
                            }`}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h3 className="font-semibold text-gray-900 mb-3">
                        Condition
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {variantOptions.conditions.map((option) => (
                          <button
                            key={option}
                            onClick={() => setSelectedCondition(option)}
                            className={`px-5 py-2.5 rounded-full text-sm font-medium border transition-all ${
                              selectedCondition === option
                                ? "bg-gradient-to-r from-purple-600 to-blue-600 text-white border-transparent shadow-md"
                                : "bg-white text-gray-700 border-gray-300 hover:border-gray-400"
                            }`}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h3 className="font-semibold text-gray-900 mb-3">
                        Rental Duration
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {DURATION_OPTIONS.map((option) => (
                          <button
                            key={option}
                            onClick={() => setSelectedDuration(option)}
                            className={`px-5 py-2.5 rounded-full text-sm font-medium border transition-all ${
                              selectedDuration === option
                                ? "bg-gradient-to-r from-purple-600 to-blue-600 text-white border-transparent shadow-md"
                                : "bg-white text-gray-700 border-gray-300 hover:border-gray-400"
                            }`}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h3 className="font-semibold text-gray-900 mb-3">
                        Anything else we should know?
                      </h3>
                      <textarea
                        placeholder="I want the best configuration"
                        value={additionalNotes}
                        onChange={(e) => setAdditionalNotes(e.target.value)}
                        rows={3}
                        className="w-full px-4 py-3 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none"
                      />
                      <p className="text-xs text-gray-400 mt-1">
                        Optional - specific models, quantities, or requirements
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3 mt-8">
                    <button
                      onClick={handleDetailsBack}
                      className="px-6 py-3 border-2 border-purple-200 text-purple-600 font-semibold rounded-xl hover:bg-purple-50 transition-all flex items-center gap-2"
                    >
                      <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button
                      onClick={handleDetailsContinue}
                      disabled={!selectedDuration}
                      className="flex-1 py-3 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-semibold rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-purple-200"
                    >
                      Browse Devices
                    </button>
                  </div>
                </div>
              )}

              {subStep === "browse" && (
                <div className="bg-white rounded-2xl border border-gray-200 p-8">
                  <h2 className="text-2xl font-bold text-gray-900 mb-1">
                    Browse available devices
                  </h2>
                  <p className="text-gray-500 text-sm mb-6">
                    Add devices to your selection, then review and configure
                    quantities.
                  </p>

                  <div className="flex flex-wrap gap-2 mb-6">
                    {browseCategories.map(
                      (filter) => (
                        <button
                          key={filter}
                          onClick={() => setBrowseFilter(filter)}
                          className={`px-5 py-2.5 rounded-full text-sm font-medium border transition-all ${
                            browseFilter === filter
                              ? "bg-gray-900 text-white border-gray-900"
                              : "bg-white text-gray-700 border-gray-300 hover:border-gray-400"
                          }`}
                        >
                          {filter}
                        </button>
                      ),
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                    {filteredProducts.map((product) => {
                      const isSelected = selectedProducts.includes(product.id);
                      const isExpanded = expandedProduct === product.id;
                      return (
                        <div
                          key={product.id}
                          className={`rounded-xl border-2 overflow-hidden transition-all ${
                            isSelected
                              ? "border-purple-500 shadow-md"
                              : "border-gray-200 hover:border-gray-300"
                          }`}
                        >
                          <div className="aspect-[16/10] bg-gradient-to-br from-purple-50 to-blue-50 relative overflow-hidden">
                            <img
                              src={product.image}
                              alt={product.name}
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute top-2 left-2 bg-white/90 backdrop-blur-sm text-xs font-medium text-gray-600 px-2 py-1 rounded-md">
                              {product.category}
                            </span>
                          </div>
                          <div className="p-4">
                            <h3 className="font-semibold text-gray-900">
                              {product.name}
                            </h3>
                            <p className="text-xs text-gray-500 mt-0.5">
                              {product.specs}
                            </p>
                            <p className="text-sm mt-2">
                              <span className="text-purple-600 font-medium">
                                {selectedDuration ? '' : 'From: '}
                              </span>
                              <span className="text-purple-600 font-bold">
                                {product.currency} {product.price}
                              </span>
                              <span className="text-gray-400 text-xs">
                                {" "}
                                / month{selectedDuration ? ` (${selectedDuration})` : ''}
                              </span>
                            </p>

                            {isExpanded && (
                              <div className="mt-3 pt-3 border-t border-gray-100">
                                <p className="text-xs text-gray-600 mb-1">
                                  <span className="font-medium">
                                    Full Specs:
                                  </span>
                                </p>
                                <p className="text-xs text-gray-500 leading-relaxed">
                                  {product.fullSpecs}
                                </p>
                                {product.inStock && (
                                  <span className="inline-block mt-2 text-xs font-medium text-green-700 bg-green-50 px-3 py-1 rounded-full border border-green-200">
                                    In stock
                                  </span>
                                )}
                              </div>
                            )}

                            {!isSelected ? (
                              <button
                                onClick={() =>
                                  toggleProductSelection(product.id)
                                }
                                className="w-full mt-3 py-2 text-sm font-medium text-purple-600 border border-purple-200 rounded-lg hover:bg-purple-50 transition-all flex items-center justify-center gap-1"
                              >
                                + Add to selection
                              </button>
                            ) : (
                              <button
                                onClick={() =>
                                  toggleProductSelection(product.id)
                                }
                                className="w-full mt-3 py-2 text-sm font-medium text-purple-700 bg-purple-50 border border-purple-300 rounded-lg hover:bg-purple-100 transition-all flex items-center justify-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5" /> Selected
                              </button>
                            )}

                            <button
                              onClick={() =>
                                setExpandedProduct(
                                  isExpanded ? null : product.id,
                                )
                              }
                              className="w-full mt-2 text-xs text-gray-500 hover:text-gray-700 flex items-center justify-center gap-1 transition-colors"
                            >
                              {isExpanded ? "Less details" : "More details"}
                              <span
                                className={`transition-transform ${isExpanded ? "rotate-180" : ""}`}
                              >
                                &#8964;
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex gap-3">
                    <button
                      onClick={handleBrowseBack}
                      className="px-6 py-3 border-2 border-purple-200 text-purple-600 font-semibold rounded-xl hover:bg-purple-50 transition-all flex items-center gap-2"
                    >
                      <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button
                      onClick={handleBrowseContinue}
                      disabled={selectedProducts.length === 0}
                      className="flex-1 py-3 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-semibold rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-purple-200 flex items-center justify-center gap-2"
                    >
                      Review Selection <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-center text-xs text-gray-400 mt-3">
                    Next: Ready to configure quantities
                  </p>
                </div>
              )}

              {subStep === "exact" && (
                <div className="bg-white rounded-2xl border border-gray-200 p-8">
                  <h2 className="text-2xl font-bold text-gray-900 mb-1">
                    Tell us exactly what you're looking for
                  </h2>
                  <p className="text-gray-500 text-sm mb-6">
                    If the options above don't match your needs, describe the
                    device and we'll take care of the rest.
                  </p>

                  <div className="space-y-8">
                    {exactItems.map((item, idx) => (
                      <div
                        key={item.id}
                        className="border border-gray-200 rounded-xl p-5 relative"
                      >
                        {exactItems.length > 1 && (
                          <button
                            onClick={() => removeExactItem(item.id)}
                            className="absolute top-4 right-4 text-red-400 hover:text-red-600 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}

                        <div className="flex items-center gap-2 mb-4">
                          <span className="w-7 h-7 rounded-full bg-purple-100 text-purple-600 text-xs font-bold flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <span className="font-semibold text-gray-900 text-sm">
                            Item {idx + 1}
                          </span>
                        </div>

                        <div className="mb-5">
                          <label className="block text-sm font-semibold text-gray-900 mb-2">
                            Device name / description *
                          </label>
                          <textarea
                            value={item.name}
                            onChange={(e) =>
                              updateExactItem(item.id, "name", e.target.value)
                            }
                            placeholder='E.g. "MacBook Pro 14 inch, M3 pro, 32 GB RAM"'
                            rows={2}
                            className="w-full px-4 py-3 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none text-sm"
                          />
                          <p className="text-xs text-purple-500 italic mt-1">
                            This helps us identify the exact model or closest
                            match internally
                          </p>
                        </div>

                        <div className="border-t border-gray-100 pt-4 mb-1">
                          <p className="text-center text-purple-500 text-sm font-medium italic mb-4">
                            OR refine your requirement (optional)
                          </p>
                        </div>

                        <div className="mb-5">
                          <label className="block text-sm font-semibold text-gray-900 mb-2">
                            Storage
                          </label>
                          <div className="flex flex-wrap gap-2">
                            {variantOptions.storages.map((opt) => (
                              <button
                                key={opt}
                                onClick={() =>
                                  updateExactItem(
                                    item.id,
                                    "storage",
                                    item.storage === opt ? null : opt,
                                  )
                                }
                                className={`px-4 py-2 rounded-full text-sm font-medium border transition-all ${
                                  item.storage === opt
                                    ? "bg-purple-600 text-white border-purple-600"
                                    : "bg-white text-gray-700 border-gray-300 hover:border-gray-400"
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="mb-5">
                          <label className="block text-sm font-semibold text-gray-900 mb-2">
                            Condition
                          </label>
                          <div className="flex flex-wrap gap-2">
                            {variantOptions.conditions.map((opt) => (
                              <button
                                key={opt}
                                onClick={() =>
                                  updateExactItem(
                                    item.id,
                                    "condition",
                                    item.condition === opt ? null : opt,
                                  )
                                }
                                className={`px-4 py-2 rounded-full text-sm font-medium border transition-all ${
                                  item.condition === opt
                                    ? "bg-purple-600 text-white border-purple-600"
                                    : "bg-white text-gray-700 border-gray-300 hover:border-gray-400"
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="mb-5">
                          <label className="block text-sm font-semibold text-gray-900 mb-2">
                            Color
                          </label>
                          <div className="flex flex-wrap gap-2">
                            {variantOptions.colors.map((opt) => (
                              <button
                                key={opt}
                                onClick={() =>
                                  updateExactItem(
                                    item.id,
                                    "color",
                                    item.color === opt ? null : opt,
                                  )
                                }
                                className={`px-4 py-2 rounded-full text-sm font-medium border transition-all ${
                                  item.color === opt
                                    ? "bg-purple-600 text-white border-purple-600"
                                    : "bg-white text-gray-700 border-gray-300 hover:border-gray-400"
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="mb-5">
                          <label className="block text-sm font-semibold text-gray-900 mb-2">
                            Rental Duration
                          </label>
                          <div className="flex flex-wrap gap-2">
                            {DURATION_OPTIONS.map((opt) => (
                              <button
                                key={opt}
                                onClick={() =>
                                  updateExactItem(
                                    item.id,
                                    "duration",
                                    item.duration === opt ? null : opt,
                                  )
                                }
                                className={`px-4 py-2 rounded-full text-sm font-medium border transition-all ${
                                  item.duration === opt
                                    ? "bg-purple-600 text-white border-purple-600"
                                    : "bg-white text-gray-700 border-gray-300 hover:border-gray-400"
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-gray-900 mb-2">
                            Additional notes (optional)
                          </label>
                          <textarea
                            value={item.notes}
                            onChange={(e) =>
                              updateExactItem(item.id, "notes", e.target.value)
                            }
                            placeholder="Any other requirements..."
                            rows={2}
                            className="w-full px-4 py-3 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none text-sm"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    onClick={addExactItem}
                    className="w-full mt-4 py-3 border-2 border-dashed border-purple-300 text-purple-600 font-medium rounded-xl hover:bg-purple-50 transition-all flex items-center justify-center gap-2 text-sm"
                  >
                    <Plus className="w-4 h-4" /> Add another item
                  </button>

                  <div className="flex gap-3 mt-6">
                    <button
                      onClick={handleExactBack}
                      className="px-6 py-3 border-2 border-purple-200 text-purple-600 font-semibold rounded-xl hover:bg-purple-50 transition-all flex items-center gap-2"
                    >
                      Go back to browsing options
                    </button>
                    <button
                      onClick={handleExactContinue}
                      disabled={exactItems.every((item) => !item.name.trim())}
                      className="flex-1 py-3 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-semibold rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-purple-200"
                    >
                      Continue with these requirements
                    </button>
                  </div>
                </div>
              )}

              {subStep === "review" && (
                <div className="bg-white rounded-2xl border border-gray-200 p-8">
                  <h2 className="text-2xl font-bold text-gray-900 mb-1">
                    Confirm your selection
                  </h2>
                  <p className="text-purple-500 text-sm mb-6">
                    {reviewSource === "exact"
                      ? "Review your specified requirements before submitting"
                      : "Set quantities and rental duration for each device"}
                  </p>

                  {reviewSource === "browse" && (
                    <div className="space-y-6 mb-6">
                      {reviewProducts.map((product) => (
                        <div
                          key={product.id}
                          className="border border-gray-200 rounded-xl p-5"
                        >
                          <div className="flex items-start gap-4 mb-4">
                            <div className="w-20 h-16 rounded-lg bg-gradient-to-br from-purple-50 to-blue-50 overflow-hidden flex-shrink-0">
                              <img
                                src={product.image}
                                alt={product.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <h3 className="font-semibold text-gray-900">
                                  {product.name}
                                </h3>
                                <button
                                  onClick={() => removeFromReview(product.id)}
                                  className="text-red-400 hover:text-red-600 transition-colors p-1 flex-shrink-0"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                              <p className="text-xs text-gray-500 mt-0.5">
                                {product.specs}
                              </p>
                              {(() => {
                                const reviewDur = productDurations[product.id] || selectedDuration || "6 months";
                                const reviewPrice = getProductPriceForDuration(product.id, reviewDur);
                                return (
                                  <p className="text-sm mt-1">
                                    <span className="text-purple-600 font-bold">
                                      {product.currency} {reviewPrice}
                                    </span>
                                    <span className="text-gray-400 text-xs">
                                      {" "}/ month ({reviewDur})
                                    </span>
                                  </p>
                                );
                              })()}
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
                            <div className="flex flex-wrap gap-2">
                              {REVIEW_DURATIONS.map((dur) => (
                                <button
                                  key={dur}
                                  onClick={() =>
                                    setProductDurations((prev) => ({
                                      ...prev,
                                      [product.id]: dur,
                                    }))
                                  }
                                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                                    (productDurations[product.id] ||
                                      "6 months") === dur
                                      ? "bg-gray-900 text-white border-gray-900"
                                      : "bg-white text-gray-600 border-gray-300 hover:border-gray-400"
                                  }`}
                                >
                                  {dur}
                                </button>
                              ))}
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => updateQuantity(product.id, -1)}
                                className="w-8 h-8 rounded-lg border border-purple-300 text-purple-600 flex items-center justify-center hover:bg-purple-50 transition-all"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-full sm:w-10 text-center text-sm font-medium text-gray-900 border border-gray-200 rounded-lg py-1">
                                {productQuantities[product.id] || 1}
                              </span>
                              <button
                                onClick={() => updateQuantity(product.id, 1)}
                                className="w-8 h-8 rounded-lg border border-purple-300 text-purple-600 flex items-center justify-center hover:bg-purple-50 transition-all"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {(() => {
                            const subDur = productDurations[product.id] || selectedDuration || "6 months";
                            const subPrice = getProductPriceForDuration(product.id, subDur);
                            return (
                              <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                                <span className="text-sm text-gray-600">
                                  Subtotal
                                </span>
                                <span className="text-sm font-bold text-purple-600">
                                  {product.currency}{" "}
                                  {subPrice * (productQuantities[product.id] || 1)}{" "}
                                  / month
                                </span>
                              </div>
                            );
                          })()}
                        </div>
                      ))}
                    </div>
                  )}

                  {reviewSource === "exact" && (
                    <div className="space-y-6 mb-6">
                      {exactItems
                        .filter((item) => item.name.trim())
                        .map((item, idx) => (
                          <div
                            key={item.id}
                            className="border border-gray-200 rounded-xl p-5"
                          >
                            <div className="flex items-start justify-between mb-3">
                              <div className="flex items-center gap-3">
                                <span className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-100 to-blue-100 text-purple-600 text-sm font-bold flex items-center justify-center">
                                  {idx + 1}
                                </span>
                                <div>
                                  <h3 className="font-semibold text-gray-900">
                                    {item.name}
                                  </h3>
                                  <div className="flex flex-wrap gap-1.5 mt-1">
                                    {item.storage && (
                                      <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                                        {item.storage}
                                      </span>
                                    )}
                                    {item.condition && (
                                      <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                                        {item.condition}
                                      </span>
                                    )}
                                    {item.color && (
                                      <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                                        {item.color}
                                      </span>
                                    )}
                                    {item.duration && (
                                      <span className="text-xs bg-purple-100 text-purple-600 px-2 py-0.5 rounded-full">
                                        {item.duration}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <button
                                onClick={() => removeExactItem(item.id)}
                                className="text-red-400 hover:text-red-600 transition-colors p-1"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                            {item.notes && (
                              <p className="text-xs text-gray-500 mt-2 pl-11">
                                Note: {item.notes}
                              </p>
                            )}
                          </div>
                        ))}
                    </div>
                  )}

                  {reviewSource === "browse" && reviewProducts.length === 0 && (
                    <div className="text-center py-10 text-gray-400">
                      <p className="text-sm">
                        No devices selected. Go back to add some.
                      </p>
                    </div>
                  )}

                  {reviewSource === "exact" &&
                    exactItems.filter((i) => i.name.trim()).length === 0 && (
                      <div className="text-center py-10 text-gray-400">
                        <p className="text-sm">
                          No items specified. Go back to add some.
                        </p>
                      </div>
                    )}

                  <div className="border border-gray-200 rounded-xl p-5 mb-6">
                    <h3 className="font-bold text-gray-900 mb-3">
                      Additional Notes
                    </h3>
                    <textarea
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                      placeholder="This is the space for additional notes"
                      rows={3}
                      className="w-full px-4 py-3 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none text-sm"
                    />
                    <p className="text-xs text-gray-400 mt-1">
                      Optional - any special requirements for your order
                    </p>
                  </div>

                  {reviewSource === "browse" && (
                    <div className="border border-gray-200 rounded-xl p-5 mb-6">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="font-bold text-gray-900">
                            Estimated monthly total
                          </h3>
                          <p className="text-sm text-gray-500">
                            {totalUnits} Units total
                          </p>
                        </div>
                        <span className="text-xl font-bold text-purple-600">
                          {currency} {estimatedTotal}{" "}
                          <span className="text-sm font-normal text-gray-400">
                            / month
                          </span>
                        </span>
                      </div>
                    </div>
                  )}

                  {reviewSource === "exact" && (
                    <div className="border border-gray-200 rounded-xl p-5 mb-6">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="font-bold text-gray-900">
                            Items to quote
                          </h3>
                          <p className="text-sm text-gray-500">
                            {exactItems.filter((i) => i.name.trim()).length}{" "}
                            item(s) specified
                          </p>
                        </div>
                        <span className="text-sm text-gray-500 italic">
                          Price on quote
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="flex gap-3">
                    <button
                      onClick={handleReviewBack}
                      className="px-6 py-3 border-2 border-purple-200 text-purple-600 font-semibold rounded-xl hover:bg-purple-50 transition-all flex items-center gap-2"
                    >
                      <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button
                      onClick={handleRequestQuote}
                      disabled={
                        isSubmitting || (reviewSource === "browse"
                          ? reviewProducts.length === 0
                          : exactItems.filter((i) => i.name.trim()).length === 0)
                      }
                      className="flex-1 py-3 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-semibold rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-purple-200 flex items-center justify-center gap-2"
                    >
                      {isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Submitting...</> : <>Request Quote <ArrowRight className="w-4 h-4" /></>}
                    </button>
                  </div>
                  <p className="text-center text-xs text-gray-400 mt-3">
                    Next: Upload documents & receive your quote
                  </p>
                </div>
              )}

              {subStep === "submitted" && (
                <div className="space-y-6">
                  <div className="bg-white rounded-2xl border border-gray-200 p-8">
                    <p className="text-purple-600 font-semibold text-sm mb-1">
                      Request submitted
                    </p>
                    <h2 className="text-2xl font-bold text-gray-900 mb-5">
                      {quoteIsReady ? "Your Quote is Ready" : "We're preparing your Quote"}
                    </h2>

                    <div className="border border-gray-200 rounded-xl p-4 mb-4">
                      <p className="text-xs text-gray-500 mb-1">Request ID</p>
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-gray-900">
                          {requestNumber || '...'}
                        </span>
                        <button
                          onClick={handleCopyRequestId}
                          className="text-gray-400 hover:text-gray-600 transition-colors"
                        >
                          {copiedId ? (
                            <Check className="w-4 h-4 text-green-500" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {quoteIsReady ? (
                      <div className="bg-green-50 border border-green-200 rounded-xl p-4 flex items-start gap-3">
                        <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0">
                          <Check className="w-4 h-4 text-green-600" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900 text-sm">
                            Quote ready
                          </p>
                          <p className="text-xs text-gray-500 mt-0.5">
                            Your quote is ready for review. Click "View Quote" below to see your pricing.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-purple-50 border border-purple-100 rounded-xl p-4 flex items-start gap-3 overflow-visible">
                        <div className="relative w-3 h-3 mt-1.5 flex-shrink-0 overflow-visible">
                          <span className="absolute inset-0 rounded-full bg-purple-500 opacity-75 animate-ping" />
                          <span className="relative block w-3 h-3 rounded-full bg-purple-500" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900 text-sm">
                            Quote in progress
                          </p>
                          <p className="text-xs text-gray-500 mt-0.5">
                            We'll notify you by email when it's ready. Typically
                            takes 2-4 hours during business hours.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="bg-white rounded-2xl border border-gray-200 p-8">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="bg-green-600 text-white text-xs font-semibold px-3 py-1 rounded-full">
                        Action recommended
                      </span>
                      <span className="text-gray-400 text-xs">~2 mins</span>
                    </div>
                    <h3 className="text-lg font-bold text-gray-900 mt-3 mb-1">
                      Upload your documents now
                    </h3>
                    <p className="text-sm text-gray-500 mb-3">
                      While we prepare your quote, uploading documents can save
                      you{" "}
                      <span className="font-semibold text-gray-900">
                        24-48 hours
                      </span>{" "}
                      in approval time.
                    </p>

                    <div className="flex items-center gap-2 mb-6">
                      <div className="flex -space-x-2">
                        <div className="w-6 h-6 rounded-full bg-purple-200 border-2 border-white" />
                        <div className="w-6 h-6 rounded-full bg-blue-200 border-2 border-white" />
                        <div className="w-6 h-6 rounded-full bg-pink-200 border-2 border-white" />
                      </div>
                      <p className="text-xs text-green-600 font-medium">
                        87% of customers uploaded within the first hour & saved
                        their time
                      </p>
                    </div>

                    {(() => {
                      const categories = [
                        ...new Set(DOCUMENT_SLOTS.map((d) => d.category)),
                      ];
                      return categories.map((cat) => (
                        <div key={cat} className="mb-5">
                          <h4 className="font-bold text-gray-900 text-sm mb-3">
                            {cat}
                          </h4>
                          <div className="space-y-3">
                            {DOCUMENT_SLOTS.filter(
                              (d) => d.category === cat,
                            ).map((doc) => {
                              const uploaded = documentUploads[doc.name];
                              const existingDoc = getExistingDoc(doc.name);
                              const hasExisting = !!existingDoc && !uploaded;
                              const statusColor = hasExisting
                                ? existingDoc.status === 'approved' ? 'green'
                                : existingDoc.status === 'rejected' ? 'red'
                                : 'yellow'
                                : null;
                              const isUploading = docUploading[doc.name];
                              return (
                                <div
                                  key={doc.name}
                                  className={`border rounded-xl p-4 flex items-center justify-between transition-all ${
                                    isUploading
                                      ? "border-purple-200 bg-purple-50/30"
                                      : uploaded
                                      ? "border-green-200 bg-green-50/30"
                                      : hasExisting
                                        ? statusColor === 'green' ? "border-green-200 bg-green-50/30"
                                        : statusColor === 'red' ? "border-red-200 bg-red-50/30"
                                        : "border-yellow-200 bg-yellow-50/30"
                                      : "border-gray-200"
                                  }`}
                                >
                                  <div className="flex items-center gap-3">
                                    <div
                                      className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
                                        isUploading
                                          ? "bg-purple-100 text-purple-600"
                                          : uploaded
                                          ? "bg-green-100 text-green-600"
                                          : hasExisting
                                            ? statusColor === 'green' ? "bg-green-100 text-green-600"
                                            : statusColor === 'red' ? "bg-red-100 text-red-600"
                                            : "bg-yellow-100 text-yellow-600"
                                          : "bg-gray-100 text-gray-400"
                                      }`}
                                    >
                                      {isUploading ? (
                                        <Loader2 className="w-5 h-5 animate-spin" />
                                      ) : uploaded ? (
                                        <Check className="w-5 h-5" />
                                      ) : hasExisting ? (
                                        statusColor === 'green' ? <Check className="w-5 h-5" />
                                        : statusColor === 'red' ? <X className="w-5 h-5" />
                                        : <Clock className="w-5 h-5" />
                                      ) : (
                                        <Upload className="w-5 h-5" />
                                      )}
                                    </div>
                                    <div>
                                      <p className="font-medium text-gray-900 text-sm">
                                        {doc.name}
                                      </p>
                                      {isUploading ? (
                                        <p className="text-xs text-purple-600">
                                          Uploading...
                                        </p>
                                      ) : uploaded ? (
                                        <p className="text-xs text-gray-500">
                                          {uploaded}
                                        </p>
                                      ) : hasExisting ? (
                                        <p className={`text-xs ${
                                          statusColor === 'green' ? 'text-green-600'
                                          : statusColor === 'red' ? 'text-red-600'
                                          : 'text-yellow-600'
                                        }`}>
                                          {existingDoc.status === 'approved' ? 'Approved'
                                          : existingDoc.status === 'rejected' ? `Rejected${existingDoc.rejectionReason ? `: ${existingDoc.rejectionReason}` : ''}`
                                          : 'Pending review'}
                                        </p>
                                      ) : (
                                        <p className="text-xs text-gray-400">
                                          jpg, png, pdf &bull; Max 5MB
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {isUploading ? (
                                      <span className="text-xs text-purple-600 flex items-center gap-1">
                                        <Loader2 className="w-3 h-3 animate-spin" /> Uploading
                                      </span>
                                    ) : uploaded ? (
                                      <>
                                        <button
                                          onClick={() =>
                                            handleDocUpload(doc.name)
                                          }
                                          className="text-xs text-purple-600 hover:underline"
                                        >
                                          Replace
                                        </button>
                                        <button
                                          onClick={() =>
                                            removeDocUpload(doc.name)
                                          }
                                          className="text-red-400 hover:text-red-600 transition-colors"
                                        >
                                          <Trash2 className="w-4 h-4" />
                                        </button>
                                      </>
                                    ) : hasExisting ? (
                                      <div className="flex items-center gap-2">
                                        {existingDoc.status === 'rejected' && (
                                          <button
                                            onClick={() => handleDocUpload(doc.name)}
                                            className="text-xs text-purple-600 border border-purple-200 px-3 py-1.5 rounded-lg hover:bg-purple-50 transition-all"
                                          >
                                            Re-upload
                                          </button>
                                        )}
                                        <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                                          statusColor === 'green' ? 'bg-green-100 text-green-700 border border-green-200'
                                          : statusColor === 'red' ? 'bg-red-100 text-red-700 border border-red-200'
                                          : 'bg-yellow-100 text-yellow-700 border border-yellow-200'
                                        }`}>
                                          {existingDoc.status === 'approved' ? 'Verified'
                                          : existingDoc.status === 'rejected' ? 'Re-upload needed'
                                          : 'Under review'}
                                        </span>
                                      </div>
                                    ) : (
                                      <>
                                        <button
                                          onClick={() =>
                                            handleDocUpload(doc.name)
                                          }
                                          className="text-xs text-purple-600 border border-purple-200 px-3 py-1.5 rounded-lg hover:bg-purple-50 transition-all"
                                        >
                                          Upload
                                        </button>
                                        <span
                                          className={`text-xs px-2 py-0.5 rounded-full ${
                                            doc.required
                                              ? "bg-red-50 text-red-500 border border-red-200"
                                              : "bg-gray-100 text-gray-500 border border-gray-200"
                                          }`}
                                        >
                                          {doc.required
                                            ? "Required"
                                            : "Optional"}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ));
                    })()}

                    <p className="text-xs text-gray-400 mt-4">
                      All documents are encrypted and stored securely. You can
                      also upload later, but documents will be required before
                      final delivery.
                    </p>
                  </div>

                  {requestStatus?.request?.status && ['price_sent', 'negotiation', 'approved'].includes(requestStatus.request.status) && (
                    <div className="flex gap-3 mt-2">
                      <button
                        onClick={() => setSubStep("quoteReady")}
                        className="flex-1 py-3 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-semibold rounded-xl transition-all shadow-lg shadow-purple-200 flex items-center justify-center gap-2"
                      >
                        View Quote <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                </div>
              )}

              {subStep === "quoteReady" && (
                <div className="space-y-6">
                  <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
                    <span className="inline-block bg-green-50 text-green-600 font-semibold text-sm px-5 py-1.5 rounded-full border border-green-200 mb-4">
                      Quote ready
                    </span>
                    <h2 className="text-2xl font-bold text-gray-900">
                      Your quote is ready for review
                    </h2>
                  </div>

                  <div className="bg-green-50 border border-green-200 rounded-xl p-4 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0">
                      <Check className="w-4 h-4 text-green-600" />
                    </div>
                    <div>
                      <p className="font-semibold text-gray-900 text-sm">
                        Quote: Ready
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Review your devices and pricing, then proceed to
                        checkout.
                      </p>
                    </div>
                  </div>

                  <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center flex-shrink-0">
                      <FileText className="w-4 h-4 text-orange-500" />
                    </div>
                    <div>
                      <p className="font-semibold text-gray-900 text-sm">
                        Documents:{" "}
                        {uploadedDocCount === totalDocCount
                          ? "Complete"
                          : "Partial"}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {uploadedDocCount} of {totalDocCount} documents
                        uploaded.{" "}
                        {uploadedDocCount < totalDocCount
                          ? "Complete to proceed faster."
                          : "All documents submitted."}
                      </p>
                    </div>
                  </div>

                  <div className="bg-purple-50 border border-purple-100 rounded-xl p-4 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0">
                      <FileText className="w-4 h-4 text-purple-500" />
                    </div>
                    <div>
                      <p className="font-semibold text-gray-900 text-sm">
                        Verification: in progress
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        We're reviewing your information. This typically takes
                        1-2 business hours.
                      </p>
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-gray-200 p-6">
                    <h3 className="text-lg font-bold text-gray-900 mb-4">
                      Quote summary
                    </h3>
                    <div className="divide-y divide-gray-100">
                      {quoteItems.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-start justify-between py-4 first:pt-0 last:pb-0"
                        >
                          <div>
                            <p className="font-semibold text-gray-900 text-sm">
                              {item.name}
                            </p>
                            <p className="text-xs text-gray-500 mt-0.5">
                              {item.specs} - Qty:{item.qty}
                            </p>
                          </div>
                          <div className="text-right flex-shrink-0 ml-4">
                            <p className="font-bold text-purple-600 text-sm">
                              {item.currency} {item.price}{" "}
                              <span className="font-normal text-gray-400">
                                / month
                              </span>
                            </p>
                            <p className="text-xs text-gray-400">
                              Per unit for {item.duration}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 pt-4 border-t border-gray-200 bg-yellow-50 -mx-6 -mb-6 px-6 py-4 rounded-b-2xl flex items-center justify-between">
                      <p className="font-bold text-gray-900">Monthly Total</p>
                      <p className="text-xl font-bold text-purple-600">
                        {quoteCurrency} {quoteMonthlyTotal}{" "}
                        <span className="text-sm font-normal text-gray-400">
                          / month
                        </span>
                      </p>
                    </div>
                  </div>

                  {!allDocsUploaded && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
                      <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
                        <AlertCircle className="w-4 h-4 text-amber-600" />
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900 text-sm">
                          Documents required to proceed
                        </p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Please upload all required documents before proceeding to checkout. Go back to complete your uploads.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex gap-3">
                    <button
                      onClick={() => setSubStep("submitted")}
                      className="px-6 py-3 border-2 border-purple-200 text-purple-600 font-semibold rounded-xl hover:bg-purple-50 transition-all flex items-center gap-2"
                    >
                      <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button
                      onClick={() => allDocsUploaded && setSubStep("reviewCheckout")}
                      disabled={!allDocsUploaded}
                      className={`flex-1 py-3 font-semibold rounded-xl transition-all flex items-center justify-center gap-2 ${
                        allDocsUploaded
                          ? "bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white shadow-lg shadow-purple-200"
                          : "bg-gray-200 text-gray-400 cursor-not-allowed"
                      }`}
                    >
                      Review <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                  {allDocsUploaded && (
                    <p className="text-center text-xs text-gray-400 mt-1">
                      Next: Review your order & proceed to checkout
                    </p>
                  )}
                </div>
              )}

              {subStep === "reviewCheckout" && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-2xl font-bold text-gray-900">
                      Review your order
                    </h2>
                    <p className="text-purple-500 text-sm mt-1">
                      Confirm your selection and proceed to payment
                    </p>
                  </div>

                  <div className="bg-white rounded-2xl border border-gray-200 p-6">
                    <h3 className="font-bold text-gray-900 mb-4">
                      Customer details
                    </h3>
                    <div className="grid grid-cols-2 gap-y-4 gap-x-8">
                      <div>
                        <p className="text-xs text-gray-400">Name</p>
                        <p className="text-sm font-medium text-gray-900">
                          {fullName || "Not provided"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-400">Email</p>
                        <p className="text-sm font-medium text-gray-900">
                          {workEmail || "Not provided"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-400">Mobile</p>
                        <p className="text-sm font-medium text-gray-900">
                          {mobileNumber || "Not provided"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-400">Company</p>
                        <p className="text-sm font-medium text-gray-900">
                          {companyName || "Not provided"}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-bold text-gray-900 mb-4">Your quote</h3>
                    <div className="space-y-4">
                      {quoteItems.map((item, idx) => (
                        <div
                          key={idx}
                          className="bg-white rounded-2xl border border-gray-200 p-5"
                        >
                          <div className="flex gap-4">
                            <div className="w-20 h-20 bg-gray-100 rounded-xl overflow-hidden flex-shrink-0">
                              <img
                                src={item.image || ''}
                                alt={item.name}
                                className="w-full h-full object-cover"
                                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-4">
                                <div>
                                  <p className="font-bold text-gray-900">
                                    {item.name}
                                  </p>
                                  <p className="text-xs text-gray-500 mt-0.5">
                                    {item.specs}
                                  </p>
                                  <p className="text-sm text-gray-700 mt-1">
                                    Quantity:{" "}
                                    <span className="font-semibold">
                                      {item.qty}
                                    </span>
                                  </p>
                                  <p className="text-sm text-gray-700">
                                    Months:{" "}
                                    <span className="font-semibold">
                                      {item.duration.replace(" months", "")}
                                    </span>
                                  </p>
                                </div>
                                <div className="text-right flex-shrink-0">
                                  <p className="font-bold text-purple-600">
                                    {item.currency} {item.price}{" "}
                                    <span className="font-normal text-gray-400">
                                      / month
                                    </span>
                                  </p>
                                  <p className="text-xs text-gray-400 mt-0.5">
                                    {item.duration}. Total: {item.currency}{" "}
                                    {item.price *
                                      item.qty *
                                      parseInt(item.duration)}
                                  </p>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                    <div className="p-5 flex items-center justify-between">
                      <div>
                        <p className="font-bold text-gray-900">
                          Estimated monthly total
                        </p>
                        <p className="text-xs text-gray-400">
                          {quoteItems.reduce((s, i) => s + i.qty, 0)} Units total
                        </p>
                      </div>
                      <p className="text-xl font-bold text-purple-600">
                        {quoteCurrency} {quoteMonthlyTotal}
                        <span className="text-sm font-normal text-gray-400">
                          {" "}/ month
                        </span>
                      </p>
                    </div>
                    <div className="border-t border-gray-100 px-5 py-4 flex items-center justify-between bg-amber-50">
                      <div>
                        <p className="font-semibold text-gray-900 text-sm">
                          Security deposit
                        </p>
                        <p className="text-xs text-gray-400">
                          Refundable · Equal to 1 month's rental
                        </p>
                      </div>
                      <p className="font-bold text-gray-900">
                        {quoteCurrency} {quoteSecurityDeposit}
                      </p>
                    </div>
                    <div className="border-t border-gray-200 px-5 py-4 flex items-center justify-between bg-purple-50">
                      <p className="font-bold text-gray-900">
                        Due today
                      </p>
                      <p className="text-xl font-bold text-purple-600">
                        {quoteCurrency} {quoteMonthlyTotal + quoteSecurityDeposit}
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <button
                      onClick={() => setSubStep("quoteReady")}
                      className="px-6 py-3 border-2 border-purple-200 text-purple-600 font-semibold rounded-xl hover:bg-purple-50 transition-all flex items-center gap-2"
                    >
                      <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button
                      onClick={async () => {
                        try {
                          const res = await fetch(
                            `/api/product-requests/${requestNumber}/approve`,
                            { method: 'POST' }
                          );
                          if (!res.ok) throw new Error('Failed to approve request');

                          cartDispatch({ type: 'CLEAR_CART' });

                          const items = requestStatus?.items;
                          const request = requestStatus?.request;
                          if (items && items.length > 0 && request) {
                            items.forEach((item: any) => {
                              const today = new Date();
                              const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
                              const remainingDays = daysInMonth - today.getDate();
                              const unitPrice = item.unitPrice || 0;
                              const qty = item.quantity || 1;
                              const totalPrice = unitPrice * qty;

                              let monthlyPriceInCents = 0, monthlyPriceAED = 0, monthlyPriceSAR = 0;
                              let proratedPriceInCents = 0, proratedPriceAED = 0, proratedPriceSAR = 0;

                              if (request.currency?.toLowerCase() === 'aed') {
                                monthlyPriceAED = totalPrice;
                                proratedPriceAED = Math.round((monthlyPriceAED * remainingDays) / daysInMonth);
                              } else if (request.currency?.toLowerCase() === 'sar') {
                                monthlyPriceSAR = totalPrice;
                                proratedPriceSAR = Math.round((monthlyPriceSAR * remainingDays) / daysInMonth);
                              } else {
                                monthlyPriceInCents = totalPrice;
                                proratedPriceInCents = Math.round((monthlyPriceInCents * remainingDays) / daysInMonth);
                              }

                              const itemProductId = item.productId || item.id;
                              cartDispatch({
                                type: 'ADD_ITEM',
                                payload: {
                                  productId: itemProductId,
                                  variantId: item.variantId || 0,
                                  name: item.customProductName || item.productName || 'Custom Product',
                                  imageUrl: item.imageUrl ||"",
                                  quantity: item.quantity || 1,
                                  price: {
                                    monthlyPrice: { priceInCents: monthlyPriceInCents, priceAED: monthlyPriceAED, priceSAR: monthlyPriceSAR },
                                    proratedPrice: { priceInCents: proratedPriceInCents, priceAED: proratedPriceAED, priceSAR: proratedPriceSAR },
                                  },
                                  duration: item.duration || 3,
                                  variant: { storage: item.storage || '0', color: item.color || 'custom', condition: item.condition || 'used' },
                                  includeSecurityDeposit: true,
                                  securityDepositAmount: totalPrice,
                                  product: {
                                    id: itemProductId,
                                    name: item.customProductName || item.productName || 'Custom Product',
                                    imageUrl: item.imageUrl ||"",
                                    variants: [{
                                      id: item.variantId || 0, productId: itemProductId, storage: item.storage || '0', color: item.color || 'custom', condition: (item.condition || 'used') as const,
                                      price3Months: totalPrice, price6Months: totalPrice, price12Months: totalPrice,
                                      price3MonthsSAR: totalPrice, price6MonthsSAR: totalPrice, price12MonthsSAR: totalPrice,
                                      price3MonthsAED: totalPrice, price6MonthsAED: totalPrice, price12MonthsAED: totalPrice,
                                      stock: qty, createdAt: new Date().toISOString(),
                                    }],
                                  },
                                },
                              });
                            });

                            toast({ title: 'Items Added to Cart', description: `${items.length} item(s) have been added to your cart` });
                            localStorage.removeItem(WIZARD_STORAGE_KEY);
                            setLocation('/checkout');
                          }
                        } catch (error: any) {
                          toast({ title: 'Error', description: error.message || 'Failed to proceed to checkout', variant: 'destructive' });
                        }
                      }}
                      className="flex-1 py-3 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-semibold rounded-xl transition-all shadow-lg shadow-purple-200 flex items-center justify-center gap-2"
                    >
                      Proceed to Checkout <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-gray-200 p-6">
                <h3 className="font-bold text-gray-900 mb-4">
                  What happens next ...
                </h3>
                <div className="space-y-3">
                  {nextSteps.map((step, index) => {
                    const isNextStep = !step.completed && !step.active && (index === 0 || nextSteps[index - 1]?.completed || nextSteps[index - 1]?.active);
                    return (
                    <div key={step.label} className="flex items-center gap-3">
                      <div
                        className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 relative mt-1.5 overflow-visible ${
                          step.completed
                            ? "bg-purple-600"
                            : step.active
                              ? "bg-gradient-to-br from-purple-500 to-purple-500"
                              : isNextStep
                                ? "bg-purple-400"
                                : "bg-gray-200"
                        }`}
                      >
                        {isNextStep && (
                          <span className="absolute inset-0 rounded-full bg-purple-400 opacity-75 animate-ping" />
                        )}
                        {step.completed && (
                          <Check className="w-3.5 h-3.5 text-white" />
                        )}
                        {step.active && !step.completed && (
                        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><mask id="a" fill="#fff"><path d="M0 10C0 4.477 4.477 0 10 0s10 4.477 10 10-4.477 10-10 10S0 15.523 0 10"/></mask><path d="M0 10C0 4.477 4.477 0 10 0s10 4.477 10 10-4.477 10-10 10S0 15.523 0 10" fill="#f3e8ff"/><path d="M10 20v-2a8 8 0 0 1-8-8h-4c0 6.627 5.373 12 12 12zm10-10h-2a8 8 0 0 1-8 8v4c6.627 0 12-5.373 12-12zM10 0v2a8 8 0 0 1 8 8h4c0-6.627-5.373-12-12-12zm0 0v-2C3.373-2-2 3.373-2 10h4a8 8 0 0 1 8-8z" fill="#9810fa" mask="url(#a)"/><g clipPath="url(#b)" stroke="#9810fa" strokeLinejoin="round"><path d="M10 15a5 5 0 1 0 0-10 5 5 0 0 0 0 10"/><path d="M10 7v3l2 1"/></g><defs><clipPath id="b"><path fill="#fff" d="M4 4h12v12H4z"/></clipPath></defs></svg>
                        )}
                      </div>
                      <span
                        className={`text-sm ${
                          step.completed
                            ? "text-purple-600 font-medium line-through"
                            : step.active
                              ? "text-gray-900 font-medium"
                              : "text-gray-400"
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                  );})}
                </div>
              </div>

              {(subStep === "contact" || subStep === "usage" || subStep === "category" || subStep === "details") && (
              <div className="bg-white rounded-2xl border border-gray-200 p-6">
                <h3 className="font-bold text-gray-900 mb-1">
                  Need Help choosing?
                </h3>
                <p className="text-sm text-gray-500 mb-4">
                  Get a quick view of commonly recommended configurations.
                </p>
                <button
                  onClick={() => setShowHelpModal(true)}
                  className="w-full py-2.5 border-2 border-purple-500 text-purple-600 font-semibold rounded-xl hover:bg-purple-50 transition-all"
                >
                  Check now!
                </button>
              </div>
              )}
            </div>
          </div>
        </div>

        {showHelpModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center">
            <div
              className="absolute inset-0 bg-black/40"
              onClick={() => {
                setShowHelpModal(false);
                setHelpModalDetail(null);
              }}
            />
            <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-bold text-gray-900">
                  Let us help you choose
                </h3>
                <button
                  onClick={() => {
                    setShowHelpModal(false);
                    setHelpModalDetail(null);
                  }}
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-gray-100 transition-colors text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {!helpModalDetail ? (
                <>
                  <p className="text-sm text-gray-500 mb-5">
                    What will your team primarily use these devices for?
                  </p>
                  <div className="space-y-3">
                    {[
                      {
                        id: "office",
                        title: "Office & Administrative Work",
                        desc: "Email, documents, spreadsheets, video calls",
                        icon: Monitor,
                      },
                      {
                        id: "design",
                        title: "Creative & Design Work",
                        desc: "Graphic design, video editing, 3D rendering",
                        icon: Palette,
                      },
                      {
                        id: "sales",
                        title: "Field & Sales Teams",
                        desc: "On-the-go access, presentations, CRM tools",
                        icon: Smartphone,
                      },
                    ].map((option) => {
                      const Icon = option.icon;
                      return (
                        <button
                          key={option.id}
                          onClick={() => setHelpModalDetail(option.id)}
                          className="w-full flex items-center gap-4 p-4 rounded-xl border border-gray-200 hover:border-purple-300 hover:bg-purple-50/50 transition-all text-left group"
                        >
                          <div className="w-10 h-10 rounded-lg bg-purple-50 text-purple-500 flex items-center justify-center flex-shrink-0 group-hover:bg-purple-100">
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="flex-1">
                            <p className="font-semibold text-gray-900">
                              {option.title}
                            </p>
                            <p className="text-sm text-gray-500">
                              {option.desc}
                            </p>
                          </div>
                          <ChevronRight className="w-5 h-5 text-gray-400 group-hover:text-purple-500" />
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  <button
                    onClick={() => setHelpModalDetail(null)}
                    className="flex items-center gap-1 text-sm text-purple-600 font-medium hover:text-purple-700 mb-5"
                  >
                    <ArrowLeft className="w-4 h-4" /> Back to options
                  </button>

                  {(() => {
                    const details: Record<
                      string,
                      {
                        title: string;
                        recommendation: string;
                        icon: typeof Monitor;
                      }
                    > = {
                      office: {
                        title: "Office & Administrative Work",
                        recommendation:
                          "We recommend laptops with 8-16GB RAM, SSD storage. Windows or Mac both work well.",
                        icon: Monitor,
                      },
                      design: {
                        title: "Creative & Design Work",
                        recommendation:
                          "We recommend high-performance laptops or desktops with dedicated GPUs, 16-32GB RAM, and large SSD storage for design and video work.",
                        icon: Palette,
                      },
                      sales: {
                        title: "Field & Sales Teams",
                        recommendation:
                          "We recommend lightweight laptops or tablets with long battery life, 4G/5G connectivity, and rugged build for on-the-go use.",
                        icon: Smartphone,
                      },
                    };
                    const detail = details[helpModalDetail];
                    if (!detail) return null;
                    const Icon = detail.icon;
                    return (
                      <div className="bg-gray-50 border border-gray-200 rounded-xl p-5 mb-5">
                        <div className="flex items-center gap-3 mb-3">
                          <div className="w-10 h-10 rounded-lg bg-purple-50 text-purple-500 flex items-center justify-center flex-shrink-0">
                            <Icon className="w-5 h-5" />
                          </div>
                          <p className="font-semibold text-gray-900">
                            {detail.title}
                          </p>
                        </div>
                        <p className="text-sm text-gray-600 leading-relaxed">
                          {detail.recommendation}
                        </p>
                      </div>
                    );
                  })()}

                  <div className="flex justify-center">
                    <button
                      onClick={() => {
                        setSelectedUsage(helpModalDetail);
                        setShowHelpModal(false);
                        setHelpModalDetail(null);
                      if (subStep === "contact") setSubStep("usage");
                      setLocation('/book-meeting');
                      }}
                      className="px-6 py-2.5 border border-gray-300 rounded-full text-sm font-semibold text-gray-900 hover:bg-gray-50 transition-all"
                    >
                      Got it, continue
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </MainLayout>
  );
};

export default RequestProductNew;
