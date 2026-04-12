import { SignIn } from "@clerk/nextjs"

export const SignInView =() => {
    return(
        <SignIn
            routing="hash"
            forceRedirectUrl="/dashboard"
            fallbackRedirectUrl="/dashboard"
            signUpUrl="/sign-up"
        />
    )
}

