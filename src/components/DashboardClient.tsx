"use client";

import React, { useState } from "react";
import VlogRecorder from "@/components/VlogRecorder";
import VlogTimeline from "@/components/VlogTimeline";

export default function DashboardClient({ userEmail }: { userEmail: string }) {
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [cameraOpenTrigger, setCameraOpenTrigger] = useState(0);

  return (
    <div className="w-full max-w-lg mx-auto space-y-4">
      <VlogRecorder
        userEmail={userEmail}
        openSignal={cameraOpenTrigger}
        onUploadSuccess={() => setRefreshTrigger((prev) => prev + 1)}
      />
      <VlogTimeline
        refreshTrigger={refreshTrigger}
        currentUserEmail={userEmail}
        onOpenCamera={() => setCameraOpenTrigger((prev) => prev + 1)}
      />
    </div>
  );
}