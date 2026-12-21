import { Suspense } from "react";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Sign in · Name Lab" };

export default function LoginPage() {
  return (
    <div className="mx-auto mt-16 max-w-[400px]">
      <div className="mb-6 flex items-center gap-2">
        <span aria-hidden className="grid size-10 place-items-center rounded-xl bg-accent text-name font-bold text-white">N</span>
        <h1 className="text-title">Name Lab</h1>
      </div>
      <Suspense>
        <LoginForm />
      </Suspense>
    </div>
  );
}
