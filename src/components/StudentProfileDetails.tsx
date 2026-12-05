import { gradeLabel } from "@/lib/phases";
import prisma from "@/lib/prisma";
import { extraSessionsLabel, formatLabels, formatStyles } from "@/lib/subjectDelivery";

const Detail = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div>
    <dt className="text-xs text-gray-500">{label}</dt>
    <dd className="mt-0.5 text-sm text-gray-800">{value || <span className="text-gray-400">Not given</span>}</dd>
  </div>
);

const date = (d: Date) => new Intl.DateTimeFormat("en-ZA", { dateStyle: "long" }).format(d);

// Everything the school holds about a learner, shown on their own profile
const StudentProfileDetails = async ({ studentId }: { studentId: string }) => {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: {
      grade: { select: { level: true } },
      class: { select: { name: true, supervisor: { select: { name: true, surname: true } } } },
      parent: { select: { name: true, surname: true, phone: true, email: true } },
      registration: {
        select: { guardianName: true, guardianRelationship: true, guardianPhone: true, guardianEmail: true },
      },
      subjects: {
        select: { format: true, extraSessions: true, subject: { select: { name: true } } },
        orderBy: { subject: { name: "asc" } },
      },
    },
  });
  if (!student) return null;

  const { parent, registration: reg } = student;
  const guardian = parent
    ? [`${parent.name} ${parent.surname}`, parent.phone, parent.email]
    : reg
    ? [`${reg.guardianName} (${reg.guardianRelationship})`, reg.guardianPhone, reg.guardianEmail]
    : [];

  return (
    <div className="card p-6 flex flex-col gap-5">
      <h2 className="text-lg font-semibold">Your details</h2>
      <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <Detail label="Student number" value={student.studentNumber && <span className="font-mono">{student.studentNumber}</span>} />
        <Detail label="Grade" value={gradeLabel(student.grade.level)} />
        <Detail label="Class" value={student.class.name} />
        <Detail
          label="Class supervisor"
          value={student.class.supervisor && `${student.class.supervisor.name} ${student.class.supervisor.surname}`}
        />
        <Detail label="Date of birth" value={date(student.birthday)} />
        <Detail label="Sex" value={student.sex === "MALE" ? "Male" : "Female"} />
        <Detail label="Phone" value={student.phone} />
        <Detail label="Email" value={student.email} />
        <Detail label="Address" value={student.address} />
        <Detail
          label={parent ? "Parent" : "Parent or guardian"}
          value={guardian.length > 0 && guardian.filter(Boolean).join(" · ")}
        />
        <Detail label="Joined" value={date(student.createdAt)} />
      </dl>
      <div>
        <h3 className="text-xs text-gray-500 mb-2">Subjects</h3>
        {student.subjects.length === 0 ? (
          <p className="text-sm text-gray-400">No subjects yet. Ask the school to add them.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-gray-100">
            {student.subjects.map((s) => (
              <li key={s.subject.name} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="text-gray-800">{s.subject.name}</span>
                <span className="flex items-center gap-2">
                  {s.extraSessions > 0 && <span className="text-xs text-gray-500">+ {extraSessionsLabel(s.extraSessions)}</span>}
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${formatStyles[s.format]}`}>
                    {formatLabels[s.format]}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default StudentProfileDetails;
