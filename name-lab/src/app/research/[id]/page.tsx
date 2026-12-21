"use client";

import { ArrowLeft } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Disclaimer } from "@/components/Disclaimer";
import { ResultCard } from "@/components/ResultCard";
import { EmptyState, LinkButton, Skeleton } from "@/components/ui";
import type { ResearchRow } from "@/lib/types";

export default function EvidencePage() {
  const { id } = useParams<{ id: string }>();
  const [row, setRow] = useState<ResearchRow | null | undefined>(undefined);

  useEffect(() => {
    fetch(`/api/research/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setRow(d?.row ?? null))
      .catch(() => setRow(null));
  }, [id]);

  return (
    <div className="mx-auto max-w-[800px]">
      <LinkButton href="/possible" variant="ghost" icon={<ArrowLeft aria-hidden className="size-5" />} className="-ml-4">Possible list</LinkButton>
      <h1 className="mt-2 mb-6 text-title">Evidence</h1>
      {row === undefined ? (
        <Skeleton className="h-96" />
      ) : row === null ? (
        <EmptyState icon={null} title="Research not found" action={<LinkButton href="/research" variant="primary">Go to Research</LinkButton>}>
          It may have been re-run or removed.
        </EmptyState>
      ) : (
        <ResultCard row={row} onChange={(r) => setRow(r)} evidenceOpen />
      )}
      <Disclaimer />
    </div>
  );
}
