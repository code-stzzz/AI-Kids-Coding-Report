import { z } from 'zod';

export const SYSTEM_PROMPT_ID = 'system';
export const MAX_PROMPT_TEMPLATES = 20;
export const MAX_PROMPT_NAME = 60;
export const MAX_PROMPT_LENGTH = 12000;

const templateId = z.string().uuid();
const templateFields = {
  name: z.string().trim().min(1).max(MAX_PROMPT_NAME),
  prompt: z.string().trim().min(1).max(MAX_PROMPT_LENGTH),
};
const revision = z.number().int().min(0);

export const promptTemplateSchema = z.object({ id: templateId, ...templateFields });
export const promptTemplateChoice = z.union([templateId, z.literal(SYSTEM_PROMPT_ID)]);
export const promptAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), revision, ...templateFields }).strict(),
  z.object({ action: z.literal('update'), revision, id: templateId, ...templateFields }).strict(),
  z.object({ action: z.literal('setDefault'), revision, id: promptTemplateChoice }).strict(),
  z.object({ action: z.literal('delete'), revision, id: templateId }).strict(),
]);

export type PromptTemplate = z.infer<typeof promptTemplateSchema>;
export type PromptAction = z.infer<typeof promptAction>;

export interface PromptSettings {
  templates: PromptTemplate[];
  defaultTemplateId: string;
  revision: number;
  storageReady: boolean;
  legacyPrompt?: string;
}
