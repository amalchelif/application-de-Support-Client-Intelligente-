"use client";

import { useAtom } from "jotai";
import { errorMessageAtom } from "@/modules/widget/atoms/widget-atoms";
import { WidgetHeader } from "../components/widget-header";
import { AlertTriangleIcon } from "lucide-react";


export const WidgetErrorScreen = () => {
    const errorMessage = useAtom(errorMessageAtom);

    return (
        <>
            <WidgetHeader>
                <div className="flex flex-col justify-between gap-y-2 px-2 py-6 font-semibold">
                    <p className="text-3xl">
                        Hi there!
                    </p>
                    <p className="text-lg">
                        Let's get you started
                    </p>
                </div>
            </WidgetHeader>
            <div className="flex flex-col items-center justify-center gap-y-4 p-4 text-muted-foreground">
                <AlertTriangleIcon />

                <p className="text-sm">
                    {errorMessage[0] || "An unknown error occurred. Please try again."}
                </p>
            </div>
        </>
    )
}