import z from "zod";

const createEnv = () => {
  const EnvSchema = z.object({
    CLOUDFLARE_SITE_KEY: z.string().min(1),
  });

  const parsedEnv = EnvSchema.safeParse({
    CLOUDFLARE_SITE_KEY: process.env.NEXT_PUBLIC_CLOUDFLARE_SITE_KEY,
  });

  if (!parsedEnv.success) {
    throw new Error(
      `Invalid env provided. The following variables are missing or invalid: ${Object.entries(
        z.treeifyError(parsedEnv.error).errors
      )
        .map(([k, v]) => `- ${k}: ${v}`)
        .join("\n")}`
    );
  }

  return parsedEnv.data;
};

export const env = createEnv();
