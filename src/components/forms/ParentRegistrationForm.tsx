"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { startTransition, useActionState } from "react";
import { useForm } from "react-hook-form";
import {
  parentRegistrationSchema,
  ParentRegistrationSchema,
} from "@/lib/formValidationSchemas";
import { phaseLabels, PHASES } from "@/lib/phases";
import { registerParent } from "@/lib/registrationActions";
import { Section, SelectField, TextField } from "./RegistrationFields";

const ParentRegistrationForm = () => {
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<ParentRegistrationSchema>({
    resolver: zodResolver(parentRegistrationSchema),
  });

  const [state, formAction, pending] = useActionState(registerParent, {
    success: false,
    error: false,
  });

  // The account waits for the school to approve it before it can be used
  if (state.success) {
    return (
      <div role="status" className="card p-6 flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-gray-800">Registration received</h2>
        <p className="text-sm text-gray-600">
          Thank you. The school will check your details and approve your account. You can
          sign in once it has been approved
          {getValues("email") ? "; we'll email you when it is." : "."}
        </p>
        <Link href="/sign-in" className="btn-primary self-start">
          Go to sign in
        </Link>
      </div>
    );
  }

  const onSubmit = handleSubmit((values) =>
    startTransition(() => formAction(values))
  );

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      <Section
        title="Your child"
        description="Enter the student number your child received when they registered, and their date of birth. Both must match the school's records."
      >
        <TextField
          label="Student number"
          registration={register("studentNumber")}
          error={errors.studentNumber}
          inputProps={{
            placeholder: "STU-2026-0001",
            className: "form-control uppercase tracking-wide",
          }}
        />
        <TextField
          label="Child's date of birth"
          type="date"
          registration={register("childBirthday")}
          error={errors.childBirthday}
        />
        <SelectField
          label="Your child is in"
          placeholder="Select"
          options={PHASES.map((p) => ({ value: p, label: phaseLabels[p] }))}
          registration={register("phase")}
          error={errors.phase}
        />
      </Section>

      <Section title="Your details">
        <TextField label="First name" registration={register("name")} error={errors.name} />
        <TextField label="Last name" registration={register("surname")} error={errors.surname} />
        <TextField
          label="Phone"
          type="tel"
          registration={register("phone")}
          error={errors.phone}
        />
        <TextField
          label="Email"
          type="email"
          optional
          registration={register("email")}
          error={errors.email}
        />
        <TextField
          label="Home address"
          registration={register("address")}
          error={errors.address}
          wide
        />
      </Section>

      <Section title="Account">
        <TextField
          label="Username"
          registration={register("username")}
          error={errors.username}
          inputProps={{ autoComplete: "username" }}
          wide
        />
        <TextField
          label="Password"
          type="password"
          registration={register("password")}
          error={errors.password}
          hint="At least 8 characters."
          inputProps={{ autoComplete: "new-password" }}
        />
        <TextField
          label="Confirm password"
          type="password"
          registration={register("confirmPassword")}
          error={errors.confirmPassword}
          inputProps={{ autoComplete: "new-password" }}
        />
      </Section>

      {state.error && (
        <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-lg px-4 py-3">
          {state.message ?? "Something went wrong. Please try again."}
        </p>
      )}

      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
        <Link href="/sign-in" className="text-sm text-gray-500 hover:text-gray-700">
          Already have an account? Sign in
        </Link>
        <label className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
          <input type="checkbox" className="mt-0.5 accent-indigo-500" {...register("acceptPrivacy")} />
          <span>
            I have read the <a href="/privacy" target="_blank" className="text-indigo-600 underline">privacy notice</a> and
            agree that the school may use my and my child&apos;s information as it describes.
          </span>
        </label>
        {errors.acceptPrivacy?.message && <p className="text-xs text-red-500 -mt-3">{errors.acceptPrivacy.message}</p>}
        <button className="btn-primary" disabled={pending}>
          {pending ? "Creating account..." : "Create parent account"}
        </button>
      </div>
    </form>
  );
};

export default ParentRegistrationForm;
