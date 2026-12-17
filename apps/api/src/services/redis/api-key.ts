
//interface for the api key for redis
export interface CachedApiKey {
  keyId: string;
  environmentId: string;
  workspaceId: string;
  scopes: string[];
}