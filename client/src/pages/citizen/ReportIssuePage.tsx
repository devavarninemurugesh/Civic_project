import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { AlertCircle, LocateFixed, Send } from 'lucide-react';
import { ApiError, apiRequest } from '@/lib/api';
import { CATEGORY_OPTIONS, type Complaint, type ComplaintCategory } from '@/types/complaint';
import { MapPicker } from '@/components/ComplaintMap';
import { PhotoUploader } from '@/components/PhotoUploader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Spinner } from '@/components/ui/spinner';
import { toast } from '@/components/ui/use-toast';

const reportSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(120),
  description: z.string().trim().min(10, 'Please describe the issue (min 10 characters)').max(2000),
  category: z.enum([
    'ROADS',
    'WATER',
    'ELECTRICITY',
    'SANITATION',
    'DRAINAGE',
    'PARKS',
    'PUBLIC_SAFETY',
    'OTHER',
  ]),
  area: z.string().trim().min(2, 'Area / ward is required').max(100),
  address: z.string().trim().min(4, 'Address or landmark is required').max(250),
});

export function ReportIssuePage() {
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ComplaintCategory>('ROADS');
  const [area, setArea] = useState('');
  const [address, setAddress] = useState('');
  const [latitude, setLatitude] = useState(11.0168);
  const [longitude, setLongitude] = useState(76.9558);
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleLocate = () => {
    if (!navigator.geolocation) {
      toast({ variant: 'destructive', title: 'Geolocation not supported in this browser' });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Number(pos.coords.latitude.toFixed(6)));
        setLongitude(Number(pos.coords.longitude.toFixed(6)));
        setLocating(false);
        toast({ variant: 'success', title: 'Location updated to your current GPS position' });
      },
      () => {
        setLocating(false);
        toast({
          variant: 'destructive',
          title: 'Could not read location',
          description: 'Please click on the map to pin the issue manually.',
        });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = reportSchema.safeParse({ title, description, category, area, address });
    if (!parsed.success) {
      const errs = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        title: errs.title?.[0],
        description: errs.description?.[0],
        category: errs.category?.[0],
        area: errs.area?.[0],
        address: errs.address?.[0],
      });
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('title', parsed.data.title);
      formData.append('description', parsed.data.description);
      formData.append('category', parsed.data.category);
      formData.append('area', parsed.data.area);
      formData.append('address', parsed.data.address);
      formData.append('latitude', String(latitude));
      formData.append('longitude', String(longitude));
      photos.forEach((file) => formData.append('photos', file));

      const res = await apiRequest<{ complaint: Complaint }>('/api/complaints', {
        method: 'POST',
        body: formData,
      });

      toast({
        variant: 'success',
        title: 'Complaint submitted',
        description: `Tracking code: ${res.complaint.trackingCode}`,
      });
      navigate(`/citizen/complaints/${res.complaint.id}`, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        if (err.fieldErrors) {
          setFieldErrors({
            title: err.fieldErrors.title?.[0],
            description: err.fieldErrors.description?.[0],
            category: err.fieldErrors.category?.[0],
            area: err.fieldErrors.area?.[0],
            address: err.fieldErrors.address?.[0],
          });
        }
      } else {
        setFormError('Failed to submit complaint. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Report a Civic Issue</h1>
        <p className="text-sm text-muted-foreground">
          Pin the exact location, attach clear photos, and submit directly to municipal operations.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <span>{formError}</span>
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Issue Details</CardTitle>
            <CardDescription>Describe what needs attention</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="issue-title">Title</Label>
              <Input
                id="issue-title"
                placeholder="e.g., Large pothole near bus stop"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-invalid={Boolean(fieldErrors.title)}
              />
              {fieldErrors.title && <p className="text-xs text-red-700">{fieldErrors.title}</p>}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="issue-category">Category</Label>
                <select
                  id="issue-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                  className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="issue-area">Area / Ward</Label>
                <Input
                  id="issue-area"
                  placeholder="e.g., Gandhipuram"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.area)}
                />
                {fieldErrors.area && <p className="text-xs text-red-700">{fieldErrors.area}</p>}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="issue-address">Address / Landmark</Label>
              <Input
                id="issue-address"
                placeholder="e.g., Opposite City Central Library, Main Road"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                aria-invalid={Boolean(fieldErrors.address)}
              />
              {fieldErrors.address && <p className="text-xs text-red-700">{fieldErrors.address}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="issue-description">Description</Label>
              <Textarea
                id="issue-description"
                placeholder="Describe severity, safety impact, and how long this issue has been present…"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                aria-invalid={Boolean(fieldErrors.description)}
              />
              {fieldErrors.description && (
                <p className="text-xs text-red-700">{fieldErrors.description}</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Pin Location on Map</CardTitle>
              <CardDescription>Click anywhere or drag the pin to mark the exact spot</CardDescription>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={handleLocate} disabled={locating}>
              <LocateFixed className="h-4 w-4" />
              {locating ? 'Locating…' : 'Use my location'}
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            <MapPicker
              latitude={latitude}
              longitude={longitude}
              onChange={(lat, lng) => {
                setLatitude(lat);
                setLongitude(lng);
              }}
              height={300}
            />
            <p className="font-mono text-xs text-muted-foreground">
              Pinned coordinates: {latitude.toFixed(6)}, {longitude.toFixed(6)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Before Photos</CardTitle>
            <CardDescription>Upload up to 5 images showing the problem</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <PhotoUploader files={photos} onChange={setPhotos} onError={setPhotoError} />
            {photoError && <p className="text-xs text-red-700">{photoError}</p>}
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => navigate('/citizen/complaints')}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting} size="lg">
            {submitting ? (
              <>
                <Spinner className="h-4 w-4 text-white" label="Submitting report" />
                Submitting…
              </>
            ) : (
              <>
                <Send className="h-4 w-4" /> Submit Complaint
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
