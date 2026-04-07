import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["en", "zh", "ja", "pt"],
  defaultLocale: "en",
  localeDetection: false,
});
