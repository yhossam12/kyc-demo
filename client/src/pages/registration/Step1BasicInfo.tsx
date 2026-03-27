import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useGlobalLoading } from "@/hooks/useGlobalLoading";
import { Loader2 } from "lucide-react";

interface Step1Data {
  name: string;
  businessName: string;
  phoneNumber: string;
  email: string;
  password?: string;
  confirmPassword?: string;
  tempId?: string;
}

interface Step1BasicInfoProps {
  data: Step1Data;
  onUpdate: (data: Partial<Step1Data>) => void;
  onNext: () => void;
}

const Step1BasicInfo = ({ data, onUpdate, onNext }: Step1BasicInfoProps) => {
  const [isLoading, setIsLoading] = useState(false);
  const { showLoader, hideLoader } = useGlobalLoading();
  const [errors, setErrors] = useState<Partial<Step1Data>>({});
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  const validateForm = (): boolean => {
    const newErrors: Partial<Step1Data> = {};

    if (!data.name.trim()) {
      newErrors.name = "Full name is required";
    }

    if (!data.businessName.trim()) {
      newErrors.businessName = "Business name is required";
    }

    if (!data.email.trim()) {
      newErrors.email = "Email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      newErrors.email = "Please enter a valid email address";
    }

    if (!data.phoneNumber.trim()) {
      newErrors.phoneNumber = "Phone number is required";
    } else if (!/^\+?[\d\s\-\(\)]{10,}$/.test(data.phoneNumber)) {
      newErrors.phoneNumber = "Please enter a valid phone number";
    }
    if (!data.password || data.password.trim().length < 6) {
      newErrors.password = "Password must be at least 6 characters";
    }

    if (!data.confirmPassword || data.confirmPassword !== data.password) {
      newErrors.confirmPassword = "Passwords do not match";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) {
      return;
    }
    setIsLoading(true);
    showLoader("Creating your account...");

    try {
      // Get cart and promotion code from localStorage
      const savedCart = localStorage.getItem("cart");
      const promotionCode = localStorage.getItem("promotionCode");
      const response = await fetch("/api/auth/register-step1", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...data,
          savedCart: savedCart,
          promotionCode: promotionCode || null,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to save basic information",
        );
      }

      const result = await response.json();

      // Update with user ID from server
      onUpdate({ userId: result.userId });

      if (result.existingUser) {
        toast({
          title: "Account Found",
          description: "Your account already exists. You can now upload documents.",
        });
      } else {
        toast({
          title: "Information Saved",
          description: "Basic information saved successfully.",
        });
      }

      onNext();
    } catch (error: any) {
      console.error("Step 1 error:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description:
          error.message || "Failed to save information. Please try again.",
      });
    } finally {
      setIsLoading(false);
      hideLoader();
    }
  };

  const handleInputChange = (field: keyof Step1Data, value: string) => {
    onUpdate({ [field]: value });
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-4">
        <div>
          <Label htmlFor="name">Full Name *</Label>
          <Input
            id="name"
            type="text"
            value={data.name}
            onChange={(e) => handleInputChange("name", e.target.value)}
            placeholder="Enter your full name"
            className={errors.name ? "border-red-500" : ""}
          />
          {errors.name && (
            <p className="text-sm text-red-600 mt-1">{errors.name}</p>
          )}
        </div>

        <div>
          <Label htmlFor="businessName">Business Name *</Label>
          <Input
            id="businessName"
            type="text"
            value={data.businessName}
            onChange={(e) => handleInputChange("businessName", e.target.value)}
            placeholder="Enter your business name"
            className={errors.businessName ? "border-red-500" : ""}
          />
          {errors.businessName && (
            <p className="text-sm text-red-600 mt-1">{errors.businessName}</p>
          )}
        </div>

        <div>
          <Label htmlFor="email">Email Address *</Label>
          <Input
            id="email"
            type="email"
            value={data.email}
            onChange={(e) => handleInputChange("email", e.target.value)}
            placeholder="Enter your email address"
            className={errors.email ? "border-red-500" : ""}
          />
          {errors.email && (
            <p className="text-sm text-red-600 mt-1">{errors.email}</p>
          )}
        </div>

        <div>
          <Label htmlFor="phoneNumber">Phone Number *</Label>
          <Input
            id="phoneNumber"
            type="tel"
            value={data.phoneNumber}
            onChange={(e) => handleInputChange("phoneNumber", e.target.value)}
            placeholder="Enter your phone number (e.g., +971501234567)"
            className={errors.phoneNumber ? "border-red-500" : ""}
          />
          {errors.phoneNumber && (
            <p className="text-sm text-red-600 mt-1">{errors.phoneNumber}</p>
          )}
        </div>

        <div>
          <Label htmlFor="password">Password *</Label>
          <Input
            id="password"
            type="password"
            value={data.password || ""}
            onChange={(e) => handleInputChange("password", e.target.value)}
            placeholder="Enter your password (min. 6 characters)"
            className={errors.password ? "border-red-500" : ""}
          />
          {errors.password && (
            <p className="text-sm text-red-600 mt-1">{errors.password}</p>
          )}
        </div>

        <div>
          <Label htmlFor="confirmPassword">Confirm Password *</Label>
          <Input
            id="confirmPassword"
            type="password"
            value={data.confirmPassword || ""}
            onChange={(e) =>
              handleInputChange("confirmPassword", e.target.value)
            }
            placeholder="Re-enter your password"
            className={errors.confirmPassword ? "border-red-500" : ""}
          />
          {errors.confirmPassword && (
            <p className="text-sm text-red-600 mt-1">
              {errors.confirmPassword}
            </p>
          )}
        </div>
      </div>

      <div className="pt-4">
        <Button type="submit" className="w-full" disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Saving...
            </>
          ) : (
            "Continue to Identity Verification"
          )}
        </Button>
      </div>

      <div className="text-sm text-gray-600">
        <p>* Required fields</p>
        <p className="mt-2">
          Your information will be kept secure and used only for account
          verification.
        </p>
      </div>
    </form>
  );
};

export default Step1BasicInfo;
