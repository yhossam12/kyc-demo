
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Upload, FileText, X, Loader2, CheckCircle, SkipForward } from "lucide-react";

interface Step3Data {
  tradeLicense?: File;
  bankStatement?: File;
  vatCertificate?: File;
  tradeLicenseUrl?: string;
  bankStatementUrl?: string;
  vatCertificateUrl?: string;
  skipped?: boolean;
}

interface Step3BusinessDocsProps {
  data: Step3Data;
  onUpdate: (data: Partial<Step3Data>) => void;
  onComplete: () => void;
  onSkip: () => void;
  userId?: number;
  isLoading: boolean;
}

const Step3BusinessDocs = ({ data, onUpdate, onComplete, onSkip, userId, isLoading }: Step3BusinessDocsProps) => {
  const [uploadProgress, setUploadProgress] = useState<{
    tradeLicense?: number;
    bankStatement?: number;
    vatCertificate?: number;
  }>({});
  const { toast } = useToast();

  const documentTypes = [
    {
      key: 'tradeLicense',
      label: 'Trade License',
      description: 'Your business trade license document'
    },
    {
      key: 'bankStatement',
      label: 'Bank Statement',
      description: 'Recent bank statement (last 3 months)'
    },
    {
      key: 'vatCertificate',
      label: 'VAT Certificate',
      description: 'VAT registration certificate (if applicable)'
    }
  ] as const;

  const handleFileUpload = async (file: File, type: string) => {
    if (!userId) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "User ID is required.",
      });
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('documentType', type);
    formData.append('userId', userId.toString());

    // If there's an existing file URL, send it so the backend can delete the old file
    const oldFileUrl = data[`${type}Url` as keyof Step3Data] as string;
    if (oldFileUrl) {
      formData.append('oldFileUrl', oldFileUrl);
    }

    try {
      setUploadProgress(prev => ({ ...prev, [type]: 0 }));

      // Simulate progress animation
      const progressInterval = setInterval(() => {
        setUploadProgress(prev => {
          const currentProgress = prev[type as keyof typeof prev] || 0;
          if (currentProgress < 90) {
            return { ...prev, [type]: currentProgress + 10 };
          }
          return prev;
        });
      }, 200);

      const response = await fetch('/api/auth/register-step3', {
        method: 'POST',
        body: formData,
      });

      clearInterval(progressInterval);

      if (!response.ok) {
        throw new Error('Upload failed');
      }

      const result = await response.json();
      
      // Update state with URL (file already set in handleFileSelect)
      onUpdate({
        [`${type}Url`]: result.fileUrl,
      });

      setUploadProgress(prev => ({ ...prev, [type]: 100 }));

      toast({
        title: "Upload Successful",
        description: `${documentTypes.find(d => d.key === type)?.label} uploaded successfully.`,
      });

      // Clear progress after a short delay
      setTimeout(() => {
        setUploadProgress(prev => ({ ...prev, [type]: undefined }));
      }, 2000);

    } catch (error) {
      console.error('Upload error:', error);
      setUploadProgress(prev => ({ ...prev, [type]: undefined }));
      toast({
        variant: "destructive",
        title: "Upload Failed",
        description: `Failed to upload ${documentTypes.find(d => d.key === type)?.label}. Please try again.`,
      });
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, type: string) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
      if (!allowedTypes.includes(file.type)) {
        toast({
          variant: "destructive",
          title: "Invalid File Type",
          description: "Please upload JPG, PNG, or PDF files only.",
        });
        return;
      }

      // Validate file size (10MB max)
      if (file.size > 10 * 1024 * 1024) {
        toast({
          variant: "destructive",
          title: "File Too Large",
          description: "Please upload files smaller than 10MB.",
        });
        return;
      }

      // Update file in state immediately so progress can show
      onUpdate({
        [type]: file,
      });

      handleFileUpload(file, type);
    }
  };

  const removeFile = async (type: string) => {
    const fileUrl = data[`${type}Url` as keyof Step3Data] as string;
    
    // Delete from backend if file exists
    if (fileUrl) {
      try {
        const response = await fetch('/api/auth/delete-registration-document', {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ fileUrl }),
        });

        if (!response.ok) {
          throw new Error('Delete failed');
        }

        const docLabel = documentTypes.find(d => d.key === type)?.label;
        toast({
          title: "File Removed",
          description: `${docLabel} removed successfully.`,
        });
      } catch (error) {
        console.error('Delete error:', error);
        toast({
          variant: "destructive",
          title: "Delete Failed",
          description: `Failed to remove file. Please try again.`,
        });
        return; // Don't update state if delete failed
      }
    }

    // Update state to remove file
    onUpdate({
      [type]: undefined,
      [`${type}Url`]: undefined,
    });
  };

  const hasAnyDocuments = () => {
    return !!(data.tradeLicense || data.bankStatement || data.vatCertificate);
  };

  const FileUploadArea = ({ 
    type, 
    file, 
    progress, 
    label, 
    description 
  }: { 
    type: string; 
    file?: File; 
    progress?: number; 
    label: string; 
    description: string; 
  }) => {
    const hasFile = !!file;
    const isUploading = progress !== undefined && progress < 100;

    return (
      <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-gray-400 transition-colors">
        <input
          type="file"
          id={type}
          accept="image/*,.pdf"
          onChange={(e) => handleFileSelect(e, type)}
          className="hidden"
          disabled={isUploading}
        />
        
        {hasFile ? (
          <div className="space-y-2">
            <div className="flex items-center justify-center">
              {isUploading ? (
                <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
              ) : (
                <CheckCircle className="w-8 h-8 text-green-500" />
              )}
            </div>
            <p className="font-medium text-gray-900">{file.name}</p>
            <p className="text-sm text-gray-500">
              {(file.size / 1024 / 1024).toFixed(2)} MB
            </p>
            {isUploading && (
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div 
                  className="bg-blue-500 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            )}
            {!isUploading && (
              <div className="flex gap-2 justify-center">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => document.getElementById(type)?.click()}
                >
                  Replace
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => removeFile(type)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            )}
          </div>
        ) : (
          <label
            htmlFor={type}
            className="cursor-pointer block"
          >
            <Upload className="w-8 h-8 text-gray-400 mx-auto mb-2" />
            <p className="font-medium text-gray-900 mb-1">{label}</p>
            <p className="text-sm text-gray-500 mb-2">{description}</p>
            <p className="text-sm text-blue-600">Click to upload</p>
            <p className="text-xs text-gray-400 mt-1">
              JPG, PNG, or PDF • Max 10MB
            </p>
          </label>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="text-center mb-6">
        <FileText className="w-12 h-12 text-blue-500 mx-auto mb-2" />
        <h3 className="text-lg font-semibold text-gray-900">Business Documents</h3>
        <p className="text-gray-600">
          Upload your business documents to complete verification (optional)
        </p>
      </div>

      <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 mb-6">
        <div className="flex items-start">
          <div className="flex-shrink-0 mr-3">
            <div className="w-5 h-5 rounded-full bg-orange-400 text-white flex items-center justify-center text-xs font-bold">
              !
            </div>
          </div>
          <div>
            <h4 className="font-medium text-orange-900 mb-1">Optional Step</h4>
            <p className="text-sm text-orange-800">
              You can skip this step and upload these documents later from your account dashboard. 
              However, uploading them now will speed up the verification process.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-6">
        {documentTypes.map(({ key, label, description }) => (
          <div key={key}>
            <Label className="text-base font-medium mb-3 block">
              {label} (Optional)
            </Label>
            <FileUploadArea 
              type={key}
              file={data[key as keyof Step3Data] as File}
              progress={uploadProgress[key as keyof typeof uploadProgress]}
              label={label}
              description={description}
            />
          </div>
        ))}
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h4 className="font-medium text-blue-900 mb-2">Document Guidelines:</h4>
        <ul className="text-sm text-blue-800 space-y-1">
          <li>• All documents should be current and valid</li>
          <li>• Images must be clear and readable</li>
          <li>• Bank statements should be from the last 3 months</li>
          <li>• VAT certificate only required if your business is VAT registered</li>
        </ul>
      </div>

      <div className="flex gap-4 pt-4">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          onClick={onSkip}
          disabled={isLoading}
        >
          <SkipForward className="w-4 h-4 mr-2" />
          Skip This Step
        </Button>
        
        <Button
          type="button"
          className="flex-1"
          onClick={onComplete}
          disabled={isLoading || Object.values(uploadProgress).some(p => p !== undefined && p < 100)}
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Creating Account...
            </>
          ) : (
            `Complete Registration${hasAnyDocuments() ? ' with Documents' : ''}`
          )}
        </Button>
      </div>

      <div className="text-sm text-gray-600">
        <p>
          {hasAnyDocuments() 
            ? "Your documents will be reviewed within 1-2 business days. You'll receive an email notification once the review is complete."
            : "You can upload these documents later from your account settings if needed."
          }
        </p>
      </div>
    </div>
  );
};

export default Step3BusinessDocs;
