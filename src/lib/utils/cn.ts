import { twMerge, type ClassNameValue } from "tailwind-merge";

/** Joins class names. A later class replaces an earlier one that sets the same property. */
export const cn = (...classes: ClassNameValue[]) => twMerge(...classes);
