import { groq } from "@ai-sdk/groq";
import { generateText } from "ai";
import type { StorageActionWriter } from "convex/server";
import {assert} from "convex-helpers";
import { Id } from "../_generated/dataModel";


const AI_MODELS= {
    image: groq("openai/gpt-oss-120b"),
    pdf: groq("openai/gpt-oss-120b"),
    html: groq("openai/gpt-oss-120b"),
} as const;

const SUPPORTED_IMAGE_TYPES = ["image/jpeg", "image/png","image/jpg","image/webp", "image/gif"] as const;


const SYSTEM_PROMPT = {
    image: "You are a helpful assistant that extracts and summarizes the content of images. You identify key elements in the image, such as objects, people, text, and scenes, and provide a concise summary of the visual information. If it is a photo of document, transcribe it. If is not not describe it.",
    html: "You are a helpful assistant that extracts and summarizes the content of HTML documents. You identify key sections, headings, and important information in the document, and provide a concise summary of the content. You transform HTML files into markdown text, preserving the structure and key information of the original HTML document.",
} ;


export type ExtractTextContentArgs = {
    storageId: Id<"_storage">;
    filename: string;
    bytes: ArrayBuffer;
    mimetype: string;   
}

export async function extractTextContent(
    ctx: {storage: StorageActionWriter},
    args: ExtractTextContentArgs): Promise<string>{
        const {storageId, bytes, mimetype} = args;

    if(SUPPORTED_IMAGE_TYPES.some((type) => type === mimetype)) {
        const url = await ctx.storage.getUrl(storageId);
        assert(url, "Failed to get URL for stored file");
        return extractImageContent(url);
    }

    if(mimetype.toLowerCase().includes("pdf")){
        return extractPdfText(bytes);
    }

    if(mimetype.toLowerCase().includes("text")){
        return extractTextFileContent(ctx, storageId,bytes, mimetype);
    }

    throw new Error(`Unsupported file type for text extraction: ${mimetype}`);
}


async function extractTextFileContent(
    ctx: {storage: StorageActionWriter},
    storageId: Id<"_storage">, 
    bytes: ArrayBuffer, 
    mimetype: string): Promise<string>{
        const arrayBuffer = bytes || (await(await ctx.storage.get(storageId))?.arrayBuffer()); 

        if(!arrayBuffer){
            throw new Error("Failed to retrieve file content for text extraction");
        }
    
    const text = new TextDecoder().decode(arrayBuffer);

    if(mimetype.toLowerCase() !== "text/plain"){
        const result = await generateText({
            model: AI_MODELS.html,
            system: SYSTEM_PROMPT.html,
            messages: [
                {
                    role: "user",
                    content: [
                        {type: "text", text},
                        {type: "text",
                            text: "Extract the text content and print it in a markdown format without explaining you'll do so."
                        }
                    ]
                }
            ]
        })
        return result.text;
    }

    return text;
}





async function extractPdfText(bytes: ArrayBuffer): Promise<string>{
    void bytes;
    throw new Error("PDF extraction is currently unsupported in this deployment. Please upload TXT, Markdown, HTML, or image files.");
}

async function extractImageContent(url: string): Promise<string>{
    const result = await generateText({
        model: AI_MODELS.image,
        system: SYSTEM_PROMPT.image,
        messages: [
            {
                role: "user",
                content:[{type: "image", image: new URL(url)}]
            }]
    });

    return result.text;
}