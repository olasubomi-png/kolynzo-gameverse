"use server";

import { auth } from "@/lib/auth/server";
import { ensureGamerProfile } from "@/lib/profiles";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { AuthFormState } from "@/app/auth/sign-up/actions";

export async function signInWithEmail(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");

  if (!email || !password) {
    return { error: "Email and password are required." };
  }

  const { data, error } = await auth.signIn.email({
    email,
    password,
  });

  if (error) {
    return { error: error.message || "Invalid email or password." };
  }

  const user = data?.user;
  if (user?.id) {
    await ensureGamerProfile({
      authUserId: user.id,
      email: user.email,
      name: user.name,
    });
  }

  revalidatePath("/", "layout");
  revalidatePath("/account");
  redirect("/");
}
