import type { Locale } from './config';
import { en } from './messages/en';
import { fr, type Messages } from './messages/fr';

export type { Messages };
export const messages: Record<Locale, Messages> = { fr, en };
