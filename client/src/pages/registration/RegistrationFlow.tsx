import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { ArrowLeft, CheckCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import Step1BasicInfo from "./Step1BasicInfo";
import Step2Identity from "./Step2Identity";
import Step3BusinessDocs from "./Step3BusinessDocs";
import RegistrationSuccess from "./RegistrationSuccess";

export interface RegistrationData {
  tempId?: string;
  step1: {
    name: string;
    businessName: string;
    phoneNumber: string;
    email: string;
    password?: string;
    confirmPassword?: string;
    userId?: number;
  };
  step2: {
    idCardFront?: File;
    idCardBack?: File;
    idCardFrontUrl?: string;
    idCardBackUrl?: string;
  };
  step3: {
    tradeLicense?: File;
    bankStatement?: File;
    vatCertificate?: File;
    tradeLicenseUrl?: string;
    bankStatementUrl?: string;
    vatCertificateUrl?: string;
    skipped?: boolean;
  };
}

const RegistrationFlow = () => {
  const [currentStep, setCurrentStep] = useState(1);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  const [registrationData, setRegistrationData] = useState<RegistrationData>({
    step1: {
      name: "",
      businessName: "",
      phoneNumber: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
    step2: {},
    step3: {},
  });

  // Auto-save to localStorage
  useEffect(() => {
    const saved = localStorage.getItem('registrationData');
    if (saved) {
      try {
        const parsedData = JSON.parse(saved);
        setRegistrationData(parsedData);
        // Resume from last completed step
        if (parsedData.step3.skipped || Object.keys(parsedData.step3).length > 1) {
          setCurrentStep(4); // Success
        } else if (parsedData.step2.idCardFront || parsedData.step2.idCardFrontUrl) {
          setCurrentStep(3);
        } else if (parsedData.step1.userId) {
          setCurrentStep(2);
        }
      } catch (error) {
        console.error('Error parsing saved registration data:', error);
      }
    }
  }, []);

  // Save to localStorage whenever data changes
  useEffect(() => {
    localStorage.setItem('registrationData', JSON.stringify(registrationData));
  }, [registrationData]);

  const updateRegistrationData = (step: keyof RegistrationData, data: any) => {
    setRegistrationData(prev => ({
      ...prev,
      [step]: { ...prev[step], ...data }
    }));
  };

  const handleNext = () => {
    if (currentStep < 4) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleSkipStep3 = () => {
    updateRegistrationData('step3', { skipped: true });
    handleCompleteRegistration();
  };

  const handleCompleteRegistration = async () => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/auth/complete-registration', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: registrationData.step1.userId,
          step1: registrationData.step1,
          step2: registrationData.step2,
          step3: registrationData.step3,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to complete registration');
      }

      const result = await response.json();

      // Clear saved data
      localStorage.removeItem('registrationData');

      toast({
        title: "Registration Successful!",
        description: "Your account has been created. Please wait for document verification.",
      });

      setCurrentStep(4);
    } catch (error) {
      console.error('Registration completion error:', error);
      toast({
        variant: "destructive",
        title: "Registration Failed",
        description: "There was an error completing your registration. Please try again.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const getProgressValue = () => {
    switch (currentStep) {
      case 1: return 25;
      case 2: return 50;
      case 3: return 75;
      case 4: return 100;
      default: return 0;
    }
  };

  const getStepTitle = () => {
    switch (currentStep) {
      case 1: return "Basic Information";
      case 2: return "Identity Verification";
      case 3: return "Business Documents";
      case 4: return "Registration Complete";
      default: return "Registration";
    }
  };

  if (currentStep === 4) {
    return <RegistrationSuccess />;
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="container mx-auto px-4 max-w-2xl">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Business Registration
          </h1>
          <p className="text-gray-600">
            Complete your registration to start renting devices
          </p>
        </div>

        {/* Progress Bar */}
        <Card className="mb-6">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <span className="text-sm font-medium text-gray-500">
                Step {currentStep} of 3
              </span>
              <span className="text-sm font-medium text-gray-900">
                {getProgressValue()}% Complete
              </span>
            </div>
            <Progress value={getProgressValue()} className="w-full" />
            <div className="flex justify-between mt-4 text-xs text-gray-500">
              <div className={`flex items-center ${currentStep >= 1 ? 'text-primary' : ''}`}>
                {currentStep > 1 ? <CheckCircle className="w-4 h-4 mr-1" /> : <div className="w-4 h-4 rounded-full border-2 border-current mr-1" />}
                Basic Info
              </div>
              <div className={`flex items-center ${currentStep >= 2 ? 'text-primary' : ''}`}>
                {currentStep > 2 ? <CheckCircle className="w-4 h-4 mr-1" /> : <div className="w-4 h-4 rounded-full border-2 border-current mr-1" />}
                Identity
              </div>
              <div className={`flex items-center ${currentStep >= 3 ? 'text-primary' : ''}`}>
                {currentStep > 3 ? <CheckCircle className="w-4 h-4 mr-1" /> : <div className="w-4 h-4 rounded-full border-2 border-current mr-1" />}
                Documents
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Step Content */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              {currentStep > 1 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleBack}
                  className="mr-2"
                >
                  <ArrowLeft className="w-4 h-4" />
                </Button>
              )}
              {getStepTitle()}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {currentStep === 1 && (
              <Step1BasicInfo
                data={registrationData.step1}
                onUpdate={(data) => updateRegistrationData('step1', data)}
                onNext={handleNext}
              />
            )}
            {currentStep === 2 && (
              <Step2Identity
                data={registrationData.step2}
                onUpdate={(data) => updateRegistrationData('step2', data)}
                onNext={handleNext}
                userId={registrationData.step1.userId}
              />
            )}
            {currentStep === 3 && (
              <Step3BusinessDocs
                data={registrationData.step3}
                onUpdate={(data) => updateRegistrationData('step3', data)}
                onComplete={handleCompleteRegistration}
                onSkip={handleSkipStep3}
                userId={registrationData.step1.userId}
                isLoading={isLoading}
              />
            )}
          </CardContent>
        </Card>

        {/* Back to Login */}
        <div className="text-center mt-6">
          <Button
            variant="link"
            onClick={() => setLocation('/login')}
            className="text-gray-600"
          >
            Already have an account? Sign in
          </Button>
        </div>
      </div>
    </div>
  );
};

export default RegistrationFlow;