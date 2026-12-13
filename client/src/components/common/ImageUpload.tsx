import { useRef, useState, type ReactNode } from "react";
import { Camera, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { ACCEPTED_IMAGE_TYPES, type ImageKind, uploadImage } from "@/lib/upload-image";
import { OptimizedImage } from "./OptimizedImage";

interface Props {
  kind: ImageKind;
  /** The current image URL, if any */
  value: string | null | undefined;
  /** Called with the uploaded image's URL, or null when removed */
  onChange: (url: string | null) => void | Promise<void>;
  /** Preview size in CSS pixels */
  size?: number;
  shape?: "circle" | "square";
  /** Shown when there's no image (e.g. initials) */
  placeholder?: ReactNode;
  disabled?: boolean;
  /** "badge": a round photo with a camera button on its edge (profile style), no side buttons */
  variant?: "default" | "badge";
  /** Show upload problems yourself (e.g. inside a card) instead of as a pop-up message */
  onError?: (message: string) => void;
}

/** Pick, preview, replace or remove an image. Uploads to Cloudinary as soon as one is picked. */
export function ImageUpload({ kind, value, onChange, size = 96, shape = "square", placeholder, disabled, variant = "default", onError }: Props) {
  const { toast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const busy = progress !== null;
  const isLogo = kind === "SCHOOL_LOGO";
  const rounded = shape === "circle" ? "rounded-full" : "rounded-xl";

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setProgress(0);
    try {
      const url = await uploadImage(kind, file, setProgress);
      await onChange(url);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (onError) onError(`Couldn't upload the image: ${message}`);
      else toast({ title: "Couldn't upload the image", description: message, variant: "destructive" });
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  };

  const fileInput = (
    <input ref={input} type="file" accept={ACCEPTED_IMAGE_TYPES.join(",")} className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
  );

  if (variant === "badge") {
    const badge = Math.max(36, Math.round(size * 0.4));
    return (
      <div className="flex flex-col items-center gap-2">
        <div className="relative" style={{ width: size, height: size }}>
          <div className="h-full w-full overflow-hidden rounded-full bg-slate-100 ring-1 ring-slate-200 flex items-center justify-center">
            {value ? (
              <OptimizedImage src={value} width={size} faces priority alt="" className="h-full w-full object-cover" />
            ) : (
              placeholder ?? <ImagePlus className="h-8 w-8 text-slate-400" />
            )}
            {busy && (
              <span className="absolute inset-0 flex flex-col items-center justify-center rounded-full bg-white/75 text-sm font-medium text-slate-700">
                <Loader2 className="mb-1 h-5 w-5 animate-spin" />
                {progress}%
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={disabled || busy}
            aria-label={value ? "Change photo" : "Add photo"}
            title={value ? "Change photo" : "Add photo"}
            className="absolute flex items-center justify-center rounded-full bg-emerald-500 text-white shadow-md ring-4 ring-white transition hover:bg-emerald-600 disabled:opacity-60"
            style={{ width: badge, height: badge, right: -badge * 0.15, bottom: -badge * 0.05 }}
          >
            <Camera style={{ width: badge * 0.45, height: badge * 0.45 }} />
          </button>
        </div>
        {value && !busy && (
          <button type="button" onClick={() => onChange(null)} disabled={disabled} className="text-xs text-slate-400 hover:text-red-600">
            Remove photo
          </button>
        )}
        {fileInput}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-4">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={disabled || busy}
        className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-slate-200 bg-slate-50 text-slate-400 transition hover:border-primary/40 ${rounded}`}
        style={{ width: size, height: size }}
        aria-label={value ? "Replace image" : "Upload image"}
      >
        {value ? (
          <OptimizedImage
            src={value}
            width={size}
            fit={isLogo ? "fit" : "fill"}
            faces={!isLogo}
            priority
            alt=""
            className={`h-full w-full ${isLogo ? "object-contain p-1" : "object-cover"}`}
          />
        ) : (
          placeholder ?? <ImagePlus className="h-6 w-6" />
        )}
        {busy && (
          <span className="absolute inset-0 flex flex-col items-center justify-center bg-white/80 text-xs font-medium text-slate-700">
            <Loader2 className="mb-1 h-4 w-4 animate-spin" />
            {progress}%
          </span>
        )}
      </button>
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={disabled || busy} onClick={() => input.current?.click()}>
            <ImagePlus className="mr-1.5 h-4 w-4" /> {value ? "Replace" : "Upload"}
          </Button>
          {value && (
            <Button type="button" variant="ghost" size="sm" disabled={disabled || busy} onClick={() => onChange(null)} className="text-slate-500">
              <Trash2 className="mr-1.5 h-4 w-4" /> Remove
            </Button>
          )}
        </div>
        <p className="text-xs text-slate-500">PNG, JPG or WEBP, up to 5 MB.{isLogo ? " A transparent PNG looks best." : ""}</p>
      </div>
      {fileInput}
    </div>
  );
}
