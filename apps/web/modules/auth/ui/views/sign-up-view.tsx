import {  SignUp } from "@clerk/nextjs"

export const SignUpView =() => {
    return(
        <SignUp
            routing="hash"
            forceRedirectUrl="/dashboard"
            fallbackRedirectUrl="/dashboard"
            signInUrl="/sign-in"
        />
    )
}

