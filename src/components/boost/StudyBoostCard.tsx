import prisma from "@/lib/prisma";
import { streakOf, weeklyBoard } from "@/lib/studyBoost";
import { gradeLabel } from "@/lib/phases";
import HideNameToggle from "./HideNameToggle";

// The learner's streak, and where they stand in their grade this week
const StudyBoostCard = async ({ studentId }: { studentId: string }) => {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { gradeId: true, hideFromLeaderboard: true, grade: { select: { level: true } } },
  });
  if (!student) return null;
  const [{ streak, doneToday }, board] = await Promise.all([streakOf(studentId), weeklyBoard(student.gradeId, studentId)]);
  const me = board.rows.find((r) => r.you);
  const top = board.rows.slice(0, 5);
  const showMe = me && !top.some((r) => r.you);

  return (
    <section className="card p-4 flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-3xl ${streak ? "bg-orange-100" : "bg-gray-100 grayscale"}`} aria-hidden>🔥</span>
        <div>
          <p className="text-2xl font-bold text-gray-900">{streak} day{streak === 1 ? "" : "s"}</p>
          <p className="text-xs text-gray-500">
            {doneToday
              ? "Learning streak. Done for today: see you tomorrow!"
              : streak
              ? "Learning streak. Take a test or practise today to keep it going."
              : "Take a test or practise a past paper today to start a streak."}
          </p>
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-semibold">{gradeLabel(student.grade.level)} this week</h2>
          <span className="text-xs text-gray-500">{me ? `You're #${me.rank} · ${me.xp} XP` : "Earn XP to get on the board"}</span>
        </div>
        {top.length === 0 ? (
          <p className="text-sm text-gray-500">Nobody has earned XP yet this week. Be the first!</p>
        ) : (
          <ol className="flex flex-col gap-1 text-sm">
            {[...top, ...(showMe ? [me!] : [])].map((r) => (
              <li key={r.id} className={`flex items-center justify-between rounded-lg px-2 py-1.5 ${r.you ? "bg-indigo-50 font-semibold text-indigo-900" : ""}`}>
                <span>
                  <span className="inline-block w-7 text-gray-400">{r.rank <= 3 ? ["🥇", "🥈", "🥉"][r.rank - 1] : `#${r.rank}`}</span>
                  {r.label}
                </span>
                <span className="text-gray-600">{r.xp} XP</span>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-2 text-xs text-gray-400">Tests: 10 XP per mark. Practice: 5 XP per right answer (best round per paper). Resets Monday.</p>
        <div className="mt-2"><HideNameToggle hidden={student.hideFromLeaderboard} /></div>
      </div>
    </section>
  );
};

export default StudyBoostCard;
