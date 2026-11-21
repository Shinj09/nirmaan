import { z } from "zod";

// Links must start with one of these. This blocks dangerous links like "javascript:...".
const safeLink = z.string().regex(/^(#|\/|https:\/\/|tel:|mailto:)/, "Unsafe or invalid link");
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #b45309");
// Image links must be https (an empty value means "no image").
const imageUrl = z.string().max(500).regex(/^(https:\/\/.+)?$/, "Image must be an https link");

const hero = z.object({
  type: z.literal("hero"),
  heading: z.string().min(1).max(120),
  subheading: z.string().max(300).default(""),
  buttonText: z.string().max(40).default(""),
  buttonLink: safeLink.default("#contact"),
  imageUrl: imageUrl.default(""),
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

const highlights = z.object({
  type: z.literal("highlights"),
  heading: z.string().min(1).max(120),
  items: z
    .array(
      z.object({
        title: z.string().min(1).max(60),
        text: z.string().max(200).default(""),
      })
    )
    .max(6),
});

const gallery = z.object({
  type: z.literal("gallery"),
  heading: z.string().min(1).max(120),
  images: z
    .array(
      z.object({
        url: imageUrl.min(1, "Photo link is missing"),
        caption: z.string().max(100).default(""),
      })
    )
    .max(12),
});

const hours = z.object({
  type: z.literal("hours"),
  heading: z.string().min(1).max(120),
  rows: z
    .array(
      z.object({
        day: z.string().min(1).max(30),
        time: z.string().max(40).default(""),
      })
    )
    .max(7),
});

const contact = z.object({
  type: z.literal("contact"),
  heading: z.string().min(1).max(120),
  note: z.string().max(300).default(""),
});

export const siteSchema = z.object({
  brand: z.object({
    name: z.string().min(1).max(80),
    logoUrl: imageUrl.default(""),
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
  sections: z
    .array(z.discriminatedUnion("type", [hero, about, itemList, highlights, gallery, hours, contact]))
    .min(1)
    .max(20),
});

// Returns { ok: true, data } or { ok: false, errors: [...] }
export function validateSite(input) {
  const result = siteSchema.safeParse(input);
  if (result.success) return { ok: true, data: result.data };
  const errors = result.error.issues.map((i) => i.path.join(".") + ": " + i.message);
  return { ok: false, errors };
}