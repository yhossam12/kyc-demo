import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Upload, FileText, X, Loader2, CheckCircle } from "lucide-react";

interface Step2Data {
  idCardFront?: File;
  idCardBack?: File;
  idCardFrontUrl?: string;
  idCardBackUrl?: string;
}

interface Step2IdentityProps {
  data: Step2Data;
  onUpdate: (data: Partial<Step2Data>) => void;
  onNext: () => void;
  tempId?: string;
  userId?: number;
}

const Step2Identity = ({ data, onUpdate, onNext, tempId, userId }: Step2IdentityProps) => {
  const [isLoading, setIsLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{front?: number, back?: number}>({});
  const { toast } = useToast();

  const handleFileUpload = async (file: File, type: 'front' | 'back') => {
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
    formData.append('documentType', `id_card_${type}`);
    formData.append('userId', userId.toString());

    // If there's an existing file URL, send it so the backend can delete the old file
    const oldFileUrl = type === 'front' ? data.idCardFrontUrl : data.idCardBackUrl;
    if (oldFileUrl) {
      formData.append('oldFileUrl', oldFileUrl);
    }

    try {
      setUploadProgress(prev => ({ ...prev, [type]: 0 }));

      // Simulate progress animation
      const progressInterval = setInterval(() => {
        setUploadProgress(prev => {
          const currentProgress = prev[type] || 0;
          if (currentProgress < 90) {
            return { ...prev, [type]: currentProgress + 10 };
          }
          return prev;
        });
      }, 200);

      const response = await fetch('/api/auth/register-step2', {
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
        [`idCard${type.charAt(0).toUpperCase() + type.slice(1)}Url`]: result.fileUrl,
      });

      setUploadProgress(prev => ({ ...prev, [type]: 100 }));

      toast({
        title: "Upload Successful",
        description: `ID Card ${type} uploaded successfully.`,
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
        description: `Failed to upload ID Card ${type}. Please try again.`,
      });
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, type: 'front' | 'back') => {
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
        [`idCard${type.charAt(0).toUpperCase() + type.slice(1)}`]: file,
      });

      handleFileUpload(file, type);
    }
  };

  const removeFile = async (type: 'front' | 'back') => {
    const fileUrl = type === 'front' ? data.idCardFrontUrl : data.idCardBackUrl;
    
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

        toast({
          title: "File Removed",
          description: `ID Card ${type} removed successfully.`,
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
      [`idCard${type.charAt(0).toUpperCase() + type.slice(1)}`]: undefined,
      [`idCard${type.charAt(0).toUpperCase() + type.slice(1)}Url`]: undefined,
    });
  };

  const handleNext = () => {
    if (!data.idCardFront || !data.idCardBack) {
      toast({
        variant: "destructive",
        title: "Missing Documents",
        description: "Please upload both front and back of your ID card.",
      });
      return;
    }
    onNext();
  };

  const FileUploadArea = ({ type, file, progress }: { type: 'front' | 'back', file?: File, progress?: number }) => {
    const hasFile = !!file;
    const isUploading = progress !== undefined && progress < 100;

    return (
      <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-gray-400 transition-colors">
        <input
          type="file"
          id={`idCard${type.charAt(0).toUpperCase() + type.slice(1)}`}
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
                  onClick={() => document.getElementById(`idCard${type.charAt(0).toUpperCase() + type.slice(1)}`)?.click()}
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
            htmlFor={`idCard${type.charAt(0).toUpperCase() + type.slice(1)}`}
            className="cursor-pointer block"
          >
            <Upload className="w-8 h-8 text-gray-400 mx-auto mb-2" />
            <p className="font-medium text-gray-900 mb-1">
              Upload ID Card {type.charAt(0).toUpperCase() + type.slice(1)}
            </p>
            <p className="text-sm text-gray-500">
              Click to browse or drag and drop
            </p>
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
        <h3 className="text-lg font-semibold text-gray-900">Identity Verification</h3>
        <p className="text-gray-600">
          Please upload clear photos of both sides of your government-issued ID card
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <Label className="text-base font-medium mb-3 block">
            ID Card Front *
          </Label>
          <FileUploadArea 
            type="front" 
            file={data.idCardFront} 
            progress={uploadProgress.front}
          />
        </div>

        <div>
          <Label className="text-base font-medium mb-3 block">
            ID Card Back *
          </Label>
          <FileUploadArea 
            type="back" 
            file={data.idCardBack} 
            progress={uploadProgress.back}
          />
        </div>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h4 className="font-medium text-blue-900 mb-2">Document Requirements:</h4>
        <ul className="text-sm text-blue-800 space-y-1">
          <li>• Images must be clear and readable</li>
          <li>• All corners of the ID must be visible</li>
          <li>• No glare or shadows covering text</li>
          <li>• Accepted formats: JPG, PNG, PDF</li>
          <li>• Maximum file size: 10MB per file</li>
        </ul>
      </div>

      <div className="pt-4">
        <Button
          type="button"
          className="w-full"
          onClick={handleNext}
          disabled={!data.idCardFront || !data.idCardBack || Object.values(uploadProgress).some(p => p !== undefined && p < 100)}
        >
          Continue to Business Documents
        </Button>
      </div>

      <div className="text-sm text-gray-600">
        <p>
          Your documents will be securely stored and reviewed by our verification team.
          This process typically takes 1-2 business days.
        </p>
      </div>
    </div>
  );
};

export default Step2Identity;