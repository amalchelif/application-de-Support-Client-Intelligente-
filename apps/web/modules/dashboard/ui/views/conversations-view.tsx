import Image from "next/image"

export const CoversationView =() => {
    return(
        <div className="flex h-full flex-col gap-y-4 bg-muted">
            <div className="flex flex-1 items-center justify-center">
                <Image 
                    alt="logo"
                    height={40}
                    width={40}
                    src={"/logo.svg"}
                />
                <p className="font-semibold text-lg">SUPPORT ASSISTANT</p>
            </div>
        </div>
    )
}