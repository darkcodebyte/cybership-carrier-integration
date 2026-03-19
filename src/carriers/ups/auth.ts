import type { AxiosInstance } from 'axios';
import type { UpsTokenResponse } from '../../types/ups';
import { AuthError } from '../../errors';

interface CachedToken {
  accessToken: string;
  /** Unix timestamp (ms) when the token expires */
  expiresAt: number;
}

/**
 * Number of seconds before actual expiry to consider a token "expired".
 * Provides a buffer against clock skew and in-flight requests.
 */
const EXPIRY_BUFFER_SECONDS = 60;

export class UpsAuthManager {
  private cachedToken: CachedToken | null = null;

  constructor(
    private readonly httpClient: AxiosInstance,
    private readonly clientId: string,
    private readonly clientSecret: string,
    private readonly authUrl: string
  ) {}

  /**
   * Returns a valid access token, fetching or refreshing as needed.
   * Transparent to all callers.
   */
  async getAccessToken(): Promise<string> {
    if (this.isTokenValid()) {
      return this.cachedToken!.accessToken;
    }

    return this.fetchNewToken();
  }

  private isTokenValid(): boolean {
    if (!this.cachedToken) return false;
    return Date.now() < this.cachedToken.expiresAt;
  }

  private async fetchNewToken(): Promise<string> {
    const credentials = Buffer.from(
      `${this.clientId}:${this.clientSecret}`
    ).toString('base64');

    try {
      const response = await this.httpClient.post<UpsTokenResponse>(
        this.authUrl,
        'grant_type=client_credentials',
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Authorization: `Basic ${credentials}`,
          },
        }
      );

      const tokenData = response.data;

      // issued_at from UPS is epoch milliseconds as a string
      const issuedAtMs = parseInt(tokenData.issued_at, 10);
      const expiresAt =
        issuedAtMs + (tokenData.expires_in - EXPIRY_BUFFER_SECONDS) * 1000;

      this.cachedToken = {
        accessToken: tokenData.access_token,
        expiresAt,
      };

      return this.cachedToken.accessToken;
    } catch (error) {
      // Re-throw auth-specific error; CarrierServiceError subclasses pass through
      if (error instanceof AuthError) throw error;

      throw new AuthError(
        `Failed to acquire UPS access token: ${(error as Error).message}`,
        {
          httpStatus: (error as any).httpStatus,
          raw: (error as any).raw,
        }
      );
    }
  }

  /** Exposed for testing — invalidates cached token */
  invalidateToken(): void {
    this.cachedToken = null;
  }

  /** Exposed for testing — inspect cached state */
  getCachedToken(): CachedToken | null {
    return this.cachedToken;
  }
}
