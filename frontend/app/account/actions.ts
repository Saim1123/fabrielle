"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getAccountUser } from "./account-data";

const requiredText = z.string().trim().min(1).max(120);
const profileSchema = z.object({ firstName: requiredText, lastName: z.string().trim().max(120), phone: z.string().trim().max(30) });
const addressSchema = z.object({
  fullName: requiredText, phone: requiredText, addressLine1: requiredText,
  addressLine2: z.string().trim().max(120), city: requiredText,
  state: z.string().trim().max(120), postalCode: z.string().trim().max(32), country: requiredText,
});

function finish(section: string, message: string): never {
  revalidatePath("/account");
  redirect(`/account?section=${section}&message=${message}`);
}

async function currentUser() {
  const user = await getAccountUser();
  if (!user) redirect("/account");
  return user;
}

export async function saveProfile(form: FormData) {
  const user = await currentUser();
  const parsed = profileSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) finish("profile", "invalid");
  const { firstName, lastName, phone } = parsed.data;
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { name: [firstName, lastName].filter(Boolean).join(" ") } }),
    prisma.customer.upsert({ where: { email: user.email }, create: { email: user.email, firstName, lastName: lastName || null, phone: phone || null }, update: { firstName, lastName: lastName || null, phone: phone || null } }),
  ]);
  finish("profile", "saved");
}

export async function saveAddress(form: FormData) {
  const user = await currentUser();
  const parsed = addressSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) finish("addresses", "invalid");
  const data = { ...parsed.data, addressLine2: parsed.data.addressLine2 || null, state: parsed.data.state || null, postalCode: parsed.data.postalCode || null };
  await prisma.customer.upsert({
    where: { email: user.email },
    create: { email: user.email, firstName: user.name, addresses: { create: data } },
    update: { addresses: { create: data } },
  });
  finish("addresses", "saved");
}

export async function deleteAddress(form: FormData) {
  const user = await currentUser();
  const id = form.get("id");
  if (typeof id !== "string" || !id) finish("addresses", "invalid");
  await prisma.address.deleteMany({ where: { id, customer: { email: user.email } } });
  finish("addresses", "removed");
}
