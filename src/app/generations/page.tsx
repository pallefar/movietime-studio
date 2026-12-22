"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { StudioAppSidebar } from "@/components/ui/StudioAppSidebar";
import { UnifiedGenerationsView } from "@/components/generations/UnifiedGenerationsView";

function GenerationsContent() {
  const searchParams = useSearchParams();
  const projectId = searchParams.get("projectId") || undefined;

  return (
    <StudioAppSidebar activeNav="generations">
      <UnifiedGenerationsView projectId={projectId} />
    </StudioAppSidebar>
  );
}

export default function GenerationsPage() {
  return (
    <Suspense
      fallback={
        <StudioAppSidebar activeNav="generations">
          <div className="p-8 text-sm text-[#5E5C55]">
            Loading live generation queue &amp; generated assets...
          </div>
        </StudioAppSidebar>
      }
    >
      <GenerationsContent />
    </Suspense>
  );
}
