// src/components/voter/FingerprintScanner.jsx
// ─────────────────────────────────────────────────────────
//  DigitalPersona U.are.U 4500 — Web SDK Integration
//
//  HOW THE DP WEB AGENT WORKS:
//  ────────────────────────────────────────────────────────
//  1. Install "DigitalPersona One Touch for Windows" on the voter's PC
//     (includes the Web Agent service that starts automatically)
//  2. The agent exposes a WebSocket server on wss://localhost:15896
//  3. DigitalPersona provides a JS library (es6.min.js or dpwebsdk.js)
//     that wraps the WebSocket into a clean async API
//  4. We connect, call startCapture(), wait for the 'sample' event,
//     then get a base64 template from e.samples[0]
//
//  SDK DOWNLOAD:
//     https://www.crossmatch.com/digitalpersona-developer/
//     File: DigitalPersona Web SDK for Windows (includes es6.min.js)
//     Place it in: public/dp-web-sdk/es6.min.js
//     Then add to index.html: <script src="/dp-web-sdk/es6.min.js"></script>
//
//  This component handles:
//  - Loading the DP SDK from the script tag
//  - Connecting to the local agent
//  - Showing scanning animations and feedback
//  - Calling onCapture(base64Template) when done
//  - Fallback "paste template" mode for development
// ─────────────────────────────────────────────────────────
import { useState, useEffect, useRef, useCallback } from 'react';
import { Fingerprint, CheckCircle2, XCircle, AlertTriangle, Usb } from 'lucide-react';
import { Button } from '../ui/Button.jsx';

// States the scanner can be in
const STATE = {
  IDLE:       'idle',       // waiting to start
  CONNECTING: 'connecting', // loading SDK + connecting to agent
  READY:      'ready',      // connected, waiting for finger
  SCANNING:   'scanning',   // finger on scanner, capturing
  SUCCESS:    'success',    // capture complete
  ERROR:      'error',      // something went wrong
  UNAVAILABLE:'unavailable',// DP Web Agent not found (not installed)
};

export function FingerprintScanner({ onCapture, label = 'Place finger on scanner' }) {
  const [state,   setState]   = useState(STATE.IDLE);
  const [message, setMessage] = useState('');
  const [quality, setQuality] = useState(null); // 0-100

  // References to DP SDK objects so we can clean up
  const readerRef  = useRef(null);
  const sdkRef     = useRef(null);

  // ── Connect to DigitalPersona Web Agent ────────────────
  
    const connect = useCallback(async () => {
      setState(STATE.CONNECTING);
      setMessage('Connecting to fingerprint scanner...');

      if (typeof window.Fingerprint?.WebApi !== 'function') {
        setState(STATE.UNAVAILABLE);
        setMessage('DigitalPersona JavaScript SDK has not loaded.');
        return;
      }

      try {
        const api = new window.Fingerprint.WebApi();
        sdkRef.current = api;

        // Reader connected
        api.onDeviceConnected = () => {
          setState(STATE.READY);
          setMessage('Scanner connected. ' + label);
        };

        // Reader disconnected
        api.onDeviceDisconnected = () => {
          setState(STATE.IDLE);
          setMessage('Fingerprint reader disconnected.');
        };

        // Acquisition started
        api.onAcquisitionStarted = () => {
          setState(STATE.SCANNING);
          setMessage(label);
        };

        // Fingerprint quality
        api.onQualityReported = (event) => {
          const value = event.quality;
          setQuality(value);

          const good =
            value === window.Fingerprint.QualityCode?.Good;

          setMessage(
            good
              ? 'Good scan quality. Keep your finger steady.'
              : `Scan quality reported: ${value}. Adjust your finger if necessary.`
          );
        };

        // Fingerprint successfully captured
        api.onSamplesAcquired = (e) => {
        try {
          const b64 = extractSample(e.samples);
          setState(STATE.SUCCESS);
          setMessage('Fingerprint captured!');
          onCapture(b64);
        } catch {
          setState(STATE.ERROR);
          setMessage('Could not read the scan. Please try again.');
        }
      };

        // Reader error
        api.onErrorOccurred = (event) => {
          setState(STATE.ERROR);
          setMessage(`Fingerprint reader error. Code: ${event.error}`);
        };

        // IMPORTANT:
        // enumerateDevices() establishes communication with the HID agent.
        // Do not call connect() or subscribe() in this installed runtime.
        const readers = await api.enumerateDevices();

        if (!readers || readers.length === 0) {
          setState(STATE.UNAVAILABLE);
          setMessage(
            'HID agent responded, but no compatible fingerprint reader was found.'
          );
          return;
        }

        readerRef.current = readers[0];

        console.log('DigitalPersona reader selected:', readers[0]);

        await api.startAcquisition(
          window.Fingerprint.SampleFormat.Intermediate,
          readerRef.current
        );

setState(STATE.SCANNING);
setMessage('Scanner is ready. ' + label);

        const samples = JSON.parse(event.samples);
        const sample = samples[0];

        console.log('Sample format:', event.sampleFormat);
        console.log('Sample properties:', Object.keys(sample));
        console.log('Biometric header:', sample.Header);
        console.log('Feature data length:', sample.Data?.length);

        setState(STATE.SCANNING);
        setMessage('Scanner is ready. ' + label);

      } catch (error) {
        console.error('DigitalPersona scanner error:', error);

        setState(STATE.ERROR);
        setMessage(
          `Fingerprint scanner error: ${error?.message || String(error)}`
        );
      }
    }, [onCapture, label]);


  // ── Disconnect / cleanup ───────────────────────────────
  
    const disconnect = useCallback(async () => {
      const api = sdkRef.current;
      const deviceId = readerRef.current;

      try {
        if (api && deviceId) {
          await api.stopAcquisition(deviceId);
        }
      } catch (error) {
        console.warn('Scanner cleanup:', error);
      } finally {
        sdkRef.current = null;
        readerRef.current = null;
      }
    }, []);
 

  // ── Reset to try again ─────────────────────────────────
  const reset = useCallback(async () => {
    await disconnect();
    setState(STATE.IDLE);
    setMessage('');
    setQuality(null);
  }, [disconnect]);

  // Cleanup on unmount
  useEffect(() => () => { disconnect(); }, [disconnect]);

  // ── Render ─────────────────────────────────────────────
  return (
    <div className="flex flex-col items-center gap-6 py-6">
      {/* Scanner icon with state-based animation */}
      <div className={`
        relative flex items-center justify-center
        w-36 h-36 rounded-full border-4
        transition-all duration-500
        ${state === STATE.SCANNING ? 'border-blue-400 bg-blue-50 fp-scanning' : ''}
        ${state === STATE.SUCCESS  ? 'border-green-400 bg-green-50 fp-success'  : ''}
        ${state === STATE.ERROR || state === STATE.UNAVAILABLE
                                   ? 'border-red-300 bg-red-50'   : ''}
        ${state === STATE.IDLE || state === STATE.CONNECTING || state === STATE.READY
                                   ? 'border-gray-200 bg-gray-50' : ''}
      `}>
        {state === STATE.SUCCESS ? (
          <CheckCircle2 size={56} className="text-green-500" />
        ) : state === STATE.ERROR || state === STATE.UNAVAILABLE ? (
          <XCircle size={56} className="text-red-400" />
        ) : (
          <Fingerprint
            size={56}
            className={`
              transition-colors duration-300
              ${state === STATE.SCANNING  ? 'text-blue-500' : ''}
              ${state === STATE.CONNECTING || state === STATE.READY ? 'text-gray-400' : ''}
              ${state === STATE.IDLE      ? 'text-gray-300' : ''}
            `}
          />
        )}

        {/* Quality ring */}
        {quality !== null && state === STATE.SCANNING && (
          <div className="absolute -bottom-3 left-1/2 -translate-x-1/2">
            <span className={`
              text-xs font-bold px-2 py-0.5 rounded-full
              ${quality === 0
              ? 'bg-green-100 text-green-700'
              : 'bg-yellow-100 text-yellow-700'}
            `}>
              {quality === 0 ? 'Good scan quality' : 'Adjust finger'}
            </span>
          </div>
        )}
      </div>

      {/* Message */}
      {message && (
        <p className={`text-sm text-center max-w-xs leading-relaxed
          ${state === STATE.SUCCESS  ? 'text-green-700 font-medium' : ''}
          ${state === STATE.ERROR || state === STATE.UNAVAILABLE ? 'text-red-600' : ''}
          ${state === STATE.SCANNING ? 'text-blue-700 font-medium' : ''}
          ${state === STATE.IDLE || state === STATE.READY || state === STATE.CONNECTING
                                     ? 'text-gray-500'  : ''}
        `}>
          {message}
        </p>
      )}

      {/* Unavailable: show install guidance */}
      {state === STATE.UNAVAILABLE && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 max-w-sm text-sm text-amber-800">
          <div className="flex items-start gap-2">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Scanner Setup Required</p>
              <ol className="mt-2 space-y-1 text-xs list-decimal list-inside">
                <li>Install <strong>DigitalPersona One Touch for Windows</strong></li>
                <li>Download the Web SDK (<code>es6.min.js</code>) from DigitalPersona developer portal</li>
                <li>Place it at <code>public/dp-web-sdk/es6.min.js</code></li>
                <li>Plug in your U.are.U 4500 USB scanner</li>
                <li>Restart your browser and try again</li>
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

// ─────────────────────────────────────────────────────────
//  DEV FALLBACK: ManualTemplateInput
//  When the DP scanner isn't available (e.g. running on
//  Linux dev machine), paste a base64 template manually.
//  Use this during development only.
// ─────────────────────────────────────────────────────────
export function ManualTemplateInput({ onCapture }) {
  const [value, setValue] = useState('');
  const [mode,  setMode]  = useState('paste'); // 'paste' | 'generate'

  function handleGenerate() {
    // Generate a fake template for dev testing
    const buf = new Uint8Array(512);
    buf[0] = 0x46; buf[1] = 0x4D; buf[2] = 0x52; buf[3] = 0x00;
    for (let i = 8; i < 512; i++) buf[i] = Math.floor(Math.random() * 256);
    const b64 = btoa(String.fromCharCode(...buf));
    setValue(b64);
  }

  return (
    <div className="w-full max-w-sm space-y-3">
      <div className="bg-yellow-50 border border-yellow-200 rounded-lg px-4 py-3 text-xs text-yellow-800">
        ⚠️ Development mode — DP scanner not available. Use fake template for testing.
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" onClick={handleGenerate}>
          Generate fake template
        </Button>
      </div>
      {value && (
        <>
          <textarea
            className="w-full text-xs border border-gray-200 rounded-lg p-2 resize-none font-mono"
            rows={4}
            value={value}
            onChange={e => setValue(e.target.value)}
          />
          <Button onClick={() => onCapture(value)} className="w-full">
            Use this template
          </Button>
        </>
      )}
    </div>
  );
}
