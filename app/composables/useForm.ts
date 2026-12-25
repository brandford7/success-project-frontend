import type { ObjectSchema } from "yup";

/** Tiny yup helper: validate a reactive form, expose per-field errors. */
export function useYupForm<T extends Record<string, any>>(schema: ObjectSchema<any>, values: T) {
  const errors = reactive<Record<string, string>>({});
  const clear = () => Object.keys(errors).forEach((k) => delete errors[k]);
  async function validate(): Promise<boolean> {
    clear();
    try {
      await schema.validate(values, { abortEarly: false });
      return true;
    } catch (e: any) {
      if (e?.name !== "ValidationError") throw e;
      for (const err of e.inner ?? []) if (err.path && !errors[err.path]) errors[err.path] = err.message;
      return false;
    }
  }
  return { errors, validate, clear };
}

export const passwordRule = (yup: typeof import("yup")) =>
  yup
    .string()
    .required("Password is required")
    .min(8, "Use at least 8 characters")
    .max(72, "Use at most 72 characters")
    .matches(/[a-z]/, "Add a lowercase letter")
    .matches(/[A-Z]/, "Add an uppercase letter")
    .matches(/[\d\W_]/, "Add a number or symbol");
