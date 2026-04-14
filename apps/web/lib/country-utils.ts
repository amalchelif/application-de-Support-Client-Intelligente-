
import * as ct from "countries-and-timezones";

export function getCountryFromTimeZone(timezone? : string) {
    if(!timezone){
        return null;
    }

    const timezoneInfo = ct.getTimezone(timezone);
    if(!timezoneInfo?.countries?.length){
        return null;
    }
    const countryCode = timezoneInfo.countries[0];
    const countryInfo = ct.getCountry(countryCode as string);

    return {
    code :countryCode,
    name: countryInfo?.name || countryCode
};
};


export function getCountryFlagUrl(countryCode: string | undefined | null) {
    if (typeof countryCode !== "string" || !countryCode) {
        return undefined;
    }
    return `https://flagcdn.com/w40/${countryCode.toLowerCase()}.png`
}