/**
 * KycAssessmentPanel.tsx — Admin KYC Analysis Panel
 *
 * DESIGN DECISIONS:
 * - This is a STANDALONE component that receives `userId` as a prop.
 *   The existing DocumentManagement.tsx just imports and renders it
 *   next to each user's document list — minimal change to that file.
 *
 * - Fetches its own data via GET /api/kyc/assessment/:assessmentId.
 *   Does NOT rely on parent component passing assessment data.
 *
 * - Override buttons (Approve/Reject) call POST /api/kyc/override
 *   and invalidate the query to refresh instantly.
 *
 * - Collapsible by default to avoid cluttering the DocumentManagement page.
 *
 * - Uses shadcn/ui components matching the existing codebase style.
 *
 * INTEGRATION:
 * In DocumentManagement.tsx, add:
 *   import KycAssessmentPanel from './KycAssessmentPanel';
 *   // Inside each user's expanded section:
 *   <KycAssessmentPanel userId={user.id} />
 */

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Shield,
  Building2,
  Globe,
  FileText,
  Loader2,
} from 'lucide-react';

// ---------------------------------------------------------------------------
// Types (matching the kyc_assessments table shape)
// ---------------------------------------------------------------------------

interface KycAssessment {
  id: number;
  userId: number;
  overallScore: number | null;
  recommendation: string | null;
  status: string;
  documentValidityScore: number | null;
  businessHealthScore: number | null;
  socialPresenceScore: number | null;
  documentExpiryResults: Record<string, string> | null;
  bankStatementAnalysis: {
    avgMonthlyBalance: number;
    trend: string;
    redFlags: string[];
    currency: string;
  } | null;
  socialMediaFindings: {
    website: string | null;
    linkedin: string | null;
    instagram: string | null;
    googleBusiness: boolean;
    sources: string[];
  } | null;
  businessName: string | null;
  ownerName: string | null;
  riskFlags: string[] | null;
  adminOverride: boolean | null;
  adminOverrideBy: number | null;
  adminOverrideReason: string | null;
  adminOverrideAt: string | null;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Score badge component
// ---------------------------------------------------------------------------

/**
 * Inline badge shown next to user name in DocumentManagement list.
 * Export this separately so DocumentManagement can use it in the user row.
 *
 * Usage: <KycScoreBadge userId={user.id} />
 */
export function KycScoreBadge({ userId }: { userId: number }) {
  const { data, isLoading } = useQuery<KycAssessment>({
    queryKey: ['kyc-status-badge', userId],
    queryFn: async () => {
      const res = await fetch(`/api/kyc/status/${userId}`, {
        credentials: 'include',
      });
      if (!res.ok) return null;
      return res.json();
    },
  });

  if (isLoading) return null;

  if (!data || data.status === 'processing') {
    return (
      <Badge variant="secondary" className="ml-2 text-xs">
        Awaiting KYC
      </Badge>
    );
  }

  if (data.status === 'failed') {
    return (
      <Badge variant="secondary" className="ml-2 text-xs">
        KYC Failed
      </Badge>
    );
  }

  const score = data.overallScore;
  if (score === null) return null;

  if (data.recommendation === 'auto_approve') {
    return (
      <Badge className="ml-2 text-xs bg-green-100 text-green-700 hover:bg-green-200">
        Score: {score} ✅
      </Badge>
    );
  }
  if (data.recommendation === 'manual_review') {
    return (
      <Badge className="ml-2 text-xs bg-yellow-100 text-yellow-700 hover:bg-yellow-200">
        Score: {score} ⚠️
      </Badge>
    );
  }
  if (data.recommendation === 'auto_decline') {
    return (
      <Badge className="ml-2 text-xs bg-red-100 text-red-700 hover:bg-red-200">
        Score: {score} ❌
      </Badge>
    );
  }

  return null;
}

// ---------------------------------------------------------------------------
// Score bar component
// ---------------------------------------------------------------------------

function ScoreBar({ label, score, icon }: { label: string; score: number; icon: React.ReactNode }) {
  const getColor = (s: number) => {
    if (s >= 80) return 'bg-green-500';
    if (s >= 60) return 'bg-yellow-500';
    return 'bg-red-500';
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <div className="flex items-center gap-2">
          {icon}
          <span className="font-medium">{label}</span>
        </div>
        <span className="font-semibold">{score}/100</span>
      </div>
      <div className="w-full bg-gray-200 rounded-full h-2">
        <div
          className={`h-2 rounded-full transition-all ${getColor(score)}`}
          style={{ width: `${score}%` }}
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Panel Component
// ---------------------------------------------------------------------------

interface Props {
  userId: number;
}

export default function KycAssessmentPanel({ userId }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideDialogOpen, setOverrideDialogOpen] = useState(false);
  const [overrideAction, setOverrideAction] = useState<'approve' | 'reject'>(
    'approve',
  );

  const queryClient = useQueryClient();

  // Fetch assessment data
  const { data: statusData } = useQuery({
    queryKey: ['kyc-status-badge', userId],
    queryFn: async () => {
      const res = await fetch(`/api/kyc/status/${userId}`, {
        credentials: 'include',
      });
      if (!res.ok) return null;
      return res.json() as Promise<KycAssessment>;
    },
  });

  const { data: assessment, isLoading } = useQuery<KycAssessment | null>({
    queryKey: ['kyc-assessment-detail', statusData?.id],
    queryFn: async () => {
      if (!statusData?.id) return null;
      const res = await fetch(`/api/kyc/assessment/${statusData.id}`, {
        credentials: 'include',
      });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!statusData?.id && isOpen,
  });

  // Override mutation
  const overrideMutation = useMutation({
    mutationFn: async ({
      decision,
      reason,
    }: {
      decision: 'approve' | 'reject';
      reason: string;
    }) => {
      const res = await fetch(`/api/kyc/override/${assessment!.id}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, reason }),
      });
      if (!res.ok) throw new Error('Override failed');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kyc-status-badge', userId] });
      queryClient.invalidateQueries({
        queryKey: ['kyc-assessment-detail'],
      });
      setOverrideDialogOpen(false);
      setOverrideReason('');
    },
  });

  if (!statusData || statusData.status === 'not_started') return null;

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen} className="mt-4">
      <CollapsibleTrigger asChild>
        <Button variant="ghost" className="w-full justify-between p-3 h-auto">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4" />
            <span className="font-medium">KYC Assessment</span>
            {statusData.overallScore !== null && (
              <span className="text-sm text-muted-foreground">
                Score: {statusData.overallScore}/100
              </span>
            )}
          </div>
          {isOpen ? (
            <ChevronDown className="w-4 h-4" />
          ) : (
            <ChevronRight className="w-4 h-4" />
          )}
        </Button>
      </CollapsibleTrigger>

      <CollapsibleContent>
        <Card className="mt-2">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">
                Overall Score: {assessment?.overallScore ?? '...'}/100
              </CardTitle>
              {assessment?.recommendation && (
                <Badge
                  variant={
                    assessment.recommendation === 'auto_approve'
                      ? 'default'
                      : 'destructive'
                  }
                  className={
                    assessment.recommendation === 'manual_review'
                      ? 'bg-yellow-100 text-yellow-700'
                      : ''
                  }
                >
                  {assessment.recommendation.replace('_', ' ').toUpperCase()}
                </Badge>
              )}
            </div>
            {assessment?.adminOverride && (
              <Badge variant="outline" className="w-fit text-xs mt-1">
                Admin Override: {assessment.adminOverrideReason}
              </Badge>
            )}
          </CardHeader>

          <CardContent className="space-y-6">
            {isLoading ? (
              <div className="flex justify-center py-4">
                <Loader2 className="w-6 h-6 animate-spin" />
              </div>
            ) : assessment ? (
              <>
                {/* Component Scores */}
                <div className="space-y-3">
                  <ScoreBar
                    label="Documents"
                    score={assessment.documentValidityScore ?? 0}
                    icon={<FileText className="w-4 h-4 text-blue-500" />}
                  />
                  <ScoreBar
                    label="Business Health"
                    score={assessment.businessHealthScore ?? 0}
                    icon={<Building2 className="w-4 h-4 text-purple-500" />}
                  />
                  <ScoreBar
                    label="Social Presence"
                    score={assessment.socialPresenceScore ?? 0}
                    icon={<Globe className="w-4 h-4 text-cyan-500" />}
                  />
                </div>

                {/* Document Expiry Details */}
                {assessment.documentExpiryResults && (
                  <div>
                    <h4 className="text-sm font-semibold mb-2 flex items-center gap-1">
                      <FileText className="w-4 h-4" /> Document Results
                    </h4>
                    <div className="space-y-1 text-sm">
                      {Object.entries(assessment.documentExpiryResults).map(
                        ([docType, status]) => (
                          <div
                            key={docType}
                            className="flex items-center gap-2"
                          >
                            {status === 'valid' && (
                              <CheckCircle2 className="w-3 h-3 text-green-500" />
                            )}
                            {status === 'expired' && (
                              <XCircle className="w-3 h-3 text-red-500" />
                            )}
                            {status === 'expiring_soon' && (
                              <AlertTriangle className="w-3 h-3 text-yellow-500" />
                            )}
                            {status === 'unreadable' && (
                              <AlertTriangle className="w-3 h-3 text-gray-400" />
                            )}
                            <span>{docType.replace(/_/g, ' ')}</span>
                            <span className="text-muted-foreground capitalize">
                              — {String(status).replace(/_/g, ' ')}
                            </span>
                          </div>
                        ),
                      )}
                    </div>
                  </div>
                )}

                {/* Bank Statement Analysis */}
                {assessment.bankStatementAnalysis && (
                  <div>
                    <h4 className="text-sm font-semibold mb-2 flex items-center gap-1">
                      <Building2 className="w-4 h-4" /> Business Health
                    </h4>
                    <div className="text-sm space-y-1">
                      <p>
                        Avg Monthly Balance:{' '}
                        {assessment.bankStatementAnalysis.currency}{' '}
                        {assessment.bankStatementAnalysis.avgMonthlyBalance?.toLocaleString()}
                      </p>
                      <p>
                        Trend:{' '}
                        <span className="capitalize">
                          {assessment.bankStatementAnalysis.trend}
                        </span>
                      </p>
                      {assessment.bankStatementAnalysis.redFlags?.length > 0 && (
                        <div className="mt-1">
                          {assessment.bankStatementAnalysis.redFlags.map(
                            (flag: string, i: number) => (
                              <p
                                key={i}
                                className="text-yellow-600 flex items-center gap-1"
                              >
                                <AlertTriangle className="w-3 h-3" /> {flag}
                              </p>
                            ),
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Social Presence */}
                {assessment.socialMediaFindings && (
                  <div>
                    <h4 className="text-sm font-semibold mb-2 flex items-center gap-1">
                      <Globe className="w-4 h-4" /> Social Presence
                    </h4>
                    <div className="text-sm space-y-1">
                      <p>
                        Website:{' '}
                        {assessment.socialMediaFindings.website ? (
                          <a
                            href={assessment.socialMediaFindings.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 underline"
                          >
                            {assessment.socialMediaFindings.website}
                          </a>
                        ) : (
                          <span className="text-muted-foreground">
                            Not found ⚠️
                          </span>
                        )}
                      </p>
                      <p>
                        LinkedIn:{' '}
                        {assessment.socialMediaFindings.linkedin ? (
                          <a
                            href={assessment.socialMediaFindings.linkedin}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 underline"
                          >
                            Found ✅
                          </a>
                        ) : (
                          <span className="text-muted-foreground">
                            Not found ⚠️
                          </span>
                        )}
                      </p>
                      <p>
                        Google Business:{' '}
                        {assessment.socialMediaFindings.googleBusiness
                          ? 'Found ✅'
                          : 'Not found ⚠️'}
                      </p>
                      <p>
                        Instagram:{' '}
                        {assessment.socialMediaFindings.instagram ? (
                          <a
                            href={assessment.socialMediaFindings.instagram}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 underline"
                          >
                            Found ✅
                          </a>
                        ) : (
                          <span className="text-muted-foreground">
                            Not found
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                )}

                {/* Risk Flags */}
                {assessment.riskFlags &&
                  (assessment.riskFlags as string[]).length > 0 && (
                    <div>
                      <h4 className="text-sm font-semibold mb-2 flex items-center gap-1 text-yellow-600">
                        <AlertTriangle className="w-4 h-4" /> Risk Flags
                      </h4>
                      <ul className="text-sm space-y-1">
                        {(assessment.riskFlags as string[]).map(
                          (flag, i) => (
                            <li
                              key={i}
                              className="text-yellow-700 flex items-start gap-1"
                            >
                              <span>•</span> {flag}
                            </li>
                          ),
                        )}
                      </ul>
                    </div>
                  )}

                {/* Admin Override Buttons */}
                <div className="flex gap-3 pt-2 border-t">
                  <Dialog
                    open={overrideDialogOpen}
                    onOpenChange={setOverrideDialogOpen}
                  >
                    <DialogTrigger asChild>
                      <Button
                        variant="default"
                        size="sm"
                        className="bg-green-600 hover:bg-green-700"
                        onClick={() => setOverrideAction('approve')}
                      >
                        <CheckCircle2 className="w-4 h-4 mr-1" /> Approve
                        Anyway
                      </Button>
                    </DialogTrigger>
                    <DialogTrigger asChild>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => setOverrideAction('reject')}
                      >
                        <XCircle className="w-4 h-4 mr-1" /> Reject
                      </Button>
                    </DialogTrigger>

                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>
                          {overrideAction === 'approve'
                            ? 'Approve Customer'
                            : 'Reject Customer'}
                        </DialogTitle>
                        <DialogDescription>
                          This will override the automated KYC decision. Please
                          provide a reason for the audit trail.
                        </DialogDescription>
                      </DialogHeader>
                      <Textarea
                        placeholder="Reason for override..."
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                      />
                      <DialogFooter>
                        <Button
                          variant="outline"
                          onClick={() => setOverrideDialogOpen(false)}
                        >
                          Cancel
                        </Button>
                        <Button
                          variant={
                            overrideAction === 'approve'
                              ? 'default'
                              : 'destructive'
                          }
                          onClick={() =>
                            overrideMutation.mutate({
                              decision: overrideAction,
                              reason: overrideReason,
                            })
                          }
                          disabled={
                            !overrideReason.trim() ||
                            overrideMutation.isPending
                          }
                        >
                          {overrideMutation.isPending ? (
                            <Loader2 className="w-4 h-4 animate-spin mr-1" />
                          ) : null}
                          Confirm{' '}
                          {overrideAction === 'approve' ? 'Approval' : 'Rejection'}
                        </Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Assessment data not available.
              </p>
            )}
          </CardContent>
        </Card>
      </CollapsibleContent>
    </Collapsible>
  );
}
