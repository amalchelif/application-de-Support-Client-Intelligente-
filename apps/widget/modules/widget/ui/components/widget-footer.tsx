import { FC } from 'react';
import { HomeIcon, InboxIcon, HeadsetIcon } from 'lucide-react';
import { cn } from '@workspace/ui/lib/utils';
import { Button } from '@workspace/ui/components/button';
import {useAtomValue, useSetAtom} from "jotai";
import {screenAtom} from "@/modules/widget/atoms/widget-atoms";

export const WidgetFooter: FC = ()=>{
    const screen = useAtomValue(screenAtom);
    const setScreen = useSetAtom(screenAtom);
    return(
        <footer className="flex items-center justify-between border-t bg-background">
            <Button
            className='h-14 min-h-14 flex-1 rounded-none'
            onClick={()=>setScreen("selection")}
            size="icon"
            variant="ghost"
            >
                <HomeIcon  className={cn("size-5", screen ==="selection" && "text-primary")}/>
            </Button>


            <Button
            className='h-14 min-h-14 flex-1 rounded-none'
            onClick={()=>setScreen("inbox")}
            size="icon"
            variant="ghost"
            >
                <InboxIcon  className={cn("size-5", screen === "inbox" && "text-primary")}/>
            </Button>

            <Button
            className='h-14 min-h-14 flex-1 rounded-none'
            onClick={()=>setScreen("contact")}
            size="icon"
            variant="ghost"
            >
                <HeadsetIcon  className={cn("size-5", screen === "contact" && "text-primary")}/>
            </Button>
        </footer>
    )
}