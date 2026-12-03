"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import {
  callNextInQueueAction,
  checkInStopAction,
  checkOutStopAction,
} from "@/lib/actions/visitors";
import { Check, PhoneCall, PlayCircle } from "lucide-react";

function useRun() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  function run(action: () => Promise<unknown>) {
    startTransition(async () => {
      await action();
      router.refresh();
    });
  }
  return { pending, run };
}

export function CallNextButton({
  departmentId,
  disabled,
}: {
  departmentId: string;
  disabled?: boolean;
}) {
  const { pending, run } = useRun();
  return (
    <Button
      variant="secondary"
      disabled={pending || disabled}
      onClick={() => run(() => callNextInQueueAction(departmentId))}
    >
      <PhoneCall className="h-4 w-4" />
      {pending ? "Calling..." : "Call next"}
    </Button>
  );
}

export function ServeButton({ stopId }: { stopId: string }) {
  const { pending, run } = useRun();
  return (
    <Button
      variant="secondary"
      className="min-h-8 px-2.5 py-1 text-xs"
      disabled={pending}
      onClick={() => run(() => checkInStopAction(stopId))}
    >
      <PlayCircle className="h-3.5 w-3.5" />
      {pending ? "..." : "Serve"}
    </Button>
  );
}

export function CompleteButton({ stopId }: { stopId: string }) {
  const { pending, run } = useRun();
  return (
    <Button
      variant="success"
      className="min-h-8 px-2.5 py-1 text-xs"
      disabled={pending}
      onClick={() => run(() => checkOutStopAction(stopId))}
    >
      <Check className="h-3.5 w-3.5" />
      {pending ? "..." : "Complete"}
    </Button>
  );
}
