import type { Instrumentation } from "next";

// Emails server errors to ADMIN_EMAIL (see lib/errorReport.ts)
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError } = await import("./lib/errorReport");
  await reportError(err, request, context);
};
