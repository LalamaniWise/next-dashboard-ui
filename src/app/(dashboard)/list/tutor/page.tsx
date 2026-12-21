import NovaChat from "@/components/tutor/NovaChat";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { DAILY_LIMIT, usedToday } from "@/lib/tutor";

export const maxDuration = 60;

// Learners only (see routeAccessMap): chat with NOVA, the study tutor
const TutorPage = async ({ searchParams }: { searchParams: Promise<{ q?: string }> }) => {
  const { q } = await searchParams;
  const { userId } = await auth();
  const [messages, used, student] = await Promise.all([
    prisma.tutorMessage.findMany({ where: { studentId: userId! }, orderBy: { id: "desc" }, take: 40, select: { id: true, role: true, content: true, hasImage: true } }),
    usedToday(userId!),
    prisma.student.findUnique({ where: { id: userId! }, select: { name: true } }),
  ]);
  return (
    <div className="m-4 mt-0">
      <NovaChat name={student?.name ?? ""} initial={messages.reverse()} left={Math.max(0, DAILY_LIMIT - used)} limit={DAILY_LIMIT} draft={q?.slice(0, 500) ?? ""} />
    </div>
  );
};

export default TutorPage;
