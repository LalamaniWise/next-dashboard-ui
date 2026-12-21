import Link from "next/link";
import { notFound } from "next/navigation";
import PracticeReview from "@/components/practice/PracticeReview";
import PracticeRunner from "@/components/practice/PracticeRunner";
import { auth } from "@/lib/auth";
import { mayPractise } from "@/lib/practice";
import prisma from "@/lib/prisma";

export const maxDuration = 300;

const PracticePaperPage = async ({ params }: { params: Promise<{ id: string }> }) => {
  const [{ userId, role }, { id: raw }] = await Promise.all([auth(), params]);
  const id = parseInt(raw);
  if (!id) notFound();
  const paper = await prisma.pastPaper.findUnique({
    where: { id },
    include: { practiceQuestions: { orderBy: { position: "asc" } } },
  });
  if (!paper || !paper.practiceStatus) notFound();
  const questions = paper.practiceQuestions.map((q) => ({ id: q.id, question: q.question, options: JSON.parse(q.options) as string[], answer: q.answer, explanation: q.explanation }));

  if (role === "admin") {
    return (
      <div className="card p-4 m-4 mt-0">
        <Link href="/list/practice" className="text-sm text-indigo-700 hover:underline">← Practice</Link>
        <h1 className="mt-2 text-lg font-semibold">{paper.title}</h1>
        <PracticeReview paperId={paper.id} status={paper.practiceStatus} error={paper.practiceError} questions={questions} />
      </div>
    );
  }

  if (role !== "student" || !(await mayPractise(userId!, id))) {
    return (
      <div className="card p-6 m-4 mt-0">
        <h1 className="text-lg font-semibold">{paper.title}</h1>
        <p className="mt-2 text-sm text-gray-600">This practice isn't open for you. If it's one of your subjects, <Link href="/list/subscribe" className="font-semibold text-indigo-700 underline">subscribe</Link> to unlock it.</p>
      </div>
    );
  }
  return (
    <div className="m-4 mt-0">
      <Link href="/list/practice" className="text-sm text-indigo-700 hover:underline">← All practice</Link>
      <h1 className="mt-2 mb-3 text-lg font-semibold">{paper.title}</h1>
      {/* The answers are only sent once the learner hands in */}
      <PracticeRunner paperId={paper.id} questions={questions.map(({ id, question, options }) => ({ id, question, options }))} />
    </div>
  );
};

export default PracticePaperPage;
