import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Plus, RefreshCw, UserCheck, UserX } from 'lucide-react';
import { ApiError, apiRequest } from '@/lib/api';
import type { WorkerWithWorkload } from '@/types/complaint';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { toast } from '@/components/ui/use-toast';

export function AdminWorkersPage() {
  const [workers, setWorkers] = useState<WorkerWithWorkload[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [department, setDepartment] = useState('');
  const [area, setArea] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const loadWorkers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ workers: WorkerWithWorkload[] }>('/api/admin/workers');
      setWorkers(data.workers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkers();
  }, [loadWorkers]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/admin/workers', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          phone: phone || undefined,
          password,
          department,
          area,
        }),
      });
      toast({ variant: 'success', title: 'Worker account created', description: `${name} can now log in.` });
      setName('');
      setEmail('');
      setPhone('');
      setPassword('');
      setDepartment('');
      setArea('');
      setCreateOpen(false);
      await loadWorkers();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not create worker.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActive = async (worker: WorkerWithWorkload) => {
    try {
      await apiRequest(`/api/admin/workers/${worker.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !worker.isActive }),
      });
      toast({
        variant: 'success',
        title: worker.isActive ? 'Worker deactivated' : 'Worker reactivated',
        description: `${worker.name}'s account status has been updated.`,
      });
      await loadWorkers();
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Update failed',
        description: err instanceof ApiError ? err.message : 'Try again.',
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Worker Management &amp; Allocation
          </h1>
          <p className="text-sm text-muted-foreground">
            Monitor live task workload, create field worker accounts, and manage availability.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadWorkers()} disabled={loading}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="h-4 w-4" /> Add Worker
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create Field Worker Account</DialogTitle>
                <DialogDescription>
                  Workers cannot sign up publicly — add them here so they can receive assignments.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreate} className="space-y-3">
                {formError && (
                  <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
                    {formError}
                  </p>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="w-name">Full name</Label>
                    <Input id="w-name" required value={name} onChange={(e) => setName(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="w-phone">Phone (optional)</Label>
                    <Input id="w-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="w-email">Email</Label>
                  <Input
                    id="w-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="w-password">Temporary password</Label>
                  <Input
                    id="w-password"
                    type="password"
                    required
                    placeholder="Min. 8 chars with letter & number"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="w-dept">Department</Label>
                    <Input
                      id="w-dept"
                      required
                      placeholder="e.g., Roads & Drainage"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="w-area">Primary zone</Label>
                    <Input
                      id="w-area"
                      required
                      placeholder="e.g., Gandhipuram"
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                    />
                  </div>
                </div>
                <DialogFooter className="pt-2">
                  <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={submitting}>
                    {submitting ? 'Creating…' : 'Create Worker'}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-lg border border-border bg-card py-16">
          <Spinner label="Loading workers" />
        </div>
      ) : error ? (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-700" /> {error}
          </span>
          <Button variant="outline" size="sm" onClick={() => void loadWorkers()}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {workers.map((w) => (
            <Card key={w.id} className={!w.isActive ? 'opacity-70' : ''}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{w.name}</CardTitle>
                    <CardDescription>{w.email}</CardDescription>
                  </div>
                  <Badge variant={w.isActive ? 'success' : 'destructive'}>
                    {w.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {w.department ?? 'General'} &middot; {w.area ?? 'All Zones'}
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="rounded border border-border bg-muted/40 p-2">
                    <p className="text-lg font-bold text-navy">{w.workload.assigned}</p>
                    <p className="text-[10px] text-muted-foreground">Assigned</p>
                  </div>
                  <div className="rounded border border-border bg-muted/40 p-2">
                    <p className="text-lg font-bold text-teal">{w.workload.inProgress}</p>
                    <p className="text-[10px] text-muted-foreground">Active</p>
                  </div>
                  <div className="rounded border border-red-200 bg-red-50/60 p-2">
                    <p className="text-lg font-bold text-red-800">{w.workload.overdue}</p>
                    <p className="text-[10px] text-red-800">Overdue</p>
                  </div>
                  <div className="rounded border border-border bg-muted/40 p-2">
                    <p className="text-lg font-bold text-emerald-800">{w.workload.completedTotal}</p>
                    <p className="text-[10px] text-muted-foreground">Done</p>
                  </div>
                </div>

                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="outline" size="sm" className="w-full">
                      {w.isActive ? (
                        <>
                          <UserX className="h-4 w-4 text-red-700" /> Deactivate account
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-4 w-4 text-emerald-700" /> Reactivate account
                        </>
                      )}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>
                        {w.isActive ? 'Deactivate' : 'Reactivate'} {w.name}?
                      </AlertDialogTitle>
                      <AlertDialogDescription>
                        {w.isActive
                          ? 'They will no longer be able to sign in or receive new assignments.'
                          : 'Their account will regain access to assigned field tasks.'}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={() => void toggleActive(w)}>
                        Confirm
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
