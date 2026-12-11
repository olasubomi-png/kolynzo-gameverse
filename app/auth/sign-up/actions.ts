"use server";

import { auth } from "@/lib/auth/server";
import { ensureGamerProfile } from "@/lib/profiles";
import { redirect } from "next/navigation";

export type AuthFormState = { error: string } | null;

export async function signUpWithEmail(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const email = String(formData.get("email") || "").trim();
  const name = String(formData.get("name") || "").trim();
  const password = String(formData.get("password") || "");
  const username = String(formData.get("username") || "").trim();

  if (!email || !password) {
    return { error: "Email and password are required." };
  }
  if (password.length < 8) {
    return { error: "Password must be at least 8 characters." };
  }
  if (!name) {
    return { error: "Display name is required." };
  }

  const { data, error } = await auth.signUp.email({
    email,
    password,
    name,
  });

  if (error) {
    return { error: error.message || "Failed to create account." };
  }

  const userId = data?.user?.id;
  if (userId) {
    await ensureGamerProfile({
      authUserId: userId,
      email,
      name: username || name,
    });
  }

  redirect("/");
}

export async function signOutAction(): Promise<void> {
  await auth.signOut();
  redirect("/");
}
