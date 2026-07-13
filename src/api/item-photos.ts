import { api, apiBlob, apiUpload } from './client';

export interface PersistedItemPhoto {
  id: string;
  punchItemId: string;
  walkSessionId: string | null;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  captureSource: string;
  confidence: number | null;
  createdAt: string;
  contentUrl: string;
}

export function listItemPhotos(itemId: string) {
  return api<{ photos: PersistedItemPhoto[] }>(`/api/items/${encodeURIComponent(itemId)}/photos`);
}

export function uploadItemPhoto(itemId: string, file: Blob, fileName: string) {
  const form = new FormData();
  form.append('photo', file, fileName);
  return apiUpload<{ photo: PersistedItemPhoto }>(
    `/api/items/${encodeURIComponent(itemId)}/photos`,
    form,
  );
}

export function getItemPhotoContent(photo: PersistedItemPhoto) {
  return apiBlob(photo.contentUrl);
}

export function deletePersistedItemPhoto(itemId: string, photoId: string) {
  return api<{ ok: boolean }>(
    `/api/items/${encodeURIComponent(itemId)}/photos/${encodeURIComponent(photoId)}`,
    { method: 'DELETE' }
  );
}
