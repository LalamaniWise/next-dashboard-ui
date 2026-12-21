"use client";

import { useOptimistic, useTransition } from "react";
import { setSubscriptionExempt } from "@/lib/subscriptionActions";

// Ticked: paid the registration fee, so no subscription needed
const ExemptToggle = ({ studentId, exempt }: { studentId: string; exempt: boolean }) => {
  const [on, setOn] = useOptimistic(exempt);
  const [, start] = useTransition();
  return (
    <input
      type="checkbox"
      aria-label="Paid the registration fee"
      checked={on}
      onChange={(e) => {
        const next = e.target.checked;
        start(async () => {
          setOn(next);
          await setSubscriptionExempt(studentId, next);
        });
      }}
      className="h-4 w-4"
    />
  );
};

export default ExemptToggle;
