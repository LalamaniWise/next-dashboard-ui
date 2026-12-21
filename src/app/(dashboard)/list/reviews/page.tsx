import Link from "next/link";
import ReviewForm from "@/components/reviews/ReviewForm";
import ReviewModeration from "@/components/reviews/ReviewModeration";
import Stars from "@/components/reviews/Stars";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";

const STATUS_STYLE: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  APPROVED: "bg-emerald-100 text-emerald-800",
  HIDDEN: "bg-gray-100 text-gray-600",
};

// Learners and parents write their review here; admins approve them for the website
const ReviewsPage = async () => {
  const { userId, role } = await auth();
  if (!userId) return null;

  if (role !== "admin") {
    const mine = await prisma.testimonial.findUnique({ where: { userId } });
    return (
      <div className="card p-6 m-4 mt-0 max-w-2xl">
        <h1 className="text-xl font-semibold">Rate us</h1>
        <p className="mt-1 mb-5 text-sm text-gray-600">
          Your rating and a few words help other families choose. Only your first name, surname initial and grade (or
          &ldquo;Parent&rdquo;) are shown.
        </p>
        <ReviewForm rating={mine?.rating} text={mine?.text} status={mine?.status} />
      </div>
    );
  }

  const reviews = await prisma.testimonial.findMany({ orderBy: [{ status: "asc" }, { updatedAt: "desc" }] });
  const approved = reviews.filter((r) => r.status === "APPROVED");
  const avg = approved.length ? approved.reduce((a, r) => a + r.rating, 0) / approved.length : 0;

  return (
    <div className="card p-4 m-4 mt-0 flex-1">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold">Reviews</h1>
          <p className="text-xs text-gray-500">
            Approve reviews to show them on the website&apos;s home page.{" "}
            {approved.length > 0 && (
              <>
                Showing {approved.length} · average <Stars value={avg} size="text-xs" /> {avg.toFixed(1)}
              </>
            )}
          </p>
        </div>
        <Link href="/#reviews" className="text-sm text-indigo-700 hover:underline">View on the website →</Link>
      </div>
      {reviews.length === 0 ? (
        <p className="text-sm text-gray-500">No reviews yet. Learners and parents can write one under &ldquo;Reviews&rdquo; in their menu.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {reviews.map((r) => (
            <li key={r.id} className="rounded-xl border border-gray-100 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <Stars value={r.rating} />
                  <span className="text-sm font-semibold">{r.displayName}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[r.status]}`}>{r.status.toLowerCase()}</span>
                </div>
                <ReviewModeration id={r.id} status={r.status} />
              </div>
              <p className="mt-2 text-sm text-gray-700">&ldquo;{r.text}&rdquo;</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default ReviewsPage;
