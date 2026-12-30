import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, MapPin } from 'lucide-react';
import { useSocket } from '@/context/SocketContext';
import { apiRequest } from '@/lib/api';
import type { MapComplaint } from '@/types/complaint';
import { MultiComplaintMap } from '@/components/ComplaintMap';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

export function WorkerMapPage() {
  const { lastComplaintEvent } = useSocket();
  const [items, setItems] = useState<MapComplaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMap = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ items: MapComplaint[] }>('/api/complaints/map');
      setItems(data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load locations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMap();
  }, [loadMap]);

  useEffect(() => {
    if (lastComplaintEvent) void loadMap();
  }, [lastComplaintEvent, loadMap]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Assigned Task Locations</h1>
        <p className="text-sm text-muted-foreground">
          Showing only issues assigned to your account ({items.length} pins).
        </p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-lg border border-border bg-card py-20">
          <Spinner label="Loading task map" />
        </div>
      ) : error ? (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-700" /> {error}
          </span>
          <Button variant="outline" size="sm" onClick={() => void loadMap()}>
            Retry
          </Button>
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <MapPin className="mb-3 h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">No assigned locations to plot</p>
          </CardContent>
        </Card>
      ) : (
        <MultiComplaintMap
          items={items}
          getHref={(item) => `/worker/complaints/${item.id}`}
          height={480}
        />
      )}
    </div>
  );
}
