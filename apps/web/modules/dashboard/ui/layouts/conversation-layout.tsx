import {
    ResizableHandle,
    ResizablePanel,
    ResizablePanelGroup
} from "@workspace/ui/components/resizable"
import { ConversationPanel } from "../components/conversations-panel"




export const ConversationLayout = ({children} : {children: React.ReactNode}) => {
    return (
        <ResizablePanelGroup className="h-full flex-1"  >
            <ResizablePanel minSize={200} defaultSize={300} maxSize={300}>
               <ConversationPanel />
            </ResizablePanel>
            <ResizableHandle />
            <ResizablePanel className="h-full" defaultSize={70}>
                {children}
            </ResizablePanel>
        </ResizablePanelGroup>
    )
}
