import { useState, useRef } from "react";
import { Link } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import MainLayout from "@/components/layout/MainLayout";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertCircle, CheckCircle2, Clock, FileText, Upload } from "lucide-react";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";

interface Document {
  id: number;
  userId: number;
  documentType: string;
  filePath: string;
  status: string;
  uploadDate: string;
  approvalDate: string | null;
  rejectionReason: string | null;
  adminNotes: string | null;
}

const DocumentUpload = () => {
  const { isAuthenticated, user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [documentType, setDocumentType] = useState<string>("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [notes, setNotes] = useState<string>("");
  const [expiryDate, setExpiryDate] = useState<string>("");
  const [formKey, setFormKey] = useState<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Query to fetch user's existing documents
  const { data: documents, isLoading } = useQuery({
    queryKey: ['/api/documents/user'],
    enabled: isAuthenticated,
  });

  // Mutation to upload a new document
  const uploadMutation = useMutation({
    mutationFn: async (formData: FormData) => {
      const response = await fetch('/api/documents/upload', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Upload failed');
      }

      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Document Uploaded",
        description: "Your document has been successfully submitted for verification.",
        variant: "default",
      });

      // Reset form
      setDocumentType("");
      setSelectedFile(null);
      setNotes("");
      setExpiryDate("");
      setFormKey(prev => prev + 1);

      // Clear file input using ref
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      // Invalidate documents query to refresh the list
      queryClient.invalidateQueries({ queryKey: ['/api/documents/user'] });
    },
    onError: (error: any) => {
      toast({
        title: "Upload Failed",
        description: error.message || "There was an error uploading your document. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!documentType) {
      toast({
        title: "Validation Error",
        description: "Please select a document type.",
        variant: "destructive",
      });
      return;
    }

    if (!selectedFile) {
      toast({
        title: "Validation Error",
        description: "Please select a file to upload.",
        variant: "destructive",
      });
      return;
    }

    // Check if document type already exists and is not rejected
    const existingDocument = documents?.find(
      (doc: Document) => doc.documentType === documentType
    );

    if (existingDocument && existingDocument.status !== "rejected") {
      const statusText = existingDocument.status === "pending" ? "under review" : "approved";
      toast({
        title: "Document Already Exists",
        description: `You have already uploaded a ${documentType.replace('_', ' ')} document that is ${statusText}. Please contact support if you need to replace it.`,
        variant: "destructive",
      });
      return;
    }

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('documentType', documentType);
    formData.append('userId', user?.id?.toString() || '');
    if (notes) {
      formData.append('notes', notes);
    }
    if (expiryDate) {
      formData.append('expiryDate', expiryDate);
    }

    uploadMutation.mutate(formData);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
      if (!allowedTypes.includes(file.type)) {
        toast({
          title: "Invalid File Type",
          description: "Please upload only JPEG, PNG, or PDF files.",
          variant: "destructive",
        });
        return;
      }

      // Validate file size (5MB max)
      if (file.size > 5 * 1024 * 1024) {
        toast({
          title: "File Too Large",
          description: "Please upload a file smaller than 5MB.",
          variant: "destructive",
        });
        return;
      }

      setSelectedFile(file);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "approved":
        return <Badge className="bg-green-500"><CheckCircle2 className="h-3 w-3 mr-1" /> Approved</Badge>;
      case "rejected":
        return <Badge variant="destructive"><AlertCircle className="h-3 w-3 mr-1" /> Rejected</Badge>;
      default:
        return <Badge variant="outline" className="border-yellow-500 text-yellow-500"><Clock className="h-3 w-3 mr-1" /> Pending</Badge>;
    }
  };

  return (
    <MainLayout>
      <div className="container py-8 m-8">
        <h1 className="text-3xl font-bold mb-6">Document Verification</h1>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Upload Form */}
          <Card>
            <CardHeader>
              <CardTitle>Upload New Document</CardTitle>
              <CardDescription>
                We need these documents to verify your identity and business status.
                All documents will be reviewed by our team.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} key={formKey}>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Document Type</label>
                    <Select
                      value={documentType}
                      onValueChange={(value) => setDocumentType(value)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select document type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem 
                          value="trade_license" 
                          disabled={documents?.some((doc: Document) => doc.documentType === "trade_license" && doc.status !== "rejected")}
                        >
                          Trade License {documents?.some((doc: Document) => doc.documentType === "trade_license" && doc.status === "approved") && "(Approved)"} {documents?.some((doc: Document) => doc.documentType === "trade_license" && doc.status === "pending") && "(Under Review)"} {documents?.some((doc: Document) => doc.documentType === "trade_license" && doc.status === "rejected") && "(Rejected - Can Re-upload)"}
                        </SelectItem>
                        <SelectItem 
                          value="vat_certificate"
                          disabled={documents?.some((doc: Document) => doc.documentType === "vat_certificate" && doc.status !== "rejected")}
                        >
                          VAT Certificate {documents?.some((doc: Document) => doc.documentType === "vat_certificate" && doc.status === "approved") && "(Approved)"} {documents?.some((doc: Document) => doc.documentType === "vat_certificate" && doc.status === "pending") && "(Under Review)"} {documents?.some((doc: Document) => doc.documentType === "vat_certificate" && doc.status === "rejected") && "(Rejected - Can Re-upload)"}
                        </SelectItem>
                        <SelectItem 
                          value="bank_statement"
                          disabled={documents?.some((doc: Document) => doc.documentType === "bank_statement" && doc.status !== "rejected")}
                        >
                          Bank Statement {documents?.some((doc: Document) => doc.documentType === "bank_statement" && doc.status === "approved") && "(Approved)"} {documents?.some((doc: Document) => doc.documentType === "bank_statement" && doc.status === "pending") && "(Under Review)"} {documents?.some((doc: Document) => doc.documentType === "bank_statement" && doc.status === "rejected") && "(Rejected - Can Re-upload)"}
                        </SelectItem>
                        <SelectItem 
                          value="id_card_front"
                          disabled={documents?.some((doc: Document) => doc.documentType === "id_card_front" && doc.status !== "rejected")}
                        >
                          ID Card (Front) {documents?.some((doc: Document) => doc.documentType === "id_card_front" && doc.status === "approved") && "(Approved)"} {documents?.some((doc: Document) => doc.documentType === "id_card_front" && doc.status === "pending") && "(Under Review)"} {documents?.some((doc: Document) => doc.documentType === "id_card_front" && doc.status === "rejected") && "(Rejected - Can Re-upload)"}
                        </SelectItem>
                        <SelectItem 
                          value="id_card_back"
                          disabled={documents?.some((doc: Document) => doc.documentType === "id_card_back" && doc.status !== "rejected")}
                        >
                          ID Card (Back) {documents?.some((doc: Document) => doc.documentType === "id_card_back" && doc.status === "approved") && "(Approved)"} {documents?.some((doc: Document) => doc.documentType === "id_card_back" && doc.status === "pending") && "(Under Review)"} {documents?.some((doc: Document) => doc.documentType === "id_card_back" && doc.status === "rejected") && "(Rejected - Can Re-upload)"}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">Upload Document</label>
                    <Input
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf"
                      onChange={handleFileChange}
                      className="cursor-pointer"
                      ref={fileInputRef}
                    />
                    {selectedFile && (
                      <p className="text-xs text-green-600 mt-1">
                        Selected: {selectedFile.name} ({(selectedFile.size / 1024 / 1024).toFixed(2)} MB)
                      </p>
                    )}
                    <p className="text-xs text-gray-500 mt-1">
                      Supported formats: JPEG, PNG, PDF (Max 5MB)
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">Document Expiry Date (Optional)</label>
                    <Input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      min={new Date().toISOString().split('T')[0]}
                      className="cursor-pointer"
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Select the expiry date for this document (if applicable)
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">Additional Notes (Optional)</label>
                    <Textarea
                      placeholder="Any additional information about this document"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </div>
                </div>

                <div className="mt-6">
                  <Button
                    type="submit"
                    disabled={uploadMutation.isPending}
                    className="w-full"
                  >
                    {uploadMutation.isPending ? (
                      <>
                        <div className="animate-spin w-4 h-4 border-2 border-current border-t-transparent rounded-full mr-2" />
                        Uploading...
                      </>
                    ) : (
                      <>
                        <Upload className="h-4 w-4 mr-2" />
                        Upload Document
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Document List */}
          <Card>
            <CardHeader>
              <CardTitle>Your Documents</CardTitle>
              <CardDescription>
                Track the status of your submitted documents
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="flex justify-center py-6">
                  <div className="animate-spin w-6 h-6 border-2 border-primary border-t-transparent rounded-full" />
                </div>
              ) : documents && documents.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Upload Date</TableHead>
                      <TableHead>Expiry Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {documents.map((doc: Document) => (
                      <TableRow key={doc.id}>
                        <TableCell className="font-medium">
                          <div className="flex items-center">
                            <FileText className="h-4 w-4 mr-2 text-gray-500" />
                            {doc.documentType.replace('_', ' ').charAt(0).toUpperCase() + doc.documentType.replace('_', ' ').slice(1)}
                          </div>
                        </TableCell>
                        <TableCell>{getStatusBadge(doc.status)}</TableCell>
                        <TableCell className="text-sm text-gray-500">
                          {new Date(doc.uploadDate).toLocaleDateString()}
                        </TableCell>
                        <TableCell className="text-sm text-gray-500">
                          {doc.expiryDate ? (
                            <span className={
                              new Date(doc.expiryDate) < new Date() 
                                ? "text-red-600 font-medium" 
                                : new Date(doc.expiryDate) < new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
                                ? "text-orange-600 font-medium"
                                : "text-gray-500"
                            }>
                              {new Date(doc.expiryDate).toLocaleDateString()}
                              {new Date(doc.expiryDate) < new Date() && " (Expired)"}
                              {new Date(doc.expiryDate) < new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) && 
                               new Date(doc.expiryDate) >= new Date() && " (Expires Soon)"}
                            </span>
                          ) : (
                            <span className="text-gray-400">No expiry</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <Alert>
                  <AlertCircle className="h-4 w-4 mr-2" />
                  <AlertTitle>No Documents</AlertTitle>
                  <AlertDescription>
                    You haven't uploaded any documents yet. Upload your first document to get verified.
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>

            {documents && documents.some((doc: Document) => doc.status === "rejected") && (
              <CardFooter className="border-t px-6 py-4">
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Some documents were rejected</AlertTitle>
                  <AlertDescription>
                    Please review the admin notes and resubmit the rejected documents.
                  </AlertDescription>
                </Alert>
              </CardFooter>
            )}
          </Card>
        </div>
      </div>
    </MainLayout>
  );
};

export default DocumentUpload;