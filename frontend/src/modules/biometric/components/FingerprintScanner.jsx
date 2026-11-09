import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Fingerprint,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Usb
} from 'lucide-react';
import { Button } from '../../../shared/components/ui/index.jsx';

const STATE = {
  IDLE: 'idle',
  CONNECTING: 'connecting',
  READY: 'ready',
  SCANNING: 'scanning',
  SUCCESS: 'success',
  ERROR: 'error',
  UNAVAILABLE: 'unavailable'
};

// DigitalPersona sample formats: 1 = Raw, 2 = Intermediate (compact feature data,
// only ~300 bytes), 3 = Compressed, 5 = PngImage. Matching needs a real image,
// so we ask for 5 (PNG).
const FORMAT_NAMES = { 1: 'Raw', 2: 'Intermediate', 3: 'Compressed', 5: 'PngImage' };
const PNG_FORMAT = 5;

// The SDK delivers samples as base64url (uses - and _, no padding).
function toStandardBase64(value) {
  let s = String(value).trim().replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return s;
}

// Returns the first sample as standard base64, whatever shape the SDK used:
// a JSON string or an array, with items that are plain strings or { Header, Data }.
function extractSample(rawSamples) {
  const samples = typeof rawSamples === 'string' ? JSON.parse(rawSamples) : rawSamples;
  const first = Array.isArray(samples) ? samples[0] : samples;
  const data = first && typeof first === 'object' ? first.Data : first;
  if (typeof data !== 'string' || !data) throw new Error('No fingerprint sample received.');
  return toStandardBase64(data);
}

// Real scan images start with the PNG signature (89 50 4E 47) or JPEG (FF D8).
function imageKind(b64) {
  try {
    const head = atob(b64.slice(0, 16));
    if (head.charCodeAt(0) === 0x89 && head.slice(1, 4) === 'PNG') return 'PNG';
    if (head.charCodeAt(0) === 0xff && head.charCodeAt(1) === 0xd8) return 'JPEG';
  } catch { /* not valid base64 */ }
  return null;
}

export function FingerprintScanner({
  onCapture,
  label = 'Place finger on scanner'
}) {
  const [state, setState] = useState(STATE.IDLE);
  const [message, setMessage] = useState('');
  const [quality, setQuality] = useState(null);

  const readerRef = useRef(null);
  const sdkRef = useRef(null);
  const handlersRef = useRef([]);
  const startingRef = useRef(false);

  // Connect to the actual DigitalPersona WebSDK
  const connect = useCallback(async () => {
    if (startingRef.current || sdkRef.current) return;

    startingRef.current = true;

    setState(STATE.CONNECTING);
    setMessage('Connecting to fingerprint scanner...');
    setQuality(null);

    if (
      typeof window.Fingerprint?.WebApi !== 'function'
    ) {
      setState(STATE.UNAVAILABLE);
      setMessage('DigitalPersona fingerprint SDK is not loaded.');
      startingRef.current = false;
      return;
    }

    let api = null;

    try {
      api = new window.Fingerprint.WebApi();
      sdkRef.current = api;

      // Register SDK event handlers using the installed API.
      const registerEvent = (eventName, handler) => {
        api.on(eventName, handler);

        handlersRef.current.push({
          eventName,
          handler
        });
      };

      // Fingerprint reader connected
      registerEvent('DeviceConnected', () => {
        setState(STATE.READY);
        setMessage('Fingerprint reader connected. ' + label);
      });

      // Fingerprint reader disconnected
      registerEvent('DeviceDisconnected', () => {
        setState(STATE.IDLE);
        setMessage('Fingerprint reader disconnected.');
      });

      // Acquisition started
      registerEvent('AcquisitionStarted', () => {
        setState(STATE.SCANNING);
        setMessage('Scanner active. ' + label);
      });

      // Acquisition stopped
      registerEvent('AcquisitionStopped', () => {
        setState(STATE.READY);
        setMessage('Fingerprint scanning stopped.');
      });

      // Fingerprint scan quality
      registerEvent('QualityReported', (event) => {
        const scanQuality = event.quality;

        setQuality(scanQuality);

        const goodQuality =
          scanQuality === window.Fingerprint.QualityCode?.Good;

        setMessage(
          goodQuality
            ? 'Good scan quality. Keep your finger steady.'
            : 'Poor scan quality. Lift and reposition your finger.'
        );
      });

      // Fingerprint successfully captured
      registerEvent('SamplesAcquired', (event) => {
        try {
          const formatName = FORMAT_NAMES[event.sampleFormat] ?? 'unknown format';

          // The SDK may deliver the samples as a JSON string or as an array.
          const samples =
            typeof event.samples === 'string' ? JSON.parse(event.samples) : event.samples;
          const sample = Array.isArray(samples) ? samples[0] : samples;

          console.log('========== DIGITALPERSONA SAMPLE ==========');
          console.log('Sample format:', event.sampleFormat, formatName);
          console.log('Sample type:', typeof sample);
          console.log('Sample properties:',
            sample && typeof sample === 'object'
              ? Object.keys(sample)
              : 'Not an object'
          );
          console.log('Sample header:', sample?.Header);
          console.log('============================================');

          const b64 = extractSample(samples);
          const kind = imageKind(b64);
          const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
          const bytes = Math.floor((b64.length * 3) / 4) - padding;

          console.log('Decoded sample:', { kind: kind ?? 'NOT AN IMAGE', bytes });

          // Never save data that is not an image: it can never be matched.
          if (!kind) {
            setState(STATE.ERROR);
            setMessage(
              `The scanner returned ${formatName} data (${bytes} bytes), not a PNG image. Press F12 and check the Console.`
            );
            return;
          }

          setState(STATE.SUCCESS);
          setMessage('Fingerprint image captured successfully.');

          onCapture(b64);

        } catch (error) {
          console.error('Fingerprint processing error:', error);
          setState(STATE.ERROR);
          setMessage(error.message || 'Could not process fingerprint.');
        }
      });

      // Fingerprint reader error
      registerEvent('ErrorOccurred', (event) => {
        console.error('DigitalPersona reader error:', event);

        setState(STATE.ERROR);
        setMessage(
          `Fingerprint reader error: ${event.error ?? 'Unknown error'}`
        );
      });

      // Communication error
      registerEvent('CommunicationFailed', (event) => {
        console.error('DigitalPersona communication error:', event);

        setState(STATE.UNAVAILABLE);
        setMessage(
          'Communication with the DigitalPersona agent failed. Check that the HID client is running.'
        );
      });

      // enumerateDevices establishes communication with the agent.
      // Do not call connect() or subscribe() in this SDK runtime.
      const readers = await api.enumerateDevices();

      console.log('DigitalPersona readers detected:', readers);

      if (!readers || readers.length === 0) {
        setState(STATE.UNAVAILABLE);
        setMessage(
          'HID agent responded, but no compatible fingerprint reader was found.'
        );
        return;
      }

      // Select the first available reader.
      readerRef.current = readers[0];

      console.log('Selected fingerprint reader:', readerRef.current);

      // Ask for a PNG image (format 5). Matching needs an image, not Intermediate data.
      const format = window.Fingerprint.SampleFormat?.PngImage ?? PNG_FORMAT;
      console.log('Requesting sample format:', format, FORMAT_NAMES[format]);

      await api.startAcquisition(format, readerRef.current);

      setState(STATE.SCANNING);
      setMessage('Scanner active. ' + label);

    } catch (error) {
      console.error('DigitalPersona integration error:', error);

      setState(STATE.ERROR);
      setMessage(
        error?.message || 'Fingerprint scanner operation failed.'
      );

    } finally {
      startingRef.current = false;
    }
  }, [onCapture, label]);

  // Stop acquisition and remove registered event handlers.
  const disconnect = useCallback(async () => {
    const api = sdkRef.current;
    const reader = readerRef.current;

    if (!api) {
      readerRef.current = null;
      handlersRef.current = [];
      startingRef.current = false;
      return;
    }

    try {
      // Remove our event listeners.
      for (const { eventName, handler } of handlersRef.current) {
        try {
          api.off(eventName, handler);
        } catch (error) {
          console.warn('Could not remove SDK event:', eventName, error);
        }
      }

      handlersRef.current = [];

      // Stop fingerprint acquisition.
      if (reader) {
        await api.stopAcquisition(reader);
      }

    } catch (error) {
      console.warn('Fingerprint scanner cleanup:', error);

    } finally {
      sdkRef.current = null;
      readerRef.current = null;
      startingRef.current = false;
    }
  }, []);

  // Reset scanner for another attempt.
  const reset = useCallback(async () => {
    await disconnect();

    setState(STATE.IDLE);
    setMessage('');
    setQuality(null);
  }, [disconnect]);

  // Clean up when the component is removed.
  useEffect(() => {
    return () => {
      void disconnect();
    };
  }, [disconnect]);

  // Existing UI styling
  const ringClass = {
    [STATE.SCANNING]:
      'border-blue-400 bg-blue-50 fp-scanning',

    [STATE.SUCCESS]:
      'border-green-400 bg-green-50 fp-success',

    [STATE.ERROR]:
      'border-red-300 bg-red-50',

    [STATE.UNAVAILABLE]:
      'border-red-300 bg-red-50',
  }[state] || 'border-gray-200 bg-gray-50';

  const iconColor = {
    [STATE.SCANNING]: 'text-blue-500',
    [STATE.READY]: 'text-gray-400',
    [STATE.CONNECTING]: 'text-gray-400',
  }[state] || 'text-gray-300';

  const msgColor = {
    [STATE.SUCCESS]: 'text-green-700 font-medium',
    [STATE.ERROR]: 'text-red-600',
    [STATE.UNAVAILABLE]: 'text-red-600',
    [STATE.SCANNING]: 'text-blue-700 font-medium',
  }[state] || 'text-gray-500';

  return (
    <div className="flex flex-col items-center gap-6 py-6">

      {/* Scanner icon */}
      <div
        className={`relative flex items-center justify-center w-36 h-36 rounded-full border-4 transition-all duration-500 ${ringClass}`}
      >
        {state === STATE.SUCCESS ? (
          <CheckCircle2 size={56} className="text-green-500" />
        ) : state === STATE.ERROR || state === STATE.UNAVAILABLE ? (
          <XCircle size={56} className="text-red-400" />
        ) : (
          <Fingerprint
            size={56}
            className={`transition-colors duration-300 ${iconColor}`}
          />
        )}

        {/* Scan quality */}
        {quality !== null && state === STATE.SCANNING && (
          <div className="absolute -bottom-3 left-1/2 -translate-x-1/2">
            <span
              className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                quality === window.Fingerprint.QualityCode?.Good
                  ? 'bg-green-100 text-green-700'
                  : 'bg-yellow-100 text-yellow-700'
              }`}
            >
              {quality === window.Fingerprint.QualityCode?.Good
                ? 'Good scan quality'
                : 'Adjust finger'}
            </span>
          </div>
        )}
      </div>

      {/* Status message */}
      {message && (
        <p
          className={`text-sm text-center max-w-xs leading-relaxed ${msgColor}`}
        >
          {message}
        </p>
      )}

      {/* Setup guidance */}
      {state === STATE.UNAVAILABLE && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 max-w-sm text-sm text-amber-800">
          <div className="flex items-start gap-2">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />

            <div>
              <p className="font-medium">Scanner Setup Required</p>

              <ol className="mt-2 space-y-1 text-xs list-decimal list-inside">
                <li>Confirm HID Authentication Device Client is running.</li>
                <li>Connect your U.are.U 4500 USB fingerprint reader.</li>
                <li>Confirm Windows recognizes the fingerprint reader.</li>
                <li>Confirm the DigitalPersona scripts are loaded in index.html.</li>
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="flex gap-3">

        {state === STATE.IDLE && (
          <Button onClick={connect} size="lg">
            <Usb size={18} />
            Start Scanner
          </Button>
        )}

        {(state === STATE.ERROR || state === STATE.UNAVAILABLE) && (
          <Button onClick={reset} variant="secondary">
            Try Again
          </Button>
        )}

        {state === STATE.SUCCESS && (
          <Button onClick={reset} variant="secondary" size="sm">
            Rescan
          </Button>
        )}

        {(state === STATE.SCANNING || state === STATE.READY) && (
          <Button onClick={reset} variant="ghost" size="sm">
            Cancel
          </Button>
        )}

      </div>
    </div>
  );
}

// Development fallback — retained from your original component.
export function DevFingerprintInput({ onCapture }) {
  const [val, setVal] = useState('');

  function generate() {
    const buf = new Uint8Array(512);

    buf[0] = 0x46;
    buf[1] = 0x4D;
    buf[2] = 0x52;
    buf[3] = 0x00;

    for (let i = 8; i < 512; i++) {
      buf[i] = Math.floor(Math.random() * 256);
    }

    setVal(btoa(String.fromCharCode(...buf)));
  }

  return (
    <div className="w-full max-w-sm space-y-3">

      <div className="bg-yellow-50 border border-yellow-200 rounded-lg px-4 py-3 text-xs text-yellow-800">
        ⚠️ Dev mode — no scanner connected. Generate a fake template for testing.
      </div>

      <Button size="sm" variant="secondary" onClick={generate}>
        Generate fake template
      </Button>

      {val && (
        <>
          <textarea
            className="w-full text-xs border border-gray-200 rounded-lg p-2 resize-none font-mono"
            rows={3}
            value={val}
            onChange={e => setVal(e.target.value)}
          />

          <Button onClick={() => onCapture(val)} className="w-full">
            Use this template
          </Button>
        </>
      )}
    </div>
  );
}
