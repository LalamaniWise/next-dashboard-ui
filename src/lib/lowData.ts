import "server-only";
import { cookies } from "next/headers";

// Save-data mode, switched on under Settings (a cookie, so it's per device)
export const lowDataOn = async () => (await cookies()).get("lowdata")?.value === "1";
