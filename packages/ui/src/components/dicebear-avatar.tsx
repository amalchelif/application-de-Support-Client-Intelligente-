"use client"

import {glass} from "@dicebear/collection";
import { createAvatar } from "@dicebear/core";
import { useMemo } from "react";
import {Avatar, AvatarImage} from "@workspace/ui/components/avatar";
import { cn } from "../lib/utils";


interface DicebearAvatarProps {
    seed: string;
    size?: number;
    className?: string;
    badgeClassName?: string;
    imageUrl?: string;
    badgeImageUrl?: string;
}

export const DicebearAvatar = ({
    seed,
    size = 40,
    className,
    badgeClassName,
    imageUrl,
    badgeImageUrl
}: DicebearAvatarProps) => {
    const avatarSrc = useMemo(()=>{
        if(imageUrl){
            return imageUrl;
        }
        const avatar = createAvatar(glass, {
            seed: seed.toLocaleLowerCase().trim(),
            size,
        });

        return avatar.toDataUri();
    },[seed, size, imageUrl]);


    const badgeSize = Math.round(size * 0.5);
    return (
        <div className="relative inline-block"
        style={{width: size, height: size}}
        >
            <Avatar className={cn("border", className)} 
            style={{width:size, height:size}}
            >
                <AvatarImage src={avatarSrc} alt="Image" />
            </Avatar>
            {badgeImageUrl && (
                <div
                className={cn("absolute right-0 bottom-0 flex justify-center overflow-hidden rounded-full border-2 border-background bg-background", badgeClassName)}
                style={{width: badgeSize, height: badgeSize , transform: "translate(15%, 15%)"}}
                >
                    <img
                    src={badgeImageUrl}
                    className="w-full h-full object-cover"
                    alt="Badge"
                    height={badgeSize}
                    width={badgeSize}
                    />
                </div>
            )}
        </div>
    )
} 

