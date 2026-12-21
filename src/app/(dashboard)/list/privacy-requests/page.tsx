import Link from "next/link";
import RequestCloser from "@/components/privacy/RequestCloser";
import prisma from "@/lib/prisma";

const day = (d: Date) => d.toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Johannesburg" });

// Admins only: POPIA deletion requests from learners and parents
const PrivacyRequestsPage = async () => {
  const requests = await prisma.dataRequest.findMany({ orderBy: [{ status: "desc" }, { createdAt: "desc" }], take: 100 });
  const open = requests.filter((r) => r.status === "OPEN");
  const done = requests.filter((r) => r.status !== "OPEN");
  return (
    <div className="card p-4 m-4 mt-0">
      <h1 className="text-lg font-semibold">Privacy requests</h1>
      <p className="text-xs text-gray-500">
        Learners and parents can download their own information from Settings. Requests to delete it come here. Delete the
        account under Students or Parents, keep what the law requires (like payment records), then mark it done.{" "}
        <Link href="/privacy" className="text-indigo-700 underline" target="_blank">Privacy notice</Link>
      </p>
      <h2 className="mt-4 font-semibold">Open ({open.length})</h2>
      {open.length === 0 && <p className="text-sm text-gray-500">None.</p>}
      <ul className="flex flex-col gap-3">
        {open.map((r) => (
          <li key={r.id} className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="font-medium">{r.name} <span className="text-xs text-gray-500">({r.role})</span></span>
              <span className="text-xs text-gray-500">asked {day(r.createdAt)}</span>
            </div>
            {r.reason && <p className="mt-1 text-gray-700">“{r.reason}”</p>}
            <Link href={r.role === "student" ? `/list/students/${r.userId}` : `/list/parents?search=${encodeURIComponent(r.name)}`} className="text-xs text-indigo-700 underline">Find them</Link>
            <RequestCloser id={r.id} />
          </li>
        ))}
      </ul>
      {done.length > 0 && (
        <>
          <h2 className="mt-6 font-semibold">Handled</h2>
          <ul className="divide-y divide-gray-100 text-sm">
            {done.map((r) => (
              <li key={r.id} className="py-2">
                <span className="font-medium">{r.name}</span> · {r.status === "DONE" ? "done" : "declined"} {r.handledAt ? day(r.handledAt) : ""}
                {r.note && <span className="text-gray-500"> · {r.note}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
};

export default PrivacyRequestsPage;
