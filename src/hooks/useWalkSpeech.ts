import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechAlternativeLike {
  transcript: string;
}

interface SpeechResultLike {
  isFinal: boolean;
  0?: SpeechAlternativeLike;
}

interface SpeechResultListLike {
  length: number;
  [index: number]: SpeechResultLike;
}

interface SpeechEventLike {
  resultIndex: number;
  results: SpeechResultListLike;
}

interface SpeechErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechEventLike) => void) | null;
  onerror: ((event: SpeechErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function recognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const speechWindow = window as Window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition || null;
}

function speechErrorMessage(code: string): string {
  if (code === 'not-allowed' || code === 'service-not-allowed') {
    return 'Microphone access was blocked. Type the issue or use your phone keyboard’s microphone.';
  }
  if (code === 'audio-capture') return 'The microphone is unavailable. Type the issue instead.';
  if (code === 'network') return 'Speech recognition is offline. Your camera still works; type the issue.';
  if (code === 'no-speech') return 'No speech was heard. Try again or type the issue.';
  return 'Speech recognition stopped. You can continue by typing.';
}

export function useWalkSpeech() {
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const interimRef = useRef('');
  const promotedInterimRef = useRef('');
  const [text, setTextState] = useState('');
  const [interim, setInterim] = useState('');
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const supported = Boolean(recognitionConstructor());

  const stop = useCallback((abort = false) => {
    const recognition = recognitionRef.current;
    if (!abort && interimRef.current.trim()) {
      const pending = interimRef.current.trim();
      promotedInterimRef.current = pending;
      setTextState((current) => `${current} ${pending}`.trim().slice(0, 500));
      interimRef.current = '';
      setInterim('');
    }
    if (!recognition) {
      setListening(false);
      return;
    }
    try {
      if (abort) recognition.abort();
      else recognition.stop();
    } catch {
      recognitionRef.current = null;
      setListening(false);
    }
  }, []);

  const start = useCallback(() => {
    const Recognition = recognitionConstructor();
    if (!Recognition) {
      setError('Live speech-to-text is not supported here. Type the issue or use keyboard dictation.');
      return false;
    }
    if (recognitionRef.current) return true;

    const recognition = new Recognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    recognition.maxAlternatives = 1;
    recognition.onstart = () => {
      setError('');
      setListening(true);
    };
    recognition.onresult = (event) => {
      let finalText = '';
      let interimText = '';
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const transcript = result?.[0]?.transcript || '';
        if (result?.isFinal) finalText += `${transcript} `;
        else interimText += transcript;
      }
      if (finalText.trim()) {
        const final = finalText.trim();
        const promoted = promotedInterimRef.current;
        setTextState((current) => {
          const base = promoted && current.endsWith(promoted)
            ? current.slice(0, -promoted.length).trim()
            : current;
          return `${base} ${final}`.trim().slice(0, 500);
        });
        promotedInterimRef.current = '';
      }
      const nextInterim = interimText.trim().slice(0, 500);
      interimRef.current = nextInterim;
      setInterim(nextInterim);
    };
    recognition.onerror = (event) => {
      if (event.error !== 'aborted') setError(speechErrorMessage(event.error));
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setListening(false);
      interimRef.current = '';
      promotedInterimRef.current = '';
      setInterim('');
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
      return true;
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setError('The browser could not start speech recognition. Type the issue instead.');
      return false;
    }
  }, []);

  const setText = useCallback((value: string) => {
    setTextState(value.slice(0, 500));
    interimRef.current = '';
    promotedInterimRef.current = '';
    setInterim('');
  }, []);

  const clear = useCallback(() => {
    stop(true);
    setTextState('');
    interimRef.current = '';
    promotedInterimRef.current = '';
    setInterim('');
    setError('');
  }, [stop]);

  useEffect(() => () => stop(true), [stop]);

  return { text, interim, listening, error, supported, setText, start, stop, clear };
}
