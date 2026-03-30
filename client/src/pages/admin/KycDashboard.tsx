/**
 * KycDashboard.tsx — Admin KYC Overview Page (Optional)
 *
 * DESIGN DECISIONS:
 * - Standalone page for admins to see ALL KYC assessments at a glance.
 * - Filterable by: score range, recommendation, status.
 * - Paginated (20 per page) to handle large customer bases.
 * - Links to individual user document pages for drill-down.
 * - Uses shadcn/ui Table, Select, Input, Badge components.
 *
 * ROUTE: /admin/kyc-dashboard
 *   Add to App.tsx: <Route path="/admin/kyc-dashboard" element={<KycDashboard />} />
 */

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader2, ChevronLeft, ChevronRight, Shield } from 'lucide-react';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface AssessmentRow {
  id: number;
  userId: number;
  overallScore: number | null;
  recommendation: string | null;
  status: string;
  businessName: string | null;
  ownerName: string | null;
  adminOverride: boolean | null;
  createdAt: string;
  assessmentCompletedAt: string | null;
}

interface DashboardResponse {
  assessments: AssessmentRow[];
  total: number;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function RecommendationBadge({ rec }: { rec: string | null }) {
  if (!rec) return <Badge variant="secondary">Pending</Badge>;

  const config: Record<string, { className: string; label: string }> = {
    auto_approve: {
      className: 'bg-green-100 text-green-700',
      label: 'Auto-Approved',
    },
    manual_review: {
      className: 'bg-yellow-100 text-yellow-700',
      label: 'Manual Review',
    },
    auto_decline: {
      className: 'bg-red-100 text-red-700',
      label: 'Declined',
    },
  };

  const c = config[rec] ?? { className: '', label: rec };

  return <Badge className={c.className}>{c.label}</Badge>;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const PAGE_SIZE = 20;

export default function KycDashboard() {
  const [page, setPage] = useState(0);
  const [recommendationFilter, setRecommendationFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [scoreMin, setScoreMin] = useState<string>('');
  const [scoreMax, setScoreMax] = useState<string>('');

  const queryParams = new URLSearchParams({
    limit: String(PAGE_SIZE),
    offset: String(page * PAGE_SIZE),
  });

  if (recommendationFilter !== 'all') {
    queryParams.set('recommendation', recommendationFilter);
  }
  if (statusFilter !== 'all') {
    queryParams.set('status', statusFilter);
  }
  if (scoreMin) queryParams.set('scoreMin', scoreMin);
  if (scoreMax) queryParams.set('scoreMax', scoreMax);

  const { data, isLoading } = useQuery<DashboardResponse>({
    queryKey: [
      'kyc-dashboard',
      page,
      recommendationFilter,
      statusFilter,
      scoreMin,
      scoreMax,
    ],
    queryFn: async () => {
      const res = await fetch(`/api/kyc/dashboard?${queryParams.toString()}`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to fetch dashboard');
      return res.json();
    },
  });

  const totalPages = Math.ceil((data?.total ?? 0) / PAGE_SIZE);

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Shield className="w-8 h-8 text-primary" />
        <div>
          <h1 className="text-2xl font-bold">KYC Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            {data?.total ?? 0} total assessments
          </p>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-wrap gap-4 items-end">
            <div className="space-y-1">
              <label className="text-xs font-medium">Recommendation</label>
              <Select
                value={recommendationFilter}
                onValueChange={(v) => {
                  setRecommendationFilter(v);
                  setPage(0);
                }}
              >
                <SelectTrigger className="w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="auto_approve">Auto-Approved</SelectItem>
                  <SelectItem value="manual_review">Manual Review</SelectItem>
                  <SelectItem value="auto_decline">Declined</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Status</label>
              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v);
                  setPage(0);
                }}
              >
                <SelectTrigger className="w-[150px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="processing">Processing</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Score Min</label>
              <Input
                type="number"
                min="0"
                max="100"
                className="w-[100px]"
                placeholder="0"
                value={scoreMin}
                onChange={(e) => {
                  setScoreMin(e.target.value);
                  setPage(0);
                }}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Score Max</label>
              <Input
                type="number"
                min="0"
                max="100"
                className="w-[100px]"
                placeholder="100"
                value={scoreMax}
                onChange={(e) => {
                  setScoreMax(e.target.value);
                  setPage(0);
                }}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="pt-6">
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ID</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>Business</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Result</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Override</TableHead>
                    <TableHead>Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.assessments ?? []).map((a) => (
                    <TableRow
                      key={a.id}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() =>
                        (window.location.href = `/admin/documents?userId=${a.userId}`)
                      }
                    >
                      <TableCell className="font-mono text-xs">
                        #{a.id}
                      </TableCell>
                      <TableCell>
                        <div className="text-sm font-medium">
                          {a.ownerName ?? `User #${a.userId}`}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">
                        {a.businessName ?? '—'}
                      </TableCell>
                      <TableCell>
                        <span
                          className={`font-semibold ${
                            (a.overallScore ?? 0) >= 90
                              ? 'text-green-600'
                              : (a.overallScore ?? 0) >= 70
                                ? 'text-yellow-600'
                                : 'text-red-600'
                          }`}
                        >
                          {a.overallScore ?? '—'}
                        </span>
                      </TableCell>
                      <TableCell>
                        <RecommendationBadge rec={a.recommendation} />
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs capitalize">
                          {a.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {a.adminOverride ? (
                          <Badge variant="outline" className="text-xs">
                            Overridden
                          </Badge>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {new Date(a.createdAt).toLocaleDateString()}
                      </TableCell>
                    </TableRow>
                  ))}
                  {(data?.assessments ?? []).length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={8}
                        className="text-center py-8 text-muted-foreground"
                      >
                        No assessments found matching filters.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-4">
                  <p className="text-sm text-muted-foreground">
                    Page {page + 1} of {totalPages}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page === 0}
                      onClick={() => setPage((p) => p - 1)}
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page >= totalPages - 1}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      <ChevronRight className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
