import type { ProviderId, ResolvedStream, Track } from '../../shared/types';

export interface MusicProvider {
  readonly id: ProviderId;
  readonly name: string;
  readonly description: string;
  readonly capabilities: {
    search: boolean;
    trending: boolean;
    offlineDownload: boolean;
  };
  isAvailable(): Promise<boolean>;
  search(query: string, limit?: number): Promise<Track[]>;
  getStreamUrl(providerTrackId: string, sourceUrl?: string): Promise<ResolvedStream>;
  getTrending(category?: string): Promise<Track[]>;
}
