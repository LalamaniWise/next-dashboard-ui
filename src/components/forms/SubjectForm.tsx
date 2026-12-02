"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import InputField from "../InputField";
import { subjectSchema, SubjectSchema } from "@/lib/formValidationSchemas";
import { createSubject, updateSubject } from "@/lib/actions";
import { formatLabels, LESSON_FORMATS, parseFormats } from "@/lib/subjectDelivery";
import { centsToInput, formatRand } from "@/lib/money";
import type { LessonFormat } from "@prisma/client";
import { useFormState } from "react-dom";
import { Dispatch, SetStateAction, useEffect } from "react";
import { toast } from "react-toastify";
import { useRouter } from "next/navigation";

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
  // The subject's own monthly fee per lesson type, if it has one
  const ownPrices: Record<string, string> = Object.fromEntries(
    (data?.feeRates ?? []).map((r: { format: LessonFormat; monthlyAmount: number }) => [
      r.format,
      centsToInput(r.monthlyAmount),
    ])
  );

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<SubjectSchema>({
    resolver: zodResolver(subjectSchema),
    defaultValues: {
      formats: data ? parseFormats(data.formats) : LESSON_FORMATS,
      prices: ownPrices,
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
    console.log(data);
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

  const { teachers, defaultRates } = relatedData;
  const defaultPrice = (f: LessonFormat) => {
    const rate = defaultRates?.find((r: { format: LessonFormat }) => r.format === f);
    return rate ? formatRand(rate.monthlyAmount) : null;
  };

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
      <fieldset className="flex flex-col gap-2">
        <legend className="text-xs text-gray-500 mb-2">
          Offered as, with the monthly fee (R) for each
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {LESSON_FORMATS.map((f) => {
            const ticked = offered.includes(f);
            const fallback = defaultPrice(f);
            return (
              <div
                key={f}
                className={`flex items-center gap-3 rounded-md p-2 ring-1 ${
                  ticked ? "ring-indigo-300 bg-indigo-50/50" : "ring-gray-200"
                }`}
              >
                <label className="flex items-center gap-2 text-sm flex-1 cursor-pointer">
                  <input
                    type="checkbox"
                    value={f}
                    className="accent-indigo-500"
                    {...register("formats")}
                  />
                  {formatLabels[f]}
                </label>
                <input
                  aria-label={`${formatLabels[f]} monthly fee`}
                  inputMode="decimal"
                  disabled={!ticked}
                  placeholder={fallback ? `${fallback} default` : "Price"}
                  className="form-control py-1.5 w-32 disabled:opacity-40"
                  {...register(`prices.${f}`)}
                />
              </div>
            );
          })}
        </div>
        <p className="text-xs text-gray-400">
          Students pick one of the ticked lesson types for this subject. Leave a
          price empty to use the school&apos;s default fee for that lesson type.
        </p>
        {errors.formats?.message && (
          <p className="text-xs text-red-400">{errors.formats.message.toString()}</p>
        )}
        {errors.prices &&
          Object.values(errors.prices).map((e, i) =>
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
