import type { SpotApi } from '../shared/types';

declare global {
  interface Window {
    spotApi: SpotApi;
  }
}

export {};
