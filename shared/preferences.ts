import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const preferences = defineSettings({
  id: "project-models",
  scope: "host",
  version: 1,
  schema: z.object({
    projects: z.record(z.string(), z.object({
      provider: z.string().min(1),
      model: z.string().min(1),
    })).default({}),
  }),
});
