"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import InputField from "../InputField";
import { subjectSchema, SubjectSchema } from "@/lib/formValidationSchemas";
import { createSubject, updateSubject } from "@/lib/actions";
import { formatLabels, LESSON_FORMATS, parseFormats } from "@/lib/subjectDelivery";
import { centsToInput, formatRand } from "@/lib/money";
import { gradeLabel } from "@/lib/phases";
import type { LessonFormat } from "@prisma/client";
import { useFormState } from "react-dom";
import { Dispatch, SetStateAction, useEffect } from "react";
import { toast } from "react-toastify";
import { useRouter } from "next/navigation";

type Rate = {
  format: LessonFormat;
  monthlyAmount: number | null;
  extraSessionAmount: number | null;
  schedule: string | null;
};

const SubjectForm = ({
  type,
  data,
  setOpen,
  relatedData,
}: {
  type: "create" | "update";
  data?: any;
  setOpen: Dispatch<SetStateAction<boolean>>;
  relatedData?: any;
}) => {
  // The subject's own values per lesson type, where it has them
  const own = (pick: (r: Rate) => string | null) =>
    Object.fromEntries(
      ((data?.feeRates ?? []) as Rate[]).flatMap((r) => {
        const v = pick(r);
        return v === null ? [] : [[r.format, v]];
      })
    );

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<SubjectSchema>({
    resolver: zodResolver(subjectSchema),
    defaultValues: {
      description: data?.description ?? "",
      grades: (data?.grades ?? []).map((g: { id: number }) => String(g.id)),
      formats: data ? parseFormats(data.formats) : LESSON_FORMATS,
      prices: own((r) => (r.monthlyAmount !== null ? centsToInput(r.monthlyAmount) : null)),
      extras: own((r) => (r.extraSessionAmount !== null ? centsToInput(r.extraSessionAmount) : null)),
      schedules: own((r) => r.schedule),
    },
  });
  const offered = useWatch({ control, name: "formats" }) ?? [];

  // AFTER REACT 19 IT'LL BE USEACTIONSTATE

  const [state, formAction] = useFormState(
    type === "create" ? createSubject : updateSubject,
    {
      success: false,
      error: false,
    }
  );

  const onSubmit = handleSubmit((data) => {
    formAction(data);
  });

  const router = useRouter();

  useEffect(() => {
    if (state.success) {
      toast(`Subject has been ${type === "create" ? "created" : "updated"}!`);
      setOpen(false);
      router.refresh();
    }
  }, [state, router, type, setOpen]);

  const { teachers, defaultRates, grades } = relatedData;
  const defaultRate = (f: LessonFormat): Rate | undefined =>
    defaultRates?.find((r: Rate) => r.format === f);
  const amountHint = (cents: number | null | undefined, empty: string) =>
    cents != null ? `${formatRand(cents)} default` : empty;

  const fieldErrors = [errors.prices, errors.extras, errors.schedules].flatMap((group) =>
    group ? Object.values(group) : []
  );

  return (
    <form className="flex flex-col gap-8" onSubmit={onSubmit}>
      <h1 className="text-xl font-semibold">
        {type === "create" ? "Create a new subject" : "Update the subject"}
      </h1>

      <div className="flex justify-between flex-wrap gap-4">
        <InputField
          label="Subject name"
          name="name"
          defaultValue={data?.name}
          register={register}
          error={errors?.name}
        />
        {data && (
          <InputField
            label="Id"
            name="id"
            defaultValue={data?.id}
            register={register}
            error={errors?.id}
            hidden
          />
        )}
        <div className="flex flex-col gap-2 w-full md:w-1/4">
          <label className="text-xs text-gray-500">Teachers</label>
          <select
            multiple
            className="ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm w-full"
            {...register("teachers")}
            defaultValue={data?.teachers}
          >
            {teachers.map(
              (teacher: { id: string; name: string; surname: string }) => (
                <option value={teacher.id} key={teacher.id}>
                  {teacher.name + " " + teacher.surname}
                </option>
              )
            )}
          </select>
          {errors.teachers?.message && (
            <p className="text-xs text-red-400">
              {errors.teachers.message.toString()}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="subject-description" className="text-xs text-gray-500">
          Description (shown on the website&apos;s Subjects page)
        </label>
        <textarea
          id="subject-description"
          rows={3}
          maxLength={500}
          placeholder="What learners cover in this subject"
          className="form-control"
          {...register("description")}
        />
        {errors.description?.message && (
          <p className="text-xs text-red-400">{errors.description.message.toString()}</p>
        )}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-xs text-gray-500 mb-2">Grades offered for</legend>
        <div className="flex flex-wrap gap-2">
          {grades.map((g: { id: number; level: number }) => (
            <label
              key={g.id}
              className="flex items-center gap-1.5 rounded-full px-3 py-1 text-xs ring-1 ring-gray-200 has-[:checked]:ring-indigo-400 has-[:checked]:bg-indigo-50 cursor-pointer"
            >
              <input type="checkbox" value={g.id} className="accent-indigo-500" {...register("grades")} />
              {gradeLabel(g.level)}
            </label>
          ))}
        </div>
        <p className="text-xs text-gray-400">
          Leave all unticked to offer the subject to every grade. Learners registering only see
          subjects offered for their grade.
        </p>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-xs text-gray-500 mb-2">
          Offered as, with the fees and schedule for each
        </legend>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {LESSON_FORMATS.map((f) => {
            const ticked = offered.includes(f);
            const fallback = defaultRate(f);
            return (
              <div
                key={f}
                className={`flex flex-col gap-2 rounded-md p-3 ring-1 ${
                  ticked ? "ring-indigo-300 bg-indigo-50/50" : "ring-gray-200"
                }`}
              >
                <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    value={f}
                    className="accent-indigo-500"
                    {...register("formats")}
                  />
                  {formatLabels[f]}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1 text-[11px] text-gray-500">
                    Monthly fee (R)
                    <input
                      inputMode="decimal"
                      disabled={!ticked}
                      placeholder={amountHint(fallback?.monthlyAmount, "Price")}
                      className="form-control py-1.5 disabled:opacity-40"
                      {...register(`prices.${f}`)}
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] text-gray-500">
                    Extra session a month (R)
                    <input
                      inputMode="decimal"
                      disabled={!ticked}
                      placeholder={amountHint(fallback?.extraSessionAmount, "None")}
                      className="form-control py-1.5 disabled:opacity-40"
                      {...register(`extras.${f}`)}
                    />
                  </label>
                </div>
                <label className="flex flex-col gap-1 text-[11px] text-gray-500">
                  Schedule
                  <input
                    disabled={!ticked}
                    maxLength={120}
                    placeholder={fallback?.schedule ? `${fallback.schedule} (default)` : "e.g. 2 sessions a week"}
                    className="form-control py-1.5 disabled:opacity-40"
                    {...register(`schedules.${f}`)}
                  />
                </label>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-gray-400">
          Students pick one of the ticked lesson types for this subject. Leave a field empty to
          use the school&apos;s default for that lesson type (set under Fees → Settings).
        </p>
        {errors.formats?.message && (
          <p className="text-xs text-red-400">{errors.formats.message.toString()}</p>
        )}
        {fieldErrors.map((e, i) =>
          e && "message" in e && e.message ? (
            <p key={i} className="text-xs text-red-400">{String(e.message)}</p>
          ) : null
        )}
      </fieldset>
      {state.error && (
        <span className="text-red-500">
          {"message" in state && state.message
            ? state.message
            : "Something went wrong!"}
        </span>
      )}
      <button className="btn-primary">
        {type === "create" ? "Create" : "Update"}
      </button>
    </form>
  );
};

export default SubjectForm;
