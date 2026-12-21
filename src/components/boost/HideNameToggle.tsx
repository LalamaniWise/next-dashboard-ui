"use client";

import { useTransition } from "react";
import { setLeaderboardHidden } from "@/lib/studyActions";

const HideNameToggle = ({ hidden }: { hidden: boolean }) => {
  const [pending, start] = useTransition();
  return (
    <label className="flex items-center gap-2 text-xs text-gray-500">
      <input type="checkbox" checked={hidden} disabled={pending} onChange={(e) => start(() => setLeaderboardHidden(e.target.checked))} />
      Hide my name from others
    </label>
  );
};

export default HideNameToggle;
