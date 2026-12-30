import { useEffect } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { Link } from 'react-router-dom';
import { formatCategory, formatStatus, type ComplaintStatus, type MapComplaint } from '@/types/complaint';

const DEFAULT_CENTER: [number, number] = [11.0168, 76.9558]; // Coimbatore city center

function createPinIcon(color: string, pulse = false) {
  const ring = pulse
    ? `<span style="position:absolute;inset:-4px;border-radius:9999px;border:2px solid ${color};opacity:0.45;"></span>`
    : '';
  return L.divIcon({
    className: 'civicfix-map-pin',
    html: `<div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
      ${ring}
      <div style="width:18px;height:18px;border-radius:9999px 9999px 9999px 0;transform:rotate(-45deg);background:${color};border:2px solid #ffffff;box-shadow:0 1px 4px rgba(0,0,0,0.35);"></div>
    </div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 22],
    popupAnchor: [0, -20],
  });
}

function getMarkerColor(status: ComplaintStatus, isOverdue: boolean): string {
  if (isOverdue) return '#B91C1C';
  switch (status) {
    case 'SUBMITTED':
      return '#475569';
    case 'VERIFIED':
      return '#172B4D';
    case 'ASSIGNED':
      return '#12766F';
    case 'IN_PROGRESS':
      return '#B45309';
    case 'RESOLVED':
      return '#047857';
    case 'REOPENED':
      return '#DC2626';
    case 'CLOSED':
      return '#64748B';
    case 'REJECTED':
      return '#991B1B';
  }
}

function RecenterMap({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, map.getZoom(), { animate: true });
  }, [center, map]);
  return null;
}

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

export function MapPicker({
  latitude,
  longitude,
  onChange,
  height = 280,
}: {
  latitude: number;
  longitude: number;
  onChange: (lat: number, lng: number) => void;
  height?: number;
}) {
  const position: [number, number] = [latitude, longitude];
  return (
    <div className="overflow-hidden rounded-md border border-border" style={{ height }}>
      <MapContainer
        center={position}
        zoom={14}
        scrollWheelZoom
        className="h-full w-full"
        aria-label="Issue location map picker"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <RecenterMap center={position} />
        <ClickHandler onPick={onChange} />
        <Marker
          position={position}
          draggable
          icon={createPinIcon('#12766F', true)}
          eventHandlers={{
            dragend(e) {
              const marker = e.target as L.Marker;
              const latlng = marker.getLatLng();
              onChange(Number(latlng.lat.toFixed(6)), Number(latlng.lng.toFixed(6)));
            },
          }}
        >
          <Popup>Selected issue location (drag or click map to adjust)</Popup>
        </Marker>
      </MapContainer>
    </div>
  );
}

export function ComplaintLocationMap({
  latitude,
  longitude,
  status,
  isOverdue,
  label,
  height = 260,
}: {
  latitude: number;
  longitude: number;
  status: ComplaintStatus;
  isOverdue: boolean;
  label: string;
  height?: number;
}) {
  const position: [number, number] = [latitude, longitude];
  return (
    <div className="overflow-hidden rounded-md border border-border" style={{ height }}>
      <MapContainer center={position} zoom={15} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Marker position={position} icon={createPinIcon(getMarkerColor(status, isOverdue), isOverdue)}>
          <Popup>{label}</Popup>
        </Marker>
      </MapContainer>
    </div>
  );
}

function FitBounds({ items }: { items: MapComplaint[] }) {
  const map = useMap();
  useEffect(() => {
    if (items.length === 0) return;
    if (items.length === 1) {
      map.setView([items[0].latitude, items[0].longitude], 14);
      return;
    }
    const bounds = L.latLngBounds(items.map((i) => [i.latitude, i.longitude] as [number, number]));
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
  }, [items, map]);
  return null;
}

export function MultiComplaintMap({
  items,
  getHref,
  height = 500,
}: {
  items: MapComplaint[];
  getHref: (item: MapComplaint) => string;
  height?: number;
}) {
  const center: [number, number] =
    items.length > 0 ? [items[0].latitude, items[0].longitude] : DEFAULT_CENTER;

  return (
    <div className="overflow-hidden rounded-lg border border-border" style={{ height }}>
      <MapContainer center={center} zoom={13} scrollWheelZoom className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds items={items} />
        {items.map((item) => (
          <Marker
            key={item.id}
            position={[item.latitude, item.longitude]}
            icon={createPinIcon(getMarkerColor(item.status, item.isOverdue), item.isOverdue)}
          >
            <Popup>
              <div className="min-w-[200px] space-y-1.5 text-xs">
                <p className="font-mono font-semibold text-navy">{item.trackingCode}</p>
                <p className="text-sm font-semibold text-foreground">{item.title}</p>
                <p className="text-muted-foreground">
                  {formatCategory(item.category)} &middot; {item.area}
                </p>
                <p>
                  Status: <strong>{formatStatus(item.status)}</strong>
                  {item.isOverdue ? ' (OVERDUE)' : ''}
                </p>
                {item.assignedWorker && <p>Assigned: {item.assignedWorker.name}</p>}
                <Link
                  to={getHref(item)}
                  className="inline-block pt-1 font-semibold text-teal hover:underline"
                >
                  Open details &rarr;
                </Link>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
