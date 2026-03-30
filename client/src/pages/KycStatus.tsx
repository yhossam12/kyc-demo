/**
 * KycStatus.tsx — Customer-Facing Live Status Page
 *
 * DESIGN DECISIONS:
 * - This replaces the old "We'll review your documents" dead-end.
 * - Uses @tanstack/react-query for polling (already in the codebase).
 * - Polls GET /api/kyc/status/:userId every 30 seconds while processing.
 * - Stops polling when status = 'completed' or 'failed'.
 * - Uses shadcn/ui components (Card, Badge, Button, Progress) — already installed.
 * - Three terminal states: Approved, Under Review, Declined (per spec Section 7).
 *
 * ROUTE: /kyc-status (add one entry to client/src/App.tsx)
 *   <Route path="/kyc-status" element={<KycStatus />} />
 */

import { useQuery } from '@tanstack/react-query';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/hooks/useAuth'; // adjust to your auth hook
import {
  CheckCircle2,
  Clock,
  XCircle,
  FileSearch,
  Loader2,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface KycStatusResponse {
  assessmentId?: number;
  status: 'not_started' | 'processing' | 'completed' | 'failed';
  recommendation?: 'auto_approve' | 'manual_review' | 'auto_decline';
  documentResults?: Record<string, string>;
  adminOverride?: boolean;
  createdAt?: string;
  completedAt?: string;
  message?: string;
}

// ---------------------------------------------------------------------------
// Document status display helper
// ---------------------------------------------------------------------------

const DOC_LABELS: Record<string, string> = {
  id_card_front: 'ID Card (Front)',
  id_card_back: 'ID Card (Back)',
  trade_license: 'Trade License',
  vat_certificate: 'VAT Certificate',
  bank_statement: 'Bank Statement',
  passport: 'Passport',
};

function DocStatusLine({
  docType,
  status,
}: {
  docType: string;
  status: string;
}) {
  const label = DOC_LABELS[docType] ?? docType;
  const isValid = status === 'valid';
  const isExpired = status === 'expired';
  const isProcessing =
    status === 'processing' || status === 'unreadable' || status === 'pending';

  return (
    <div className="flex items-center gap-2 py-1">
      {isValid && <CheckCircle2 className="w-4 h-4 text-green-500" />}
      {isExpired && <XCircle className="w-4 h-4 text-red-500" />}
      {isProcessing && <Loader2 className="w-4 h-4 text-yellow-500 animate-spin" />}
      {status === 'expiring_soon' && (
        <AlertTriangle className="w-4 h-4 text-yellow-500" />
      )}
      <span className="text-sm">
        {label} — <span className="capitalize">{status.replace('_', ' ')}</span>
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function KycStatus() {
  const { user } = useAuth(); // adjust to your auth context
  const userId = user?.id;

  const { data, isLoading, isError } = useQuery<KycStatusResponse>({
    queryKey: ['kyc-status', userId],
    queryFn: async () => {
      const res = await fetch(`/api/kyc/status/${userId}`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to fetch KYC status');
      return res.json();
    },
    enabled: !!userId,
    refetchInterval: (query) => {
      // Poll every 30s while processing; stop when completed/failed
      const status = query.state.data?.status;
      if (status === 'processing' || status === 'not_started') return 30_000;
      return false;
    },
  });

  // ── Loading state ──────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // ── Error state ────────────────────────────────────────────────
  if (isError || !data) {
    return (
      <div className="max-w-lg mx-auto mt-12 p-6">
        <Card>
          <CardContent className="pt-6 text-center">
            <AlertTriangle className="w-12 h-12 text-yellow-500 mx-auto mb-4" />
            <p className="text-muted-foreground">
              Unable to load verification status. Please try refreshing the page.
            </p>
            <Button
              className="mt-4"
              onClick={() => window.location.reload()}
            >
              Refresh
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── Processing state ───────────────────────────────────────────
  if (data.status === 'processing' || data.status === 'not_started') {
    return (
      <div className="max-w-lg mx-auto mt-12 p-6">
        <Card>
          <CardHeader className="text-center">
            <FileSearch className="w-12 h-12 text-blue-500 mx-auto mb-2" />
            <CardTitle>We're verifying your documents</CardTitle>
            <CardDescription>
              This usually takes 2–3 minutes. You can stay on this page or come
              back later.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Progress value={33} className="mb-6" />

            {/* Show per-document status if available */}
            {data.documentResults && (
              <div className="space-y-1 mb-4">
                {Object.entries(data.documentResults).map(
                  ([docType, status]) => (
                    <DocStatusLine
                      key={docType}
                      docType={docType}
                      status={status as string}
                    />
                  ),
                )}
              </div>
            )}

            <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" />
              Analysing documents...
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── Completed: Auto-Approved ───────────────────────────────────
  if (
    data.status === 'completed' &&
    data.recommendation === 'auto_approve'
  ) {
    return (
      <div className="max-w-lg mx-auto mt-12 p-6">
        <Card className="border-green-200 bg-green-50/50">
          <CardHeader className="text-center">
            <ShieldCheck className="w-16 h-16 text-green-500 mx-auto mb-2" />
            <CardTitle className="text-green-700 text-2xl">
              You're Verified!
            </CardTitle>
            <CardDescription className="text-green-600">
              All documents approved automatically. Your account is fully active.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center">
            <Button
              size="lg"
              className="bg-green-600 hover:bg-green-700"
              onClick={() => (window.location.href = '/products')}
            >
              Start Shopping →
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── Completed: Manual Review ───────────────────────────────────
  if (
    data.status === 'completed' &&
    data.recommendation === 'manual_review'
  ) {
    return (
      <div className="max-w-lg mx-auto mt-12 p-6">
        <Card className="border-yellow-200 bg-yellow-50/50">
          <CardHeader className="text-center">
            <Clock className="w-16 h-16 text-yellow-500 mx-auto mb-2" />
            <CardTitle className="text-yellow-700 text-2xl">
              Under Review
            </CardTitle>
            <CardDescription className="text-yellow-600">
              Your documents are being reviewed by our team. You'll hear from us
              within 24 hours via email.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center">
            <Button
              variant="outline"
              onClick={() => (window.location.href = '/contact')}
            >
              Book a Call if Urgent
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── Completed: Declined ────────────────────────────────────────
  if (
    data.status === 'completed' &&
    data.recommendation === 'auto_decline'
  ) {
    return (
      <div className="max-w-lg mx-auto mt-12 p-6">
        <Card className="border-red-200 bg-red-50/50">
          <CardHeader className="text-center">
            <XCircle className="w-16 h-16 text-red-500 mx-auto mb-2" />
            <CardTitle className="text-red-700 text-2xl">
              Verification Unsuccessful
            </CardTitle>
          </CardHeader>
          <CardContent>
            {/* Show per-document results */}
            {data.documentResults && (
              <div className="mb-4 p-4 bg-white rounded-lg border">
                {Object.entries(data.documentResults).map(
                  ([docType, status]) => (
                    <DocStatusLine
                      key={docType}
                      docType={docType}
                      status={status as string}
                    />
                  ),
                )}
              </div>
            )}

            <p className="text-sm text-muted-foreground text-center mb-6">
              You can re-upload corrected documents or contact us if you believe
              this is an error.
            </p>

            <div className="flex gap-3 justify-center">
              <Button
                onClick={() =>
                  (window.location.href = '/documents/upload')
                }
              >
                Re-upload Documents
              </Button>
              <Button
                variant="outline"
                onClick={() => (window.location.href = '/contact')}
              >
                Contact Us
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── Failed state (assessment errored — treat as manual review) ─
  return (
    <div className="max-w-lg mx-auto mt-12 p-6">
      <Card className="border-yellow-200 bg-yellow-50/50">
        <CardHeader className="text-center">
          <Clock className="w-16 h-16 text-yellow-500 mx-auto mb-2" />
          <CardTitle className="text-yellow-700">
            Under Manual Review
          </CardTitle>
          <CardDescription className="text-yellow-600">
            Our automated system needs a human to review your documents.
            You'll hear from us within 24 hours via email.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-center">
          <Button
            variant="outline"
            onClick={() => (window.location.href = '/contact')}
          >
            Contact Us
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
