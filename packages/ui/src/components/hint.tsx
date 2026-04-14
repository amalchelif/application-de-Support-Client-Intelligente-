"use client";

import { TooltipProvider, TooltipTrigger ,Tooltip, TooltipContent} from "@workspace/ui/components/tooltip";



interface HintProps {
  children: React.ReactNode;
  text: string;
  side?: "top" | "bottom" | "left" | "right";
  align?:"start" | "center" | "end";
}

export const Hint =({
    children,
    text,
    side = "top",
    align = "center"
}: HintProps) => {
    return(
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger asChild>
                    {children}
                </TooltipTrigger>
                <TooltipContent>
                    <p>{text}</p>
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    )
}