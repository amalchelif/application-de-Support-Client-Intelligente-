"use client";

import { WidgetView } from "@/modules/widget/ui/views/widget-view";
import { use } from "react";
import type { FC } from "react";

interface Props {
  searchParams: Promise<{
  organizationId: string;
  }>
}

const Page: FC<Props> = ({searchParams})=> {
  const {organizationId}= use(searchParams);
  return (
   <div className="h-dvh w-full p-2 sm:p-4">
    <WidgetView organizationId={organizationId}/>
   </div>
  );
}


export default Page;
