import { useRef, useState } from "react";

import { WebXRManager } from "./xr/WebXRManager";
import { detectObjects } from "./api/api";

// ── Types ─────────────────────────────────────────────────────────────────────
interface Detection {
  label: string;
  confidence: number;
  bbox: [number, number, number, number];
}

function App() {
  const xrManager = useRef(new WebXRManager());
  const cameraInput = useRef<HTMLInputElement>(null);

  const [status, setStatus] = useState("Ready");
  const [arRunning, setArRunning] = useState(false);

  const [detections, setDetections] = useState<Detection[]>([]);
  const [selectedObject, setSelectedObject] = useState<Detection | null>(null);

  async function startAR() {
    if (!selectedObject) return;

    try {
      await xrManager.current.startAR();
      xrManager.current.setCurrentLabel(selectedObject.label);
      setArRunning(true);
      setStatus(`Tap the real ${selectedObject.label} to place its label`);
    } catch (err) {
      console.error("Failed to start AR session:", err);
      setStatus("AR failed to start. Check browser support.");
    }
  }

  function scanScene() {
    cameraInput.current?.click();
  }

  async function handleScan(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];

    if (!file) return;

    setStatus("Analyzing...");

    try {
      const result = await detectObjects(file);
      setDetections(result.detections as Detection[]);
      setSelectedObject(null);
      setStatus("Select an object");
    } catch (err) {
      console.error("Detection error:", err);
      setStatus("Detection Failed. Please try again.");
    }
  }

  return (
    <div className="min-h-screen bg-black text-white flex flex-col items-center py-10">

      <h1 className="text-4xl font-bold">
        Spatial AI Assistant
      </h1>

      <p className="mt-3 text-gray-400">
        {status}
      </p>

      {!arRunning && (
        <>
          <button
            onClick={scanScene}
            className="mt-8 bg-green-600 px-6 py-3 rounded-xl hover:bg-green-700"
          >
            Scan Scene
          </button>

          <input
            ref={cameraInput}
            hidden
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleScan}
          />

          <div className="mt-10 w-full max-w-md">

            <h2 className="text-xl font-semibold mb-4">
              Detected Objects
            </h2>

            {detections.length === 0 && (
              <p className="text-gray-500">
                No objects detected yet.
              </p>
            )}

            {detections.map((item, index) => (
              <button
                key={index}
                onClick={() => setSelectedObject(item)}
                className={`w-full rounded-lg p-4 mb-3 text-left transition ${
                  selectedObject?.label === item.label
                    ? "bg-blue-600"
                    : "bg-gray-800 hover:bg-gray-700"
                }`}
              >
                <div className="font-semibold">
                  {item.label}
                </div>

                <div className="text-gray-300">
                  {(item.confidence * 100).toFixed(1)}%
                </div>
              </button>
            ))}

            <div className="mt-8">

              <h2 className="text-xl font-semibold">
                Selected Object
              </h2>

              <p className="mt-2 text-gray-300">
                {selectedObject ? selectedObject.label : "None"}
              </p>

            </div>

            <button
              disabled={!selectedObject}
              onClick={startAR}
              className="mt-8 w-full bg-blue-600 px-6 py-3 rounded-xl disabled:bg-gray-700 disabled:cursor-not-allowed hover:bg-blue-700"
            >
              Enter AR
            </button>

          </div>
        </>
      )}

      {arRunning && selectedObject && (
        <div className="mt-8 text-center">

          <h2 className="text-2xl font-semibold">
            AR Session Running
          </h2>

          <p className="mt-3 text-gray-400">
            Tap the real <span className="text-green-400">{selectedObject.label}</span> to place its label.
          </p>

        </div>
      )}

    </div>
  );
}

export default App;
