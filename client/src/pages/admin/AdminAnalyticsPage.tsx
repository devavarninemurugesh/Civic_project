import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, AlertTriangle, Clock, Gauge, RefreshCw, RotateCcw, TrendingUp } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { formatCategory, formatStatus, type AnalyticsData } from '@/types/complaint';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';

export function AdminAnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<AnalyticsData>('/api/analytics');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const categoryChart = (data?.byCategory ?? []).map((c) => ({
    name: formatCategory(c.category).split(' ')[0],
    Open: c.open,
    Resolved: c.resolved,
    Overdue: c.overdue,
  }));

  const areaChart = (data?.byArea ?? []).map((a) => ({
    name: a.area,
    Total: a.total,
    Open: a.open,
    Overdue: a.overdue,
  }));

  const statusChart = (data?.byStatus ?? []).map((s) => ({
    name: formatStatus(s.status),
    Count: s.count,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">SLA Analytics</h1>
          <p className="text-sm text-muted-foreground">
            Live performance indicators computed directly from PostgreSQL records.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadAnalytics()} disabled={loading}>
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-lg border border-border bg-card py-20">
          <Spinner label="Computing analytics" />
        </div>
      ) : error || !data ? (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-700" /> {error ?? 'No analytics available.'}
          </span>
          <Button variant="outline" size="sm" onClick={() => void loadAnalytics()}>
            Retry
          </Button>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Card>
              <CardHeader className="pb-1">
                <CardDescription className="flex items-center justify-between text-xs uppercase tracking-wide">
                  Open <Clock className="h-4 w-4 text-teal" />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-foreground">{data.summary.open}</p>
                <p className="text-xs text-muted-foreground">of {data.summary.total} total</p>
              </CardContent>
            </Card>
            <Card className={data.summary.overdue > 0 ? 'border-red-300 bg-red-50/40' : ''}>
              <CardHeader className="pb-1">
                <CardDescription className="flex items-center justify-between text-xs uppercase tracking-wide text-red-800">
                  Overdue <AlertTriangle className="h-4 w-4 text-red-700" />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-red-800">{data.summary.overdue}</p>
                <p className="text-xs text-red-700">past SLA deadline</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardDescription className="flex items-center justify-between text-xs uppercase tracking-wide">
                  Avg Resolution <Gauge className="h-4 w-4 text-navy" />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-foreground">
                  {data.summary.avgResolutionHours}h
                </p>
                <p className="text-xs text-muted-foreground">
                  {data.summary.resolvedCount} resolved/closed
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardDescription className="flex items-center justify-between text-xs uppercase tracking-wide">
                  On-Time Rate <TrendingUp className="h-4 w-4 text-emerald-700" />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-foreground">{data.summary.onTimeRate}%</p>
                <p className="text-xs text-muted-foreground">resolved within SLA</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardDescription className="flex items-center justify-between text-xs uppercase tracking-wide">
                  Reopen Rate <RotateCcw className="h-4 w-4 text-amber-700" />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-foreground">{data.summary.reopenRate}%</p>
                <p className="text-xs text-muted-foreground">
                  {data.summary.reopenedCount} reopened case(s)
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Complaints by Category</CardTitle>
                <CardDescription>Open, overdue, and resolved totals</CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#172B4D' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#172B4D' }} />
                    <Tooltip />
                    <Bar dataKey="Open" fill="#172B4D" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Resolved" fill="#12766F" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Overdue" fill="#B91C1C" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Complaints by Area / Ward</CardTitle>
                <CardDescription>Geographic workload concentration</CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={areaChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#172B4D' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#172B4D' }} />
                    <Tooltip />
                    <Bar dataKey="Total" fill="#172B4D" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Open" fill="#12766F" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Overdue" fill="#B91C1C" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Status Distribution</CardTitle>
              <CardDescription>Current count across every workflow stage</CardDescription>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#172B4D' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#172B4D' }} />
                  <Tooltip />
                  <Bar dataKey="Count" fill="#12766F" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Category Breakdown Table</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border text-muted-foreground">
                    <tr>
                      <th className="py-2">Category</th>
                      <th className="py-2 text-right">Total</th>
                      <th className="py-2 text-right">Open</th>
                      <th className="py-2 text-right">Overdue</th>
                      <th className="py-2 text-right">Resolved</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.byCategory.map((row) => (
                      <tr key={row.category}>
                        <td className="py-2 font-medium">{formatCategory(row.category)}</td>
                        <td className="py-2 text-right">{row.total}</td>
                        <td className="py-2 text-right">{row.open}</td>
                        <td className="py-2 text-right text-red-700">{row.overdue}</td>
                        <td className="py-2 text-right text-teal">{row.resolved}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Area Breakdown Table</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border text-muted-foreground">
                    <tr>
                      <th className="py-2">Area / Ward</th>
                      <th className="py-2 text-right">Total</th>
                      <th className="py-2 text-right">Open</th>
                      <th className="py-2 text-right">Overdue</th>
                      <th className="py-2 text-right">Resolved</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.byArea.map((row) => (
                      <tr key={row.area}>
                        <td className="py-2 font-medium">{row.area}</td>
                        <td className="py-2 text-right">{row.total}</td>
                        <td className="py-2 text-right">{row.open}</td>
                        <td className="py-2 text-right text-red-700">{row.overdue}</td>
                        <td className="py-2 text-right text-teal">{row.resolved}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
