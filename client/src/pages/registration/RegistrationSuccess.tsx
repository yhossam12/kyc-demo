
import { useEffect } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle, Clock, FileText, Mail } from "lucide-react";

const RegistrationSuccess = () => {
  const [, setLocation] = useLocation();

  useEffect(() => {
    // Clear any remaining registration data
    localStorage.removeItem('registrationData');
  }, []);

  const handleGoToLogin = () => {
    setLocation('/login');
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="container mx-auto px-4 max-w-2xl">
        <Card>
          <CardHeader className="text-center pb-2">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle className="w-8 h-8 text-green-600" />
            </div>
            <CardTitle className="text-2xl text-green-800">
              Registration Successful!
            </CardTitle>
          </CardHeader>
          
          <CardContent className="space-y-6">
            <div className="text-center">
              <p className="text-gray-600 text-lg">
                Your account has been created successfully. Welcome to our platform!
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex items-start space-x-3 p-4 bg-blue-50 rounded-lg">
                <Clock className="w-5 h-5 text-blue-600 mt-0.5" />
                <div>
                  <h4 className="font-medium text-blue-900">Document Verification</h4>
                  <p className="text-sm text-blue-800">
                    Our team will review your submitted documents within 1-2 business days.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3 p-4 bg-green-50 rounded-lg">
                <Mail className="w-5 h-5 text-green-600 mt-0.5" />
                <div>
                  <h4 className="font-medium text-green-900">Email Notification</h4>
                  <p className="text-sm text-green-800">
                    You'll receive an email confirmation once your documents are approved.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3 p-4 bg-orange-50 rounded-lg">
                <FileText className="w-5 h-5 text-orange-600 mt-0.5" />
                <div>
                  <h4 className="font-medium text-orange-900">Additional Documents</h4>
                  <p className="text-sm text-orange-800">
                    You can upload additional business documents anytime from your account dashboard.
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-gray-50 rounded-lg p-4">
              <h4 className="font-medium text-gray-900 mb-2">What's Next?</h4>
              <ul className="text-sm text-gray-700 space-y-1">
                <li>• Log in to your account to browse our device catalog</li>
                <li>• Complete your profile information if needed</li>
                <li>• Start renting devices once your account is verified</li>
                <li>• Check your email for verification updates</li>
              </ul>
            </div>

            <div className="pt-4">
              <Button
                onClick={handleGoToLogin}
                className="w-full"
                size="lg"
              >
                Continue to Login
              </Button>
            </div>

            <div className="text-center">
              <p className="text-sm text-gray-500">
                Need help? Contact our support team at{" "}
                <a href="mailto:care@revent.store" className="text-blue-600 hover:underline">
                  care@revent.store
                </a>
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default RegistrationSuccess;
