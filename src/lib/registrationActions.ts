"use server";

import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { cookies } from "next/headers";
import { Prisma } from "@prisma/client";
import { auth } from "./auth";
import { CONTRACT_VERSION } from "./contract";
import { appUrl, emailConfigured, sendEmail } from "./email";
import {
  approveRegistrationSchema,
  ApproveRegistrationSchema,
  linkChildSchema,
  LinkChildSchema,
  parentRegistrationSchema,
  ParentRegistrationSchema,
  studentRegistrationSchema,
  StudentRegistrationSchema,
} from "./formValidationSchemas";
import { gradeLabel, phaseOf } from "./phases";
import prisma from "./prisma";
import { nextStudentNumber } from "./studentNumber";
import { blockedFor, clientIp, recordAttempt, waitMessage } from "./rateLimit";

// Wrong student number / date of birth pairs allowed per hour, so numbers
// can't be tried one after another until a child matches
const CHILD_GUESS_LIMIT = 10;
// Registrations accepted per device/network per hour, against spam
const REGISTRATION_LIMIT = 10;

const childGuessKeys = async (userId?: string) => [
  `child:ip:${await clientIp()}`,
  ...(userId ? [`child:user:${userId}`] : []),
];

const childGuessWait = (keys: string[]) =>
  Math.max(...keys.map((k) => blockedFor(k, CHILD_GUESS_LIMIT)));

const recordChildGuess = (keys: string[], message: string) => {
  if (message === NO_MATCH) keys.forEach((k) => recordAttempt(k, 60));
};
import { subjectChoicesProblem } from "./subjectChoices";
import { invoiceNumbers } from "./fees";
import { getSettings } from "./schoolSettings";
import {
  createRegistrationInvoice,
  emailRegistrationInvoice,
  moveRegistrationInvoice,
  registrationInvoiceUrl,
} from "./registrationInvoice";

type RegistrationState = {
  success: boolean;
  error: boolean;
  message?: string;
  studentNumber?: string;
  // The invoice sent with a student registration, for the thank-you screen
  invoice?: {
    number: string;
    lines: { description: string; amount: number }[];
    total: number;
    dueDate: string;
    url: string;
    bankDetails: string | null;
    emailed: boolean;
  };
};

const fail = (message: string): RegistrationState => ({
  success: false,
  error: true,
  message,
});

const errorMessage = (err: unknown, fallback: string) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002"
    ? "That username, email or phone number is already in use."
    : fallback;

// Taken by an account, or held by a registration still waiting for approval
const isUsernameTaken = async (username: string) => {
  const [user, pending] = await Promise.all([
    prisma.user.findUnique({ where: { username }, select: { id: true } }),
    prisma.studentRegistration.findFirst({
      where: { username, status: "PENDING" },
      select: { id: true },
    }),
  ]);
  return !!user || !!pending;
};

const sameDay = (a: Date, b: Date) =>
  a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);

const NO_MATCH =
  "No student matches that student number and date of birth. Check both and try again.";
const ALREADY_LINKED =
  "That student is already linked to a parent account. Contact the school if this is wrong.";

// Finds the child a parent is claiming. They must know both the student
// number and the date of birth, so a guessed number alone isn't enough.
const findChild = async (
  tx: Prisma.TransactionClient,
  studentNumber: string,
  birthday: Date
) => {
  const student = await tx.student.findUnique({
    where: { studentNumber },
    select: { id: true, birthday: true, parentId: true, grade: { select: { level: true } } },
  });
  if (student) {
    if (!sameDay(student.birthday, birthday)) return { error: NO_MATCH };
    if (student.parentId) return { error: ALREADY_LINKED };
    return { studentId: student.id, gradeLevel: student.grade.level };
  }

  const registration = await tx.studentRegistration.findUnique({
    where: { studentNumber },
    select: { id: true, birthday: true, parentId: true, status: true, grade: { select: { level: true } } },
  });
  if (
    !registration ||
    registration.status !== "PENDING" ||
    !sameDay(registration.birthday, birthday)
  ) {
    return { error: NO_MATCH };
  }
  if (registration.parentId) return { error: ALREADY_LINKED };
  return { registrationId: registration.id, gradeLevel: registration.grade.level };
};

const linkChildToParent = (
  tx: Prisma.TransactionClient,
  child: { studentId?: string; registrationId?: string },
  parentId: string
) =>
  child.studentId
    ? tx.student.update({ where: { id: child.studentId }, data: { parentId } })
    : tx.studentRegistration.update({
        where: { id: child.registrationId },
        data: { parentId },
      });

// Tells the school someone is waiting for approval: the website's contact
// email and every admin with an email address. Sent after the response, so
// a slow or failing mail server never holds up or breaks a registration.
const notifySchool = async (subject: string, lines: string[]) => {
  if (!emailConfigured()) return;
  const link = `${await appUrl()}/list/registrations`;
  after(async () => {
    try {
      const [{ contactEmail }, admins] = await Promise.all([
        getSettings(),
        prisma.admin.findMany({ where: { email: { not: null } }, select: { email: true } }),
      ]);
      const to = [
        ...new Set([contactEmail, ...admins.map((a) => a.email)].filter((e): e is string => !!e).map((e) => e.toLowerCase())),
      ];
      if (to.length === 0) return;
      await sendEmail({
        to: to.join(", "),
        subject,
        text: [...lines, "", `Approve or reject it under Registrations: ${link}`].join("\n"),
      });
    } catch (err) {
      console.log(err);
    }
  });
};

// Thrown inside a transaction to roll it back with a message for the user
class RegistrationError extends Error {}

// The parent chose the other school phase from their child's
class PhaseMismatch extends Error {}

export const registerStudent = async (
  _state: RegistrationState,
  data: StudentRegistrationSchema
): Promise<RegistrationState> => {
  const parsed = studentRegistrationSchema.safeParse(data);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Check the form and try again.");
  }
  const d = parsed.data;

  const registerKey = `register:ip:${await clientIp()}`;
  const wait = blockedFor(registerKey, REGISTRATION_LIMIT);
  if (wait) return fail(waitMessage("registrations from this device", wait));

  try {
    if (await isUsernameTaken(d.username)) {
      return fail("That username is already taken. Choose another one.");
    }

    const grade = await prisma.grade.findUnique({ where: { id: d.gradeId } });
    if (!grade) return fail("Choose the grade you are enrolling into.");
    if (phaseOf(grade.level) !== d.phase) {
      return fail(
        `${gradeLabel(grade.level)} isn't in ${d.phase === "PRIMARY" ? "primary" : "secondary"} school. Check the school and the grade.`
      );
    }

    const subjectProblem = await subjectChoicesProblem(d.subjects, d.gradeId);
    if (subjectProblem) return fail(subjectProblem);

    const password = await bcrypt.hash(d.password, 10);
    const { registrationFee, bankDetails } = await getSettings();
    // A friend's invite code, kept from /register?ref=CODE (see RefCapture)
    const ref = (await cookies()).get("cms_ref")?.value?.toUpperCase();
    const referredByCode = ref && /^[A-Z0-9]{3,20}$/.test(ref) ? ref : null;

    // Two people registering at the same moment can draw the same student
    // or invoice number; the unique index rejects one of them, which then
    // tries again
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const { registration, invoice } = await prisma.$transaction(async (tx) => {
          const registration = await tx.studentRegistration.create({
            data: {
              studentNumber: await nextStudentNumber(tx),
              username: d.username,
              password,
              name: d.name,
              surname: d.surname,
              email: d.email || null,
              phone: d.phone || null,
              address: d.address,
              // No longer asked on the form; the column is still required
              bloodType: "Unknown",
              sex: d.sex,
              birthday: d.birthday,
              gradeId: d.gradeId,
              phase: d.phase,
              previousSchool: d.previousSchool || null,
              lastGradeCompleted: d.lastGradeCompleted || null,
              medicalNotes: d.medicalNotes || null,
              guardianName: d.guardianName,
              guardianRelationship: d.guardianRelationship,
              guardianPhone: d.guardianPhone,
              guardianEmail: d.guardianEmail || null,
              referredByCode,
              privacyConsentAt: new Date(),
              contractVersion: CONTRACT_VERSION,
              contractSignature: d.contractSignature,
              contractSignedAt: new Date(),
              subjects: {
                create: d.subjects.map(({ subjectId, format, extraSessions }) => ({
                  subjectId,
                  format,
                  extraSessions,
                })),
              },
            },
          });
          const invoice = await createRegistrationInvoice(
            tx,
            registration.id,
            d.subjects,
            registrationFee
          );
          return { registration, invoice };
        });
        recordAttempt(registerKey, 60);
        revalidatePath("/list/registrations");
        await notifySchool(`New student registration: ${d.name} ${d.surname}, ${gradeLabel(grade.level)}`, [
          `${d.name} ${d.surname} registered for ${gradeLabel(grade.level)} (student number ${registration.studentNumber}).`,
          `Parent or guardian: ${d.guardianName} (${d.guardianRelationship}), ${d.guardianPhone}${d.guardianEmail ? `, ${d.guardianEmail}` : ""}`,
        ]);
        return {
          success: true,
          error: false,
          studentNumber: registration.studentNumber,
          invoice: invoice
            ? {
                number: invoice.number,
                lines: invoice.lines.map(({ description, amount }) => ({ description, amount })),
                total: invoice.total,
                dueDate: invoice.dueDate.toISOString(),
                url: await registrationInvoiceUrl(invoice.token),
                bankDetails,
                emailed: await emailRegistrationInvoice(registration.id),
              }
            : undefined,
        };
      } catch (err) {
        const target = String(
          err instanceof Prisma.PrismaClientKnownRequestError ? err.meta?.target : ""
        );
        const numberClash =
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002" &&
          /number/i.test(target);
        if (!numberClash) throw err;
      }
    }
    return fail("The registration could not be saved. Please try again.");
  } catch (err) {
    console.log(err);
    return fail(errorMessage(err, "The registration could not be saved."));
  }
};

export const registerParent = async (
  _state: RegistrationState,
  data: ParentRegistrationSchema
): Promise<RegistrationState> => {
  const parsed = parentRegistrationSchema.safeParse(data);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Check the form and try again.");
  }
  const d = parsed.data;
  const id = randomUUID();

  const guessKeys = await childGuessKeys();
  const wait = childGuessWait(guessKeys);
  if (wait) return fail(waitMessage("unmatched student numbers", wait));

  try {
    if (await isUsernameTaken(d.username)) {
      return fail("That username is already taken. Choose another one.");
    }
    const password = await bcrypt.hash(d.password, 10);

    await prisma.$transaction(async (tx) => {
      const child = await findChild(tx, d.studentNumber, d.childBirthday);
      if ("error" in child) throw new RegistrationError(child.error);
      // The number and birthday matched, so this is an honest mix-up, not a guess
      if (phaseOf(child.gradeLevel) !== d.phase) {
        throw new PhaseMismatch(
          `Your child is in ${gradeLabel(child.gradeLevel)}, which is ${
            phaseOf(child.gradeLevel) === "PRIMARY" ? "primary" : "secondary"
          } school. Choose that school phase.`
        );
      }

      await tx.user.create({
        data: { id, username: d.username, password, role: "parent", approved: false },
      });
      await tx.parent.create({
        data: {
          id,
          username: d.username,
          name: d.name,
          surname: d.surname,
          email: d.email || null,
          phone: d.phone,
          address: d.address,
          phase: d.phase,
        },
      });
      await linkChildToParent(tx, child, id);
    });
  } catch (err) {
    if (err instanceof PhaseMismatch) return fail(err.message);
    if (err instanceof RegistrationError) {
      recordChildGuess(guessKeys, err.message);
      return fail(err.message);
    }
    console.log(err);
    return fail(errorMessage(err, "The registration could not be saved."));
  }

  // They can sign in once an admin approves the account
  revalidatePath("/list/registrations");
  await notifySchool(`New parent account to approve: ${d.name} ${d.surname}`, [
    `${d.name} ${d.surname} (@${d.username}) signed up as a parent of student number ${d.studentNumber}.`,
    `Contact: ${[d.phone, d.email].filter(Boolean).join(", ")}`,
    "They can't sign in until the account is approved.",
  ]);
  return { success: true, error: false };
};

// ---------- Parents waiting for approval

export const approveParent = async (
  _state: RegistrationState,
  formData: FormData
): Promise<RegistrationState> => {
  if (!(await isAdmin())) return fail("You are not allowed to do this.");
  const id = String(formData.get("id") ?? "");

  const { count } = await prisma.user.updateMany({
    where: { id, role: "parent", approved: false },
    data: { approved: true },
  });
  if (count === 0) return fail("This parent has already been handled.");

  // Best effort: approval still counts if the email can't be sent
  const parent = await prisma.parent.findUnique({
    where: { id },
    select: { name: true, username: true, email: true },
  });
  if (parent?.email && emailConfigured()) {
    try {
      const { schoolName } = await getSettings();
      await sendEmail({
        to: parent.email,
        subject: `Your ${schoolName} parent account is approved`,
        text: [
          `Hello ${parent.name},`,
          "",
          `Your parent account at ${schoolName} has been approved. You can now sign in with your username (${parent.username}) or this email address:`,
          `${await appUrl()}/sign-in`,
        ].join("\n"),
      });
    } catch (err) {
      console.log(err);
    }
  }

  revalidatePath("/list/registrations");
  return { success: true, error: false };
};

// Removes the account and frees the child, so the right parent can still
// claim them
export const rejectParent = async (
  _state: RegistrationState,
  formData: FormData
): Promise<RegistrationState> => {
  if (!(await isAdmin())) return fail("You are not allowed to do this.");
  const id = String(formData.get("id") ?? "");

  const handled = await prisma.$transaction(async (tx) => {
    const user = await tx.user.findFirst({ where: { id, role: "parent", approved: false } });
    if (!user) return false;
    await tx.student.updateMany({ where: { parentId: id }, data: { parentId: null } });
    await tx.studentRegistration.updateMany({ where: { parentId: id }, data: { parentId: null } });
    await tx.parent.delete({ where: { id } });
    await tx.emailCode.deleteMany({ where: { userId: id } });
    await tx.passwordResetToken.deleteMany({ where: { userId: id } });
    await tx.passwordResetRequest.deleteMany({ where: { userId: id } });
    await tx.user.delete({ where: { id } });
    return true;
  });
  if (!handled) return fail("This parent has already been handled.");

  revalidatePath("/list/registrations");
  return { success: true, error: false };
};

// For parents with more than one child at the school
export const linkChild = async (
  _state: RegistrationState,
  data: LinkChildSchema
): Promise<RegistrationState> => {
  const { userId, role } = await auth();
  if (!userId || role !== "parent") return fail("Only parents can link a child.");

  const parsed = linkChildSchema.safeParse(data);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Check the form and try again.");
  }

  const guessKeys = await childGuessKeys(userId);
  const wait = childGuessWait(guessKeys);
  if (wait) return fail(waitMessage("unmatched student numbers", wait));

  try {
    await prisma.$transaction(async (tx) => {
      const child = await findChild(
        tx,
        parsed.data.studentNumber,
        parsed.data.childBirthday
      );
      if ("error" in child) throw new RegistrationError(child.error);
      await linkChildToParent(tx, child, userId);
    });
  } catch (err) {
    if (err instanceof RegistrationError) {
      recordChildGuess(guessKeys, err.message);
      return fail(err.message);
    }
    console.log(err);
    return fail("The child could not be linked. Please try again.");
  }

  revalidatePath("/parent");
  return { success: true, error: false };
};

const isAdmin = async () => (await auth()).role === "admin";

export const approveRegistration = async (
  _state: RegistrationState,
  data: ApproveRegistrationSchema
): Promise<RegistrationState> => {
  const { userId: adminId, role } = await auth();
  if (role !== "admin" || !adminId) return fail("You are not allowed to do this.");

  const parsed = approveRegistrationSchema.safeParse(data);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Choose a class.");
  }
  const { registrationFee } = await getSettings();

  try {
    await prisma.$transaction(async (tx) => {
      const reg = await tx.studentRegistration.findUnique({
        where: { id: parsed.data.id },
        include: { subjects: { select: { subjectId: true, format: true, extraSessions: true } } },
      });
      if (!reg || reg.status !== "PENDING") {
        throw new RegistrationError("This registration has already been handled.");
      }

      const classItem = await tx.class.findUnique({
        where: { id: parsed.data.classId },
        include: { _count: { select: { students: true } } },
      });
      if (!classItem || classItem.gradeId !== reg.gradeId) {
        throw new RegistrationError("Choose a class in the grade the student applied for.");
      }
      if (classItem._count.students >= classItem.capacity) {
        throw new RegistrationError(`Class ${classItem.name} is full.`);
      }

      const id = randomUUID();
      await tx.user.create({
        data: { id, username: reg.username, password: reg.password, role: "student" },
      });
      await tx.student.create({
        data: {
          id,
          studentNumber: reg.studentNumber,
          username: reg.username,
          name: reg.name,
          surname: reg.surname,
          email: reg.email,
          phone: reg.phone,
          address: reg.address,
          bloodType: reg.bloodType,
          sex: reg.sex,
          birthday: reg.birthday,
          gradeId: reg.gradeId,
          classId: classItem.id,
          parentId: reg.parentId,
          subjects: { create: reg.subjects },
          // Who invited them, for the referral reward on their first subscription
          referredById: reg.referredByCode
            ? (await tx.student.findUnique({ where: { referralCode: reg.referredByCode }, select: { id: true } }))?.id ?? null
            : null,
        },
      });
      await tx.studentRegistration.update({
        where: { id: reg.id },
        data: { status: "APPROVED", studentId: id, reviewedAt: new Date() },
      });

      // The invoice sent with the registration moves to their account.
      // Registrations from before that only owe the registration fee, due
      // a week from approval.
      const moved = await moveRegistrationInvoice(tx, reg.id, id, adminId);
      if (!moved && registrationFee > 0) {
        const nextNumber = await invoiceNumbers(tx);
        await tx.invoice.create({
          data: {
            number: nextNumber(),
            studentId: id,
            kind: "REGISTRATION",
            dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            total: registrationFee,
            createdById: adminId,
            lines: { create: [{ description: "Registration fee", amount: registrationFee }] },
          },
        });
      }
    });
  } catch (err) {
    if (err instanceof RegistrationError) return fail(err.message);
    console.log(err);
    return fail(errorMessage(err, "The registration could not be approved."));
  }

  revalidatePath("/list/registrations");
  revalidatePath("/list/students");
  return { success: true, error: false };
};

export const rejectRegistration = async (
  _state: RegistrationState,
  formData: FormData
): Promise<RegistrationState> => {
  if (!(await isAdmin())) return fail("You are not allowed to do this.");

  const id = String(formData.get("id") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();

  const { count } = await prisma.studentRegistration.updateMany({
    where: { id, status: "PENDING" },
    data: {
      status: "REJECTED",
      rejectionReason: reason || null,
      reviewedAt: new Date(),
    },
  });
  if (count === 0) return fail("This registration has already been handled.");

  revalidatePath("/list/registrations");
  return { success: true, error: false };
};
