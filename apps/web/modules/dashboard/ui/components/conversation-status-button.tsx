import { Doc } from "@workspace/backend/_generated/dataModel";
import { Button } from "@workspace/ui/components/button";
import {Hint} from "@workspace/ui/components/hint";
import { ArrowUpIcon } from "lucide-react";
export const ConversationStatusButton = ({
    status, onclick,disabled
}: {
    status: Doc<"conversations">["status"];
    onclick: () => void;
    disabled?: boolean;
})=> {
    if(status === "resolved"){
        return(
            <Hint text="Mark as unresolved" >
                <Button disabled={disabled} onClick={onclick} size="sm" variant="tetriary" className="bg-green-600">
                    Resolved
                </Button>
            </Hint>
        )
    }

    if(status === "escalated"){
        return(
            <Hint text="Mark as resolved" >
                <Button disabled={disabled} onClick={onclick} size="sm" variant="warning" className="bg-orange-400">
                    <ArrowUpIcon />
                    Escalated
                </Button>
            </Hint>
        )
    }

    return (
        <Hint text="Mark as escalated" >
            <Button disabled={disabled} onClick={onclick} size="sm" variant="destructive" className="bg-red-500">
                Unresolved
            </Button>
        </Hint>
    )
}