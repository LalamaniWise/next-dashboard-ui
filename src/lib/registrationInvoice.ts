import "server-only";
import { randomBytes } from "crypto";
import { LessonFormat, Prisma } from "@prisma/client";
import { appUrl, emailConfigured, sendEmail } from "./email";
import { invoicePdf } from "./feePdf";
import { getAccount, invoiceNumbers, periodLabel, periodOf, rateFor } from "./fees";
import { formatRand } from "./money";
import prisma from "./prisma";
import { getSettings } from "./schoolSettings";
import { formatLabels } from "./subjectDelivery";

// The invoice a learner gets the moment they submit their registration:
// the registration fee plus the first month of every subject they chose,
// with the school's banking details. It's copied to their account when an
// admin approves them.

const DAY = 24 * 60 * 60 * 1000;

// Inside the registration's transaction (so registrationFee is read before
// it starts). Subjects without a fee yet are left off, for the school to
// bill later; nothing to bill means no invoice.
export const createRegistrationInvoice = async (
  tx: Prisma.TransactionClient,
  registrationId: string,
  subjects: { subjectId: number; format: LessonFormat }[],
  registrationFee: number
) => {
  const rates = await tx.feeRate.findMany();
  const names = await tx.subject.findMany({
    where: { id: { in: subjects.map((s) => s.subjectId) } },
    select: { id: true, name: true },
  });
  const period = periodOf(new Date());
  const month = periodLabel(period);

  const lines = [
    ...(registrationFee > 0 ? [{ description: "Registration fee (once-off)", amount: registrationFee }] : []),
    ...subjects
      .map((s) => ({
        name: names.find((n) => n.id === s.subjectId)?.name ?? "Subject",
        format: s.format,
        amount: rateFor(rates, s.subjectId, s.format),
      }))
      .filter((s) => s.amount !== null)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((s) => ({
        description: `${s.name} – ${formatLabels[s.format]} (${month})`,
        amount: s.amount!,
      })),
  ];
  if (lines.length === 0) return null;

  const nextNumber = await invoiceNumbers(tx);
  return tx.registrationInvoice.create({
    data: {
      registrationId,
      number: nextNumber(),
      token: randomBytes(24).toString("base64url"),
      period,
      dueDate: new Date(Date.now() + 7 * DAY),
      total: lines.reduce((sum, l) => sum + l.amount, 0),
      lines: { create: lines },
    },
    include: { lines: { orderBy: { id: "asc" } } },
  });
};

// On approval: the same invoice, now on the learner's account
export const moveRegistrationInvoice = async (
  tx: Prisma.TransactionClient,
  registrationId: string,
  studentId: string,
  createdById: string
) => {
  const invoice = await tx.registrationInvoice.findUnique({
    where: { registrationId },
    include: { lines: { orderBy: { id: "asc" } } },
  });
  if (!invoice) return false;
  await tx.invoice.create({
    data: {
      number: invoice.number,
      studentId,
      kind: "REGISTRATION",
      period: invoice.period,
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      total: invoice.total,
      createdById,
      lines: {
        create: invoice.lines.map((l) => ({ description: l.description, amount: l.amount })),
      },
    },
  });
  return true;
};

// The PDF behind the link in the email. Once the learner is approved it's
// their real invoice, so payments recorded since then show on it.
export const registrationInvoicePdf = async (token: string) => {
  const invoice = await prisma.registrationInvoice.findUnique({
    where: { token },
    include: { lines: { orderBy: { id: "asc" } }, registration: true },
  });
  if (!invoice) return null;
  const school = await getSettings();
  const reg = invoice.registration;

  if (reg.studentId) {
    const account = await getAccount(reg.studentId);
    const approved = account?.invoices.find((i) => i.number === invoice.number);
    if (account && approved) {
      return { number: invoice.number, pdf: await invoicePdf(account, approved, school) };
    }
  }

  const billed = {
    student: {
      name: reg.name,
      surname: reg.surname,
      studentNumber: reg.studentNumber,
      address: reg.address,
      parent: { name: reg.guardianName, surname: "", address: reg.address },
    },
    allocation: new Map([
      [invoice.id, { paid: 0, outstanding: invoice.total, status: "UNPAID" as const }],
    ]),
  };
  const pdf = await invoicePdf(billed, { ...invoice, kind: "REGISTRATION" }, school);
  return { number: invoice.number, pdf };
};

export const registrationInvoiceUrl = async (token: string) =>
  `${await appUrl()}/api/invoices/${token}`;

// Emails the invoice to the learner and their guardian. Never throws: the
// registration is saved either way, and the invoice is on screen too.
// Returns whether at least one email went out.
export const emailRegistrationInvoice = async (registrationId: string) => {
  if (!emailConfigured()) return false;
  try {
    const reg = await prisma.studentRegistration.findUnique({
      where: { id: registrationId },
      include: { invoice: { include: { lines: { orderBy: { id: "asc" } } } } },
    });
    if (!reg?.invoice) return false;
    const to = [...new Set([reg.email, reg.guardianEmail].filter((e): e is string => !!e))];
    if (to.length === 0) return false;

    const { invoice } = reg;
    const { schoolName, bankDetails } = await getSettings();
    const file = await registrationInvoicePdf(invoice.token);
    const date = (d: Date) =>
      new Intl.DateTimeFormat("en-ZA", { day: "numeric", month: "long", year: "numeric" }).format(d);

    const text = [
      `Hello ${reg.guardianName},`,
      "",
      `Thank you for registering ${reg.name} ${reg.surname} with ${schoolName}. Their student number is ${reg.studentNumber}.`,
      "",
      `Invoice ${invoice.number}`,
      ...invoice.lines.map((l) => `  ${l.description}: ${formatRand(l.amount)}`),
      `  Total: ${formatRand(invoice.total)}`,
      `  Due: ${date(invoice.dueDate)}`,
      "",
      "How to pay:",
      ...(bankDetails ?? "Ask the school office for payment details.").split(/\r?\n/).map((l) => `  ${l}`),
      `  Payment reference: ${reg.studentNumber}`,
      "",
      "The invoice is attached as a PDF. You can also download it here:",
      await registrationInvoiceUrl(invoice.token),
      "",
      "The school will review the registration and let you know once it's approved.",
      "",
      schoolName,
    ].join("\n");

    const results = await Promise.allSettled(
      to.map((address) =>
        sendEmail({
          to: address,
          subject: `${schoolName}: registration invoice ${invoice.number}`,
          text,
          attachments: file
            ? [{ filename: `${invoice.number}.pdf`, content: Buffer.from(file.pdf), contentType: "application/pdf" }]
            : undefined,
        })
      )
    );
    for (const r of results) if (r.status === "rejected") console.log(r.reason);
    return results.some((r) => r.status === "fulfilled");
  } catch (err) {
    console.log(err);
    return false;
  }
};
