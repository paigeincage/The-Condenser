import { useCallback, useEffect, useRef, useState } from 'react';

export type CameraFacingMode = 'environment' | 'user';
export type WalkCameraStatus = 'idle' | 'starting' | 'live' | 'denied' | 'unavailable';

function cameraErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera access was blocked. Allow it in this site’s browser settings and try again.';
  }
  if (name === 'NotFoundError') return 'No camera was found on this device.';
  if (name === 'NotReadableError') return 'The camera is busy in another app or unavailable.';
  if (!window.isSecureContext) return 'Live camera access requires a secure HTTPS connection.';
  return 'The live camera could not start. You can still take or choose a photo.';
}

export function useWalkCamera() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const requestRef = useRef(0);
  const [facingMode, setFacingMode] = useState<CameraFacingMode>('environment');
  const [status, setStatus] = useState<WalkCameraStatus>('idle');
  const [error, setError] = useState('');

  const stop = useCallback(() => {
    requestRef.current += 1;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
    setStatus('idle');
  }, []);

  const start = useCallback(async (requestedMode: CameraFacingMode = facingMode) => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setFacingMode(requestedMode);
    setError('');
    setStatus('starting');

    if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
      setStatus('unavailable');
      setError(
        window.isSecureContext
          ? 'Live camera preview is not supported in this browser.'
          : 'Live camera access requires the secure Railway HTTPS link.',
      );
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: requestedMode },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });
      if (requestId !== requestRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return false;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        setStatus('unavailable');
        setError('The camera preview was not ready. Try again.');
        return false;
      }
      video.srcObject = stream;
      await video.play();
      setStatus('live');
      return true;
    } catch (cameraError) {
      if (requestId !== requestRef.current) return false;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      }
      setStatus(
        cameraError instanceof DOMException &&
          (cameraError.name === 'NotAllowedError' || cameraError.name === 'SecurityError')
          ? 'denied'
          : 'unavailable',
      );
      setError(cameraErrorMessage(cameraError));
      return false;
    }
  }, [facingMode]);

  const flip = useCallback(() => {
    const nextMode: CameraFacingMode = facingMode === 'environment' ? 'user' : 'environment';
    return start(nextMode);
  }, [facingMode, start]);

  const capture = useCallback(async (): Promise<Blob | null> => {
    const video = videoRef.current;
    if (status !== 'live' || !video || video.readyState < 2 || !video.videoWidth) return null;

    const maxWidth = 1600;
    const scale = Math.min(1, maxWidth / video.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) return null;
    if (facingMode === 'user') {
      context.translate(canvas.width, 0);
      context.scale(-1, 1);
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
  }, [facingMode, status]);

  useEffect(() => stop, [stop]);

  return { videoRef, facingMode, status, error, start, stop, flip, capture };
}
