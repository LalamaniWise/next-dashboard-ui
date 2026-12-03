import ListControls from "@/components/ListControls";
import { resolveOrderBy, SortMap, sortOptions, toOptions } from "@/lib/listQuery";

import FormContainer from "@/components/FormContainer";
import Pagination from "@/components/Pagination";
import Table from "@/components/Table";
import TableSearch from "@/components/TableSearch";
import prisma from "@/lib/prisma";
import { ITEM_PER_PAGE } from "@/lib/settings";
import { FeeRate, LessonFormat, Prisma, Subject, Teacher } from "@prisma/client";
import { formatLabels, formatStyles, LESSON_FORMATS, parseFormats } from "@/lib/subjectDelivery";
import { extraSessionRateFor, rateFor, scheduleFor } from "@/lib/fees";
import { gradesSummary } from "@/lib/phases";
import { formatRand } from "@/lib/money";
import Image from "next/image";
import { auth } from "@/lib/auth";

type SubjectList = Subject & {
  teachers: Teacher[];
  feeRates: FeeRate[];
  grades: { id: number; level: number }[];
};

const SORTS: SortMap<Prisma.SubjectOrderByWithRelationInput> = {
  "name-asc": { label: "Name (A–Z)", orderBy: { name: "asc" } },
  "name-desc": { label: "Name (Z–A)", orderBy: { name: "desc" } },
};

const SubjectListPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | undefined }>;
}) => {
  const { role } = await auth();

  const columns = [
    {
      header: "Subject Name",
      accessor: "name",
    },
    {
      header: "Grades",
      accessor: "grades",
      className: "hidden lg:table-cell",
    },
    {
      header: "Offered",
      accessor: "formats",
    },
    {
      header: "Teachers",
      accessor: "teachers",
      className: "hidden md:table-cell",
    },
    {
      header: "Actions",
      accessor: "action",
    },
  ];

  const renderRow = (item: SubjectList) => (
    <tr
      key={item.id}
      className="border-b border-gray-200 even:bg-slate-50 text-sm hover:bg-lamaPurpleLight"
    >
      <td className="flex items-center gap-4 p-4">{item.name}</td>
      <td className="hidden lg:table-cell text-xs text-gray-600">
        {gradesSummary(item.grades.map((g) => g.level))}
      </td>
      <td>
        <div className="flex flex-wrap gap-1 py-2">
          {parseFormats(item.formats).map((f) => {
            const rates = [...item.feeRates, ...defaultRates];
            const amount = rateFor(rates, item.id, f);
            const extra = extraSessionRateFor(rates, item.id, f);
            return (
              <span
                key={f}
                title={scheduleFor(rates, item.id, f) ?? undefined}
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${formatStyles[f]}`}
              >
                {formatLabels[f]}
                {amount !== null && ` · ${formatRand(amount)}/month`}
                {extra !== null && ` · +${formatRand(extra)} per extra session`}
              </span>
            );
          })}
        </div>
      </td>
      <td className="hidden md:table-cell">
        {item.teachers.map((teacher) => teacher.name).join(",")}
      </td>
      <td>
        <div className="flex items-center gap-2">
          {role === "admin" && (
            <>
              <FormContainer table="subject" type="update" data={item} />
              <FormContainer table="subject" type="delete" id={item.id} />
            </>
          )}
        </div>
      </td>
    </tr>
  );

  const { page, ...queryParams } = await searchParams;

  const p = page ? parseInt(page) : 1;

  // URL PARAMS CONDITION

  const query: Prisma.SubjectWhereInput = {};

  if (queryParams) {
    for (const [key, value] of Object.entries(queryParams)) {
      if (value !== undefined) {
        switch (key) {
          case "search":
            query.name = { contains: value };
            break;
          case "format":
            if (LESSON_FORMATS.includes(value as LessonFormat)) {
              query.formats = { contains: value };
            }
            break;
          default:
            break;
        }
      }
    }
  }

  const [data, count, defaultRates] = await prisma.$transaction([
    prisma.subject.findMany({
      where: query,
      orderBy: resolveOrderBy(SORTS, queryParams.sort) ?? { name: "asc" },
      include: {
        teachers: true,
        feeRates: true,
        grades: { select: { id: true, level: true }, orderBy: { level: "asc" } },
      },
      take: ITEM_PER_PAGE,
      skip: ITEM_PER_PAGE * (p - 1),
    }),
    prisma.subject.count({ where: query }),
    prisma.feeRate.findMany({ where: { subjectId: null } }),
  ]);

  return (
    <div className="card p-4 flex-1 m-4 mt-0">
      {/* TOP */}
      <div className="flex items-center justify-between">
        <h1 className="hidden md:block text-lg font-semibold">All Subjects</h1>
        <div className="flex flex-col md:flex-row items-center gap-4 w-full md:w-auto">
          <TableSearch />
          <div className="flex items-center gap-4 self-end">
            <ListControls
              filters={[
                {
                  key: "format",
                  label: "Offered as",
                  options: LESSON_FORMATS.map((f) => ({ value: f, label: formatLabels[f] })),
                },
              ]}
              sorts={sortOptions(SORTS)}
            />
            {role === "admin" && (
              <FormContainer table="subject" type="create" />
            )}
          </div>
        </div>
      </div>
      {/* LIST */} 

      
      <Table columns={columns} renderRow={renderRow} data={data} />
      {/* PAGINATION */}
      <Pagination page={p} count={count} />
    </div>
  );
};

export default SubjectListPage;
