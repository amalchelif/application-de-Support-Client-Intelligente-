import { Doc } from "@workspace/backend/_generated/dataModel";
import { STATUS_FILTER_KEY } from "./constants";
import {atomWithStorage} from "jotai/utils";



export const statusFiltersAtom = atomWithStorage<
    Doc<"conversations">["status"] | "all"
>(STATUS_FILTER_KEY, "all" );