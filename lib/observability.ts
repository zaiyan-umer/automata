import { Laminar } from '@lmnr-ai/lmnr';

export function initializeLaminar() {
  Laminar.initialize({
    projectApiKey: process.env.LMNR_PROJECT_API_KEY
  });
}