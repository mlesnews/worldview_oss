"use client";

import { useEffect, useState } from "react";
import { useWorldViewStore } from "@/stores/worldview-store";

function Snapshot({ id, name }: { id: string; name: string }) {
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState<"Loading" | "Received" | "Unavailable">("Loading");

  useEffect(() => {
    const timer = setInterval(() => {
      setStatus("Loading");
      setRevision((n) => n + 1);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <>
      <div className="relative aspect-video bg-black">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={revision}
          src={`/api/cameras/feed?id=${encodeURIComponent(id)}&revision=${revision}`}
          alt={name}
          className={`w-full h-full object-contain ${status === "Received" ? "" : "invisible"}`}
          onLoad={() => setStatus("Received")}
          onError={() => setStatus("Unavailable")}
        />
        {status !== "Received" && (
          <div className="absolute inset-0 flex items-center justify-center text-green-400 font-mono text-sm">
            {status === "Loading" ? "Requesting image…" : "Image unavailable"}
          </div>
        )}
      </div>
      <div className="px-3 py-2 text-xs font-mono text-green-400" role="status">
        {status === "Received" ? "Image received · Capture time unknown" : status}
      </div>
    </>
  );
}

export default function CameraModal() {
  const isOpen = useWorldViewStore((s) => s.cameraModalOpen);
  const camera = useWorldViewStore((s) => s.activeCamera);
  const close = useWorldViewStore((s) => s.closeCameraModal);
  if (!isOpen || !camera) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80" role="dialog" aria-label="Camera snapshot">
      <div className="bg-[#0a0f0a] border border-green-900/50 rounded-sm max-w-[600px] w-full mx-4">
        <div className="flex items-center justify-between px-3 py-2 border-b border-green-900/30">
          <span className="text-xs font-mono text-green-400">{camera.name}</span>
          <button onClick={close} aria-label="Close" className="text-green-500 font-mono text-sm cursor-pointer">[X]</button>
        </div>
        <Snapshot key={camera.id} id={camera.id} name={camera.name} />
      </div>
    </div>
  );
}
