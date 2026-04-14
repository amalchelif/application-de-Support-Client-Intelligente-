export const AuthLayout = ({children}: {children: React.ReactNode}) =>{
    return(
        <div className="min-h-screen min-w-screen flex items-center flex-col justify-center">
            {children}
        </div>
    )
}

