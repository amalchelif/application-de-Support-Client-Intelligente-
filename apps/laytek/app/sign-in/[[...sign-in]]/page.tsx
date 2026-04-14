import { SignIn } from "@clerk/nextjs";

export default function Page() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-7xl items-center justify-center p-4 md:p-8">
      <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" />
    </main>
  );
}
