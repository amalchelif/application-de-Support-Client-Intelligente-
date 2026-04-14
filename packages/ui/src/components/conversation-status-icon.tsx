import {ArrowRightIcon, ArrowUpIcon, CheckIcon} from "lucide-react";
import * as constants from "node:constants";
import {cn} from "@workspace/ui/lib/utils";
import {config} from "zod/v4";


interface ConversationStatusIconProps {
    status: "unresolved" | "escalated" | "resolved"
}

const statusConfig ={
    resolved:{
        icon: CheckIcon,
        bgColor: "bg-[#3FB62F]",

    },
    escalated:{
        icon: ArrowUpIcon,
        bgColor: "bg-yellow-500",

    },
    unresolved:{
        icon: ArrowRightIcon,
        bgColor: "bg-destructive",

    }
} as const ;


export const ConversationStatusIcon = ({
    status
                                       }:ConversationStatusIconProps)=>{
    const config = statusConfig[status];
    const Icon = config.icon;
return (
    <div
        className={cn("flex items-center justify-center rounded-full p-1.5",
            config.bgColor)}
    >
        <Icon className="size-3 stroke-3 text-white"/>
    </div>
)
}