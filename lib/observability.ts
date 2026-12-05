import { Laminar } from '@lmnr-ai/lmnr';
import { env } from '@/lib/config';

export function initializeLaminar() {
  const apiKey = env.LMNR_PROJECT_API_KEY;
  if (!apiKey) {
    console.warn('[Laminar] LMNR_PROJECT_API_KEY not set, skipping initialization');
    return;
  }
  Laminar.initialize({
    projectApiKey: apiKey
  });
}