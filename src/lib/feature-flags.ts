/** Team photo import. Read the literal name: Next inlines NEXT_PUBLIC_* at build, so a change needs a new build. */
export const isPhotoImportEnabled = () => process.env.NEXT_PUBLIC_FEATURE_PHOTO_IMPORT === "1";
