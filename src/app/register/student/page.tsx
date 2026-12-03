import StudentRegistrationForm from "@/components/forms/StudentRegistrationForm";
import { getContractTerms } from "@/lib/contract";
import prisma from "@/lib/prisma";
import { subjectOptions } from "@/lib/fees";
import { getSettings } from "@/lib/schoolSettings";

const StudentRegisterPage = async () => {
  const [grades, subjects, rates, { schoolName, registrationFee }] = await Promise.all([
    prisma.grade.findMany({ orderBy: { level: "asc" }, select: { id: true, level: true } }),
    prisma.subject.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, formats: true, grades: { select: { id: true } } },
    }),
    prisma.feeRate.findMany(),
    getSettings(),
  ]);
  // Learners see what each choice costs; they're invoiced on submitting
  const priced = subjectOptions(subjects, rates);

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold text-gray-800">Student registration</h1>
        <p className="text-sm text-gray-500 mt-1">
          Fill in every section. The school reviews each registration before
          your account is activated.
        </p>
      </div>
      <StudentRegistrationForm
        grades={grades}
        subjects={priced}
        registrationFee={registrationFee}
        schoolName={schoolName}
        terms={getContractTerms(schoolName)}
      />
    </>
  );
};

export default StudentRegisterPage;
