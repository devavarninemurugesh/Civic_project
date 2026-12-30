import { useEffect, useMemo, useRef } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

export function PhotoUploader({
  files,
  onChange,
  onError,
  maxFiles = 5,
  label = 'Attach photos (JPG, PNG, WebP, GIF — max 5MB each)',
}: {
  files: File[];
  onChange: (next: File[]) => void;
  onError?: (msg: string | null) => void;
  maxFiles?: number;
  label?: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const previews = useMemo(
    () => files.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [files]
  );

  useEffect(() => {
    return () => {
      previews.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [previews]);

  const handleSelected = (selected: FileList | null) => {
    if (!selected) return;
    const incoming = Array.from(selected);
    const valid: File[] = [];
    for (const file of incoming) {
      if (!ALLOWED_TYPES.has(file.type)) {
        onError?.(`"${file.name}" is not a supported image type.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        onError?.(`"${file.name}" exceeds the 5MB size limit.`);
        continue;
      }
      valid.push(file);
    }
    const merged = [...files, ...valid].slice(0, maxFiles);
    if (files.length + valid.length > maxFiles) {
      onError?.(`You can attach up to ${maxFiles} images.`);
    } else if (valid.length > 0) {
      onError?.(null);
    }
    onChange(merged);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="space-y-3">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleSelected(e.dataTransfer.files);
        }}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-input bg-muted/40 px-4 py-6 text-center transition-colors hover:border-teal hover:bg-teal-light/30'
        )}
      >
        <ImagePlus className="mb-2 h-6 w-6 text-teal" aria-hidden="true" />
        <p className="text-sm font-medium text-foreground">Click or drag images here</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{label}</p>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          className="hidden"
          onChange={(e) => handleSelected(e.target.files)}
        />
      </div>

      {previews.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {previews.map(({ file, url }, idx) => (
            <div
              key={`${file.name}-${idx}`}
              className="group relative aspect-square overflow-hidden rounded-md border border-border bg-card"
            >
              <img src={url} alt={file.name} className="h-full w-full object-cover" />
              <button
                type="button"
                aria-label={`Remove ${file.name}`}
                onClick={() => onChange(files.filter((_, i) => i !== idx))}
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-navy/85 text-white hover:bg-red-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
