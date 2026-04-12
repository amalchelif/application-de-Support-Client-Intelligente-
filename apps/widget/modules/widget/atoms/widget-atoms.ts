import {atom} from "jotai";
import { DEFAULT_WIDGET_SETTINGS, WidgetScreen, WidgetSettings } from "@/modules/widget/types";
import { atomFamily, atomWithStorage } from "jotai/utils";
import { CONTACT_SESSION_KEY } from "../constants";
import { Id } from "@workspace/backend/_generated/dataModel";

//basic widget state atoms
export const screenAtom = atom<WidgetScreen>("loading");

export const contactSessionIdAtomFamily = atomFamily ((organizationId: string ) => {
    return atomWithStorage<Id<"contactSession">| null>(`${
    CONTACT_SESSION_KEY}_${organizationId}`, null)});


export const organizationIdAtom = atom<string | null>(null);
export const errorMessageAtom = atom<string | null>(null); 
export const loadingMessageAtom = atom<string | null>(null);
export const conversationIdAtom = atom<Id<"conversations"> | null>(null);
export const widgetSettingsAtom = atom<WidgetSettings>(DEFAULT_WIDGET_SETTINGS);