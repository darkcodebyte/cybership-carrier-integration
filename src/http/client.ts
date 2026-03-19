import axios, {
  AxiosInstance,
  AxiosRequestConfig,
  AxiosError,
  InternalAxiosRequestConfig,
} from 'axios';
import { config } from '../config';
import {
  NetworkError,
  TimeoutError,
  RateLimitError,
  CarrierServiceError,
} from '../errors';

export function createHttpClient(
  options: { baseURL?: string; timeoutMs?: number } = {}
): AxiosInstance {
  const instance = axios.create({
    baseURL: options.baseURL,
    timeout: options.timeoutMs ?? config.http.timeoutMs,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
  });

  // Response error interceptor — translate Axios errors into domain errors
  instance.interceptors.response.use(
    (response) => response,
    (error: AxiosError) => {
      if (error.code === 'ECONNABORTED' || error.message.includes('timeout')) {
        throw new TimeoutError(
          `Request timed out after ${options.timeoutMs ?? config.http.timeoutMs}ms`
        );
      }

      if (!error.response) {
        // No response — network failure
        throw new NetworkError(
          `Network error: ${error.message}`,
          error
        );
      }

      const status = error.response.status;

      if (status === 429) {
        throw new RateLimitError('Carrier API rate limit exceeded', error.response.data);
      }

      // For 4xx/5xx, throw a structured error but include raw data so callers
      // can inspect it and map to more specific errors if needed.
      throw new CarrierServiceError(
        status >= 500 ? 'CARRIER_ERROR' : 'INVALID_REQUEST',
        `HTTP ${status}: ${error.message}`,
        { httpStatus: status, raw: error.response.data }
      );
    }
  );

  return instance;
}
