import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { UpsAuthManager } from '../src/carriers/ups/auth';
import tokenSuccess from './fixtures/ups-token-success.json';

describe('UpsAuthManager', () => {
  let mock: MockAdapter;
  let httpClient: ReturnType<typeof axios.create>;
  let authManager: UpsAuthManager;

  const AUTH_URL = 'https://onlinetools.ups.com/security/v1/oauth/token';

  beforeEach(() => {
    httpClient = axios.create();
    mock = new MockAdapter(httpClient);
    authManager = new UpsAuthManager(
      httpClient,
      'test-client-id',
      'test-client-secret',
      AUTH_URL
    );
  });

  afterEach(() => mock.restore());

  it('should acquire a token on first call', async () => {
    mock.onPost(AUTH_URL).reply(200, {
      ...tokenSuccess,
      issued_at: Date.now().toString(),
    });

    const token = await authManager.getAccessToken();

    expect(token).toBe(tokenSuccess.access_token);
    expect(mock.history.post).toHaveLength(1);
  });

  it('should reuse a cached valid token without making a new request', async () => {
    mock.onPost(AUTH_URL).reply(200, {
      ...tokenSuccess,
      issued_at: Date.now().toString(),
    });

    await authManager.getAccessToken();
    const token2 = await authManager.getAccessToken();

    expect(mock.history.post).toHaveLength(1); // only one HTTP call
    expect(token2).toBe(tokenSuccess.access_token);
  });

  it('should refresh an expired token transparently', async () => {
    const expiredToken = {
      ...tokenSuccess,
      // Set issued_at to the distant past to force expiry
      issued_at: (Date.now() - 99999000).toString(),
    };

    mock.onPost(AUTH_URL).replyOnce(200, expiredToken);

    await authManager.getAccessToken(); // populates cache with "expired" token
    authManager.invalidateToken();      // simulate expiry

    const freshTokenData = {
      ...tokenSuccess,
      access_token: 'fresh-token-xyz',
      issued_at: Date.now().toString(),
    };
    mock.onPost(AUTH_URL).replyOnce(200, freshTokenData);

    const token = await authManager.getAccessToken();
    expect(token).toBe('fresh-token-xyz');
    expect(mock.history.post).toHaveLength(2);
  });

  it('should throw AuthError on 401 response', async () => {
    mock.onPost(AUTH_URL).reply(401, { error: 'invalid_client' });

    await expect(authManager.getAccessToken()).rejects.toMatchObject({
      name: 'AuthError',
      code: 'AUTH_FAILED',
    });
  });

  it('should throw AuthError on network failure', async () => {
    mock.onPost(AUTH_URL).networkError();

    await expect(authManager.getAccessToken()).rejects.toMatchObject({
      code: 'AUTH_FAILED',
    });
  });
});
