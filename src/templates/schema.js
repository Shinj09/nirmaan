import { z } from "zod";

// Links must start with one of these. This blocks dangerous links like "javascript:...".
const safeLink = z.string().regex(/^(#|\/|https:\/\/|tel:|mailto:)/, "Unsafe or invalid link");
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #b45309");

const hero = z.object({
  type: z.literal("hero"),
  heading: z.string().min(1).max(120),
  subheading: z.string().max(300).default(""),
  buttonText: z.string().max(40).default(""),
  buttonLink: safeLink.default("#contact"),
});

const about = z.object({
  type: z.literal("about"),
  heading: z.string().min(1).max(120),
  body: z.string().max(2000),
});

const itemList = z.object({
  type: z.literal("itemList"),
  heading: z.string().min(1).max(120),
  items: z
    .array(
      z.object({
        title: z.string().min(1).max(100),
        description: z.string().max(300).default(""),
        price: z.string().max(40).default(""),
      })
    )
    .max(50),
});

const contact = z.object({
  type: z.literal("contact"),
  heading: z.string().min(1).max(120),
  note: z.string().max(300).default(""),
});

export const siteSchema = z.object({
  brand: z.object({
    name: z.string().min(1).max(80),
    logoUrl: z.string().max(500).regex(/^(https:\/\/.+)?$/, "Logo must be an https link").default(""),
    tagline: z.string().max(160).default(""),
  }),
  theme: z.object({
    primaryColor: hexColor,
    accentColor: hexColor,
    fontStyle: z.enum(["modern", "classic", "friendly"]),
  }),
  seo: z.object({
    title: z.string().max(70),
    description: z.string().max(160),
  }),
  contact: z.object({
    phone: z.string().max(30).default(""),
    whatsapp: z.string().max(30).default(""),
    email: z.string().max(100).default(""),
    address: z.string().max(200).default(""),
  }),
  sections: z.array(z.discriminatedUnion("type", [hero, about, itemList, contact])).min(1).max(20),
});

// Returns { ok: true, data } or { ok: false, errors: [...] }
export function validateSite(input) {
  const result = siteSchema.safeParse(input);
  if (result.success) return { ok: true, data: result.data };
  const errors = result.error.issues.map((i) => i.path.join(".") + ": " + i.message);
  return { ok: false, errors };
}