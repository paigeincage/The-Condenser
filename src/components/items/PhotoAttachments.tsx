import { useEffect, useRef, useState } from 'react';
import { Camera, Image as ImageIcon, X, Trash2 } from 'lucide-react';
import { useItemPhotos, addItemPhoto, deleteItemPhoto } from '../../hooks/useItemPhotos';
import {
  deletePersistedItemPhoto,
  getItemPhotoContent,
  listItemPhotos,
  uploadItemPhoto,
  type PersistedItemPhoto,
} from '../../api/item-photos';
import { isOfflineError } from '../../api/client';
import { useUI } from '../../stores/ui';

interface Props {
  itemId: string;
  projectId: string;
  compact?: boolean; // inline strip vs full gallery
}

interface DisplayPhoto {
  id: string;
  url: string;
  alt: string;
  source: 'local' | 'server';
}

export function PhotoAttachments({ itemId, projectId, compact = false }: Props) {
  const localPhotos = useItemPhotos(itemId);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [serverPhotos, setServerPhotos] = useState<DisplayPhoto[]>([]);
  const [serverLoading, setServerLoading] = useState(true);
  const [serverVersion, setServerVersion] = useState(0);
  const [preview, setPreview] = useState<DisplayPhoto | null>(null);
  const [uploading, setUploading] = useState(false);
  const addToast = useUI((s) => s.addToast);

  useEffect(() => {
    let cancelled = false;
    const objectUrls: string[] = [];

    setServerPhotos([]);
    setServerLoading(true);

    const loadServerPhotos = async () => {
      try {
        const { photos } = await listItemPhotos(itemId);
        const loaded = await Promise.all(
          photos.map(async (photo: PersistedItemPhoto): Promise<DisplayPhoto | null> => {
            try {
              const blob = await getItemPhotoContent(photo);
              const url = URL.createObjectURL(blob);
              objectUrls.push(url);
              return {
                id: photo.id,
                url,
                alt: photo.originalName || 'Walk capture',
                source: 'server',
              };
            } catch {
              // Keep other attachments visible if an individual file is unavailable.
              return null;
            }
          })
        );

        if (!cancelled) {
          setServerPhotos(loaded.filter((photo): photo is DisplayPhoto => photo !== null));
        }
      } catch {
        // Local attachments remain usable offline or against an older API.
      } finally {
        if (!cancelled) setServerLoading(false);
        else objectUrls.forEach((url) => URL.revokeObjectURL(url));
      }
    };

    void loadServerPhotos();

    return () => {
      cancelled = true;
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [itemId, serverVersion]);

  const photos: DisplayPhoto[] = [
    ...serverPhotos,
    ...localPhotos.map((photo) => ({
      id: photo.id,
      url: photo.dataUrl,
      alt: 'Attached',
      source: 'local' as const,
    })),
  ];

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      let deviceOnly = 0;
      let added = 0;
      const supported = new Set([
        'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/avif',
      ]);
      for (const file of Array.from(files)) {
        if (!supported.has(file.type)) continue;
        if (file.size > 12 * 1024 * 1024) {
          addToast(`${file.name} is larger than 12 MB`, 'error');
          continue;
        }
        try {
          await uploadItemPhoto(itemId, file, file.name || `item-${itemId}.jpg`);
        } catch (error) {
          if (!isOfflineError(error)) throw error;
          await addItemPhoto(itemId, projectId, file);
          deviceOnly += 1;
        }
        added += 1;
      }
      if (!added) {
        addToast('Choose a supported photo smaller than 12 MB', 'error');
        return;
      }
      setServerVersion((version) => version + 1);
      addToast(
        deviceOnly
          ? `Added photos; ${deviceOnly} saved on this device until you are online`
          : `Added ${added} persistent photo${added > 1 ? 's' : ''}`,
        deviceOnly ? 'info' : 'success',
      );
    } catch (err) {
      addToast(`Upload failed: ${err}`, 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (photo: DisplayPhoto): Promise<boolean> => {
    if (!confirm('Remove this photo?')) return false;
    try {
      if (photo.source === 'server') {
        await deletePersistedItemPhoto(itemId, photo.id);
        setServerPhotos((current) => current.filter((entry) => entry.id !== photo.id));
        URL.revokeObjectURL(photo.url);
      } else {
        await deleteItemPhoto(photo.id);
      }
      return true;
    } catch (err) {
      addToast(`Delete failed: ${err}`, 'error');
      return false;
    }
  };

  const thumbSize = compact ? 'w-14 h-14' : 'w-20 h-20';

  return (
    <>
      <div className={`flex items-center gap-2 ${compact ? '' : 'flex-wrap'}`}>
        {/* Add photo buttons */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            cameraRef.current?.click();
          }}
          disabled={uploading}
          aria-label="Take photo"
          className={`${thumbSize} shrink-0 rounded-lg border-2 border-dashed border-[var(--border)] bg-[var(--card-2)] text-[var(--text-3)] hover:text-[var(--accent)] hover:border-[var(--accent-glow)] flex items-center justify-center transition-colors`}
        >
          <Camera size={compact ? 16 : 22} strokeWidth={2} />
        </button>
        {!compact && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              galleryRef.current?.click();
            }}
            disabled={uploading}
            aria-label="Choose from gallery"
            className={`${thumbSize} shrink-0 rounded-lg border-2 border-dashed border-[var(--border)] bg-[var(--card-2)] text-[var(--text-3)] hover:text-[var(--accent)] hover:border-[var(--accent-glow)] flex items-center justify-center transition-colors`}
          >
            <ImageIcon size={22} strokeWidth={2} />
          </button>
        )}

        {/* Existing photos */}
        {photos.map((p) => (
          <button
            key={`${p.source}:${p.id}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPreview(p);
            }}
            className={`${thumbSize} shrink-0 rounded-lg overflow-hidden border-2 border-[var(--border)] hover:border-[var(--accent)] transition-colors bg-[var(--card-2)] relative group`}
          >
            <img src={p.url} alt={p.alt} className="w-full h-full object-cover" />
            {!compact && (
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  void handleDelete(p);
                }}
                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[var(--red)] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <X size={10} strokeWidth={3} />
              </span>
            )}
          </button>
        ))}

        {compact && photos.length === 0 && !serverLoading && (
          <span className="text-[10px] text-[var(--text-4)] italic">no photos</span>
        )}
      </div>

      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Full-screen preview */}
      {preview && (
        <div
          onClick={() => setPreview(null)}
          className="fixed inset-0 bg-black/90 z-[70] flex items-center justify-center p-4"
        >
          <button
            onClick={(e) => {
              e.stopPropagation();
              setPreview(null);
            }}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 backdrop-blur text-white flex items-center justify-center hover:bg-white/20 transition-colors"
          >
            <X size={20} strokeWidth={2} />
          </button>
          <img src={preview.url} alt={preview.alt} className="max-w-full max-h-full rounded-2xl" />
          <button
            onClick={(e) => {
              e.stopPropagation();
              void handleDelete(preview).then((deleted) => {
                if (deleted) setPreview(null);
              });
            }}
            className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-[var(--red)] text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 hover:opacity-90 transition-opacity"
          >
            <Trash2 size={14} strokeWidth={2.5} />
            Delete
          </button>
        </div>
      )}
    </>
  );
}
