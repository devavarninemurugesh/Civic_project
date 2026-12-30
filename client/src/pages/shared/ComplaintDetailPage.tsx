import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Hammer,
  Image as ImageIcon,
  MapPin,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { ApiError, apiRequest } from '@/lib/api';
import {
  formatCategory,
  formatDateTime,
  formatStatus,
  getAttachmentUrl,
  type Attachment,
  type Complaint,
  type Priority,
  type WorkerWithWorkload,
} from '@/types/complaint';
import { PriorityBadge, SlaBadge, StatusBadge } from '@/components/StatusBadge';
import { ComplaintLocationMap } from '@/components/ComplaintMap';
import { PhotoUploader } from '@/components/PhotoUploader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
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
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/components/ui/use-toast';

export function ComplaintDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { lastComplaintEvent, joinComplaintRoom, leaveComplaintRoom } = useSocket();

  const [complaint, setComplaint] = useState<Complaint | null>(null);
  const [workers, setWorkers] = useState<WorkerWithWorkload[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Action states
  const [verifyPriority, setVerifyPriority] = useState<Priority>('MEDIUM');
  const [verifyNote, setVerifyNote] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [selectedWorkerId, setSelectedWorkerId] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [workerNote, setWorkerNote] = useState('');
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [closeNote, setCloseNote] = useState('');
  const [previewAttachment, setPreviewAttachment] = useState<Attachment | null>(null);

  const loadComplaint = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ complaint: Complaint }>(`/api/complaints/${id}`);
      setComplaint(data.complaint);
      if (data.complaint.priority) setVerifyPriority(data.complaint.priority);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load complaint.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadComplaint();
  }, [loadComplaint]);

  useEffect(() => {
    if (user?.role === 'ADMIN') {
      void apiRequest<{ workers: WorkerWithWorkload[] }>('/api/admin/workers')
        .then((res) => setWorkers(res.workers.filter((w) => w.isActive)))
        .catch(() => setWorkers([]));
    }
  }, [user?.role]);

  useEffect(() => {
    if (!id) return;
    joinComplaintRoom(id);
    return () => leaveComplaintRoom(id);
  }, [id, joinComplaintRoom, leaveComplaintRoom]);

  useEffect(() => {
    if (lastComplaintEvent && id && lastComplaintEvent.complaintId === id) {
      void loadComplaint();
    }
  }, [lastComplaintEvent, id, loadComplaint]);

  const backHref =
    user?.role === 'ADMIN'
      ? '/admin/queue'
      : user?.role === 'WORKER'
        ? '/worker/tasks'
        : '/citizen/complaints';

  const runAction = async (fn: () => Promise<{ complaint: Complaint }>, successMsg: string) => {
    setActionBusy(true);
    try {
      const res = await fn();
      setComplaint(res.complaint);
      toast({ variant: 'success', title: 'Updated', description: successMsg });
      setVerifyNote('');
      setRejectReason('');
      setAssignNote('');
      setWorkerNote('');
      setReopenReason('');
      setCloseNote('');
      setSelectedWorkerId('');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Action failed. Please try again.';
      toast({ variant: 'destructive', title: 'Action blocked', description: msg });
    } finally {
      setActionBusy(false);
    }
  };

  const handleUploadEvidence = async () => {
    if (!id || evidenceFiles.length === 0) return;
    setActionBusy(true);
    setUploadError(null);
    try {
      const formData = new FormData();
      evidenceFiles.forEach((f) => formData.append('photos', f));
      await apiRequest(`/api/complaints/${id}/attachments`, {
        method: 'POST',
        body: formData,
      });
      setEvidenceFiles([]);
      toast({ variant: 'success', title: 'Photos uploaded', description: 'Evidence saved.' });
      await loadComplaint();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Upload failed.';
      setUploadError(msg);
      toast({ variant: 'destructive', title: 'Upload failed', description: msg });
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-border bg-card py-20">
        <Spinner label="Loading complaint details" />
        <span className="ml-3 text-sm text-muted-foreground">Loading complaint record…</span>
      </div>
    );
  }

  if (error || !complaint) {
    return (
      <div className="space-y-4">
        <Button variant="outline" size="sm" asChild>
          <Link to={backHref}>
            <ArrowLeft className="h-4 w-4" /> Back
          </Link>
        </Button>
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          <AlertCircle className="h-5 w-5 shrink-0 text-red-700" />
          <span>{error ?? 'Complaint not found.'}</span>
        </div>
      </div>
    );
  }

  const beforePhotos = complaint.attachments.filter((a) => a.type === 'BEFORE');
  const afterPhotos = complaint.attachments.filter((a) => a.type === 'AFTER');
  const assignmentHistory = (complaint.statusHistory ?? []).filter((h) => h.assignedTo !== null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" size="sm" asChild>
          <Link to={backHref}>
            <ArrowLeft className="h-4 w-4" /> Back to list
          </Link>
        </Button>
        <span className="font-mono text-xs font-semibold text-muted-foreground">
          {complaint.trackingCode}
        </span>
      </div>

      {/* Header card */}
      <Card className={complaint.isOverdue ? 'border-red-300' : ''}>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={complaint.status} />
                <PriorityBadge priority={complaint.priority} />
                <SlaBadge
                  dueAt={complaint.dueAt}
                  isOverdue={complaint.isOverdue}
                  status={complaint.status}
                />
                {complaint.reopenCount > 0 && (
                  <Badge variant="warning">Reopened {complaint.reopenCount}x</Badge>
                )}
              </div>
              <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                {complaint.title}
              </h1>
              <p className="text-sm text-muted-foreground">
                {formatCategory(complaint.category)} &middot; {complaint.area} &middot; Filed{' '}
                {formatDateTime(complaint.createdAt)}
              </p>
            </div>
          </div>

          <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
            {complaint.description}
          </p>

          {complaint.rejectedReason && (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900">
              <strong className="font-semibold">Rejection reason:</strong> {complaint.rejectedReason}
            </div>
          )}

          {complaint.reopenReason && complaint.status === 'REOPENED' && (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
              <strong className="font-semibold">Citizen reopen reason:</strong>{' '}
              {complaint.reopenReason}
            </div>
          )}

          <div className="grid gap-3 border-t border-border pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-xs text-muted-foreground">Reported By</p>
              <p className="font-medium text-foreground">{complaint.citizen.name}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Assigned Worker</p>
              <p className="font-medium text-foreground">
                {complaint.assignedWorker
                  ? `${complaint.assignedWorker.name}${complaint.assignedWorker.department ? ` (${complaint.assignedWorker.department})` : ''}`
                  : 'Unassigned'}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">SLA Deadline</p>
              <p className="flex items-center gap-1 font-medium text-foreground">
                <CalendarClock className="h-3.5 w-3.5 text-teal" />
                {formatDateTime(complaint.dueAt)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Resolved At</p>
              <p className="font-medium text-foreground">{formatDateTime(complaint.resolvedAt)}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left main column: Photos, Map, Timeline */}
        <div className="space-y-6 lg:col-span-2">
          {/* BEFORE & AFTER Photos */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <ImageIcon className="h-4 w-4 text-teal" /> Photographic Evidence
              </CardTitle>
              <CardDescription>Click any image to enlarge</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Before Work ({beforePhotos.length})
                </p>
                {beforePhotos.length === 0 ? (
                  <p className="rounded-md border border-dashed border-border p-4 text-xs text-muted-foreground">
                    No before photos attached.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {beforePhotos.map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => setPreviewAttachment(att)}
                        className="group overflow-hidden rounded-md border border-border bg-muted text-left transition-colors hover:border-teal"
                      >
                        <img
                          src={getAttachmentUrl(att.id)}
                          alt={att.originalName}
                          className="h-36 w-full object-cover"
                        />
                        <p className="truncate px-2 py-1 text-[11px] text-muted-foreground">
                          {att.originalName}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  After Work Evidence ({afterPhotos.length})
                </p>
                {afterPhotos.length === 0 ? (
                  <p className="rounded-md border border-dashed border-border p-4 text-xs text-muted-foreground">
                    No after-work resolution photos uploaded yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {afterPhotos.map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => setPreviewAttachment(att)}
                        className="group overflow-hidden rounded-md border border-border bg-muted text-left transition-colors hover:border-teal"
                      >
                        <img
                          src={getAttachmentUrl(att.id)}
                          alt={att.originalName}
                          className="h-36 w-full object-cover"
                        />
                        <p className="truncate px-2 py-1 text-[11px] text-muted-foreground">
                          {att.originalName}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Location Map */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <MapPin className="h-4 w-4 text-teal" /> Location
              </CardTitle>
              <CardDescription>{complaint.address}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <ComplaintLocationMap
                latitude={complaint.latitude}
                longitude={complaint.longitude}
                status={complaint.status}
                isOverdue={complaint.isOverdue}
                label={`${complaint.trackingCode}: ${complaint.address}`}
              />
              <p className="font-mono text-xs text-muted-foreground">
                Coordinates: {complaint.latitude.toFixed(6)}, {complaint.longitude.toFixed(6)}
              </p>
            </CardContent>
          </Card>

          {/* Status Timeline */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Status Timeline</CardTitle>
              <CardDescription>Immutable server-logged audit history</CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="relative space-y-4 border-l-2 border-border pl-5">
                {(complaint.statusHistory ?? []).map((entry) => (
                  <li key={entry.id} className="relative">
                    <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-white bg-teal" />
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        {entry.fromStatus
                          ? `${formatStatus(entry.fromStatus)} → ${formatStatus(entry.toStatus)}`
                          : formatStatus(entry.toStatus)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatDateTime(entry.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      By {entry.changedBy.name} ({entry.changedBy.role.toLowerCase()})
                      {entry.assignedTo ? ` · Assigned to ${entry.assignedTo.name}` : ''}
                    </p>
                    {entry.note && (
                      <p className="mt-1 rounded border border-border bg-muted/40 px-2.5 py-1.5 text-xs text-foreground">
                        {entry.note}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>

        {/* Right column: Role Action Panel + Assignment History */}
        <div className="space-y-6">
          {/* CITIZEN ACTIONS */}
          {user?.role === 'CITIZEN' && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Your Actions</CardTitle>
                <CardDescription>
                  {complaint.status === 'RESOLVED'
                    ? 'Confirm that the issue is fixed or reopen it within 7 days.'
                    : 'Track updates here in real time.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {complaint.status === 'SUBMITTED' || complaint.status === 'REOPENED' ? (
                  <div className="space-y-3">
                    <Label>Add additional before photos</Label>
                    <PhotoUploader
                      files={evidenceFiles}
                      onChange={setEvidenceFiles}
                      onError={setUploadError}
                    />
                    {uploadError && <p className="text-xs text-red-700">{uploadError}</p>}
                    <Button
                      size="sm"
                      disabled={evidenceFiles.length === 0 || actionBusy}
                      onClick={() => void handleUploadEvidence()}
                      className="w-full"
                    >
                      Upload Photos
                    </Button>
                  </div>
                ) : null}

                {complaint.status === 'RESOLVED' ? (
                  <>
                    <div className="space-y-2 rounded-md border border-emerald-200 bg-emerald-50/50 p-3">
                      <p className="text-xs font-medium text-emerald-900">
                        Satisfied with the resolution?
                      </p>
                      <Textarea
                        placeholder="Optional confirmation note…"
                        value={closeNote}
                        onChange={(e) => setCloseNote(e.target.value)}
                      />
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button className="w-full" disabled={actionBusy}>
                            <CheckCircle2 className="h-4 w-4" /> Confirm &amp; Close
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Confirm closure?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This marks complaint {complaint.trackingCode} as permanently closed.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() =>
                                void runAction(
                                  () =>
                                    apiRequest(`/api/complaints/${complaint.id}/close`, {
                                      method: 'POST',
                                      body: JSON.stringify({ note: closeNote || undefined }),
                                    }),
                                  'Complaint confirmed and closed.'
                                )
                              }
                            >
                              Confirm Close
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>

                    {complaint.canReopen ? (
                      <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50/50 p-3">
                        <p className="text-xs font-medium text-amber-950">
                          Issue not fully resolved? Reopen within 7 days.
                        </p>
                        <Textarea
                          placeholder="Required: explain what is still wrong…"
                          value={reopenReason}
                          onChange={(e) => setReopenReason(e.target.value)}
                        />
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="outline"
                              className="w-full border-amber-400 text-amber-950 hover:bg-amber-100"
                              disabled={actionBusy || reopenReason.trim().length < 5}
                            >
                              <RotateCcw className="h-4 w-4" /> Reopen Complaint
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Reopen this complaint?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Reopening resets the SLA deadline and notifies administration to
                                reassign a crew.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                onClick={() =>
                                  void runAction(
                                    () =>
                                      apiRequest(`/api/complaints/${complaint.id}/reopen`, {
                                        method: 'POST',
                                        body: JSON.stringify({ reason: reopenReason.trim() }),
                                      }),
                                    'Complaint reopened and SLA deadline reset.'
                                  )
                                }
                              >
                                Reopen Now
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        The 7-day reopen window has expired.
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No confirmation action needed right now. Status updates appear automatically.
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {/* WORKER ACTIONS */}
          {user?.role === 'WORKER' && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Field Worker Actions</CardTitle>
                <CardDescription>
                  Update progress and attach AFTER photo evidence before resolving.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {complaint.status === 'ASSIGNED' && (
                  <div className="space-y-3">
                    <Textarea
                      placeholder="Optional arrival / assessment note…"
                      value={workerNote}
                      onChange={(e) => setWorkerNote(e.target.value)}
                    />
                    <Button
                      className="w-full"
                      disabled={actionBusy}
                      onClick={() =>
                        void runAction(
                          () =>
                            apiRequest(`/api/complaints/${complaint.id}/start`, {
                              method: 'POST',
                              body: JSON.stringify({ note: workerNote || undefined }),
                            }),
                          'Task moved to IN_PROGRESS.'
                        )
                      }
                    >
                      <Hammer className="h-4 w-4" /> Start Work
                    </Button>
                  </div>
                )}

                {complaint.status === 'IN_PROGRESS' && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label>Upload AFTER Photo Evidence (required to resolve)</Label>
                      <PhotoUploader
                        files={evidenceFiles}
                        onChange={setEvidenceFiles}
                        onError={setUploadError}
                        label="Proof of completed work (max 5MB per image)"
                      />
                      {uploadError && <p className="text-xs text-red-700">{uploadError}</p>}
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        disabled={evidenceFiles.length === 0 || actionBusy}
                        onClick={() => void handleUploadEvidence()}
                      >
                        Upload Evidence ({evidenceFiles.length})
                      </Button>
                    </div>

                    <div className="space-y-2 border-t border-border pt-3">
                      <Textarea
                        placeholder="Summary of repair performed…"
                        value={workerNote}
                        onChange={(e) => setWorkerNote(e.target.value)}
                      />
                      {afterPhotos.length === 0 && (
                        <p className="flex items-center gap-1.5 text-xs text-amber-800">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          Upload at least 1 AFTER photo before marking resolved.
                        </p>
                      )}
                      <Button
                        className="w-full"
                        disabled={actionBusy || afterPhotos.length === 0}
                        onClick={() =>
                          void runAction(
                            () =>
                              apiRequest(`/api/complaints/${complaint.id}/resolve`, {
                                method: 'POST',
                                body: JSON.stringify({ note: workerNote || undefined }),
                              }),
                            'Task marked resolved! Citizen has been notified.'
                          )
                        }
                      >
                        <CheckCircle2 className="h-4 w-4" /> Mark Resolved
                      </Button>
                    </div>
                  </div>
                )}

                {complaint.status !== 'ASSIGNED' && complaint.status !== 'IN_PROGRESS' && (
                  <p className="text-xs text-muted-foreground">
                    No active field action available for status{' '}
                    <strong>{formatStatus(complaint.status)}</strong>.
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {/* ADMIN ACTIONS */}
          {user?.role === 'ADMIN' && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheck className="h-4 w-4 text-teal" /> Admin Controls
                </CardTitle>
                <CardDescription>Enforced by server status-flow rules</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {/* Verify (SUBMITTED only) */}
                {complaint.status === 'SUBMITTED' && (
                  <div className="space-y-2.5 rounded-md border border-border bg-muted/30 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-foreground">
                      Verify &amp; Set SLA Priority
                    </p>
                    <select
                      aria-label="Priority"
                      value={verifyPriority}
                      onChange={(e) => setVerifyPriority(e.target.value as Priority)}
                      className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm"
                    >
                      <option value="HIGH">High — 24 hour SLA</option>
                      <option value="MEDIUM">Medium — 72 hour SLA</option>
                      <option value="LOW">Low — 7 day SLA</option>
                    </select>
                    <Textarea
                      placeholder="Optional verification note…"
                      value={verifyNote}
                      onChange={(e) => setVerifyNote(e.target.value)}
                    />
                    <Button
                      className="w-full"
                      disabled={actionBusy}
                      onClick={() =>
                        void runAction(
                          () =>
                            apiRequest(`/api/complaints/${complaint.id}/verify`, {
                              method: 'POST',
                              body: JSON.stringify({
                                priority: verifyPriority,
                                note: verifyNote || undefined,
                              }),
                            }),
                          `Verified with ${verifyPriority} priority.`
                        )
                      }
                    >
                      Verify Complaint
                    </Button>
                  </div>
                )}

                {/* Assign / Reassign */}
                {['VERIFIED', 'REOPENED', 'ASSIGNED', 'IN_PROGRESS'].includes(complaint.status) && (
                  <div className="space-y-2.5 rounded-md border border-border bg-muted/30 p-3">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-foreground">
                      <UserCheck className="h-3.5 w-3.5 text-teal" />
                      {complaint.assignedWorker ? 'Reassign Worker' : 'Assign Worker'}
                    </p>
                    <select
                      aria-label="Select worker"
                      value={selectedWorkerId}
                      onChange={(e) => setSelectedWorkerId(e.target.value)}
                      className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm"
                    >
                      <option value="">Select an active worker…</option>
                      {workers
                        .filter((w) => w.id !== complaint.assignedWorkerId)
                        .map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} — {w.department ?? 'General'} ({w.workload.activeTotal} active)
                          </option>
                        ))}
                    </select>
                    <Textarea
                      placeholder="Optional dispatch note…"
                      value={assignNote}
                      onChange={(e) => setAssignNote(e.target.value)}
                    />
                    <Button
                      className="w-full"
                      disabled={actionBusy || !selectedWorkerId}
                      onClick={() =>
                        void runAction(
                          () =>
                            apiRequest(`/api/complaints/${complaint.id}/assign`, {
                              method: 'POST',
                              body: JSON.stringify({
                                workerId: selectedWorkerId,
                                note: assignNote || undefined,
                              }),
                            }),
                          'Worker assignment updated.'
                        )
                      }
                    >
                      {complaint.assignedWorker ? 'Reassign' : 'Assign to Worker'}
                    </Button>
                  </div>
                )}

                {/* Reject (SUBMITTED or VERIFIED only) */}
                {(complaint.status === 'SUBMITTED' || complaint.status === 'VERIFIED') && (
                  <div className="space-y-2.5 rounded-md border border-red-200 bg-red-50/40 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-red-900">
                      Reject Complaint
                    </p>
                    <Textarea
                      placeholder="Required: explain why this report is rejected…"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                    />
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="destructive"
                          className="w-full"
                          disabled={actionBusy || rejectReason.trim().length < 5}
                        >
                          <XCircle className="h-4 w-4" /> Reject Complaint
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Reject {complaint.trackingCode}?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This closes the complaint as rejected and notifies the citizen with your
                            reason.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            onClick={() =>
                              void runAction(
                                () =>
                                  apiRequest(`/api/complaints/${complaint.id}/reject`, {
                                    method: 'POST',
                                    body: JSON.stringify({ reason: rejectReason.trim() }),
                                  }),
                                'Complaint rejected and citizen notified.'
                              )
                            }
                          >
                            Confirm Reject
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                )}

                {['RESOLVED', 'CLOSED', 'REJECTED'].includes(complaint.status) && (
                  <p className="text-xs text-muted-foreground">
                    No admin transition actions are available for status{' '}
                    <strong>{formatStatus(complaint.status)}</strong>.
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Assignment History */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Assignment History</CardTitle>
            </CardHeader>
            <CardContent>
              {assignmentHistory.length === 0 ? (
                <p className="text-xs text-muted-foreground">No worker assignments recorded yet.</p>
              ) : (
                <ul className="space-y-3 text-sm">
                  {assignmentHistory.map((h) => (
                    <li key={h.id} className="rounded-md border border-border bg-muted/30 p-2.5">
                      <p className="font-medium text-foreground">{h.assignedTo?.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {h.assignedTo?.department ?? 'Field Team'} &middot;{' '}
                        {formatDateTime(h.createdAt)}
                      </p>
                      {h.note && <p className="mt-1 text-xs text-foreground">{h.note}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Image preview modal */}
      <Dialog open={Boolean(previewAttachment)} onOpenChange={() => setPreviewAttachment(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="text-base">
              {previewAttachment?.type} Photo — {previewAttachment?.originalName}
            </DialogTitle>
          </DialogHeader>
          {previewAttachment && (
            <img
              src={getAttachmentUrl(previewAttachment.id)}
              alt={previewAttachment.originalName}
              className="max-h-[70vh] w-full rounded-md object-contain bg-muted"
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
