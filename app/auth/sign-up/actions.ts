"use server";

import { auth } from "@/lib/auth/server";
import { ensureGamerProfile, ProfileError, validateUsername } from "@/lib/profiles";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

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
  if (username) {
    const invalid = validateUsername(username);
    if (invalid) {
      return { error: invalid };
    }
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
    try {
      await ensureGamerProfile({
        authUserId: userId,
        email,
        name,
        username: username || null,
      });
    } catch (err) {
      if (err instanceof ProfileError) {
        return { error: err.message };
      }
      return {
        error:
          "Account was created, but profile setup failed. Sign in and try again.",
      };
    }
  }

  revalidatePath("/", "layout");
  revalidatePath("/account");
  redirect("/");
}

export async function signOutAction(): Promise<void> {
  await auth.signOut();
  revalidatePath("/", "layout");
  revalidatePath("/account");
  redirect("/");
}
