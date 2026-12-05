import { Laminar } from '@lmnr-ai/lmnr';

export function initializeLaminar() {
  const apiKey = process.env.LMNR_PROJECT_API_KEY;
  if (!apiKey) {
    console.warn('[Laminar] LMNR_PROJECT_API_KEY not set, skipping initialization');
    return;
  }
  Laminar.initialize({
    projectApiKey: apiKey
  });
}