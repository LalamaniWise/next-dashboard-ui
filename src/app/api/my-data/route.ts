import { auth } from "@/lib/auth";
import { exportFor } from "@/lib/myData";
import { NextResponse } from "next/server";

// Signed-in learners and parents download their personal information (POPIA)
export const GET = async () => {
  const { userId, role } = await auth();
  if (!userId || (role !== "student" && role !== "parent")) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const data = await exportFor(userId, role);
  if (!data) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="my-information-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
};
