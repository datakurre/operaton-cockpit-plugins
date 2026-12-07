/**
 * Tests for src/utils/api.ts
 *
 * @module
 */
import {
  headers,
  get,
  post,
  getHistoryCollection,
  getActivities,
  getVariables,
  getActivityHistoryPage,
  capToLimit,
  setFetchFunction,
  resetFetchFunction,
  getFetchFunction,
  ApiError,
} from '../api';
import { createMockApi } from '../../__mocks__/api';

describe('utils/api', () => {
  const mockApi = createMockApi();

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn();
    // Reset to global fetch for tests that use it
    resetFetchFunction();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    resetFetchFunction();
  });

  describe('headers', () => {
    it('should include X-XSRF-TOKEN from api config', () => {
      const api = createMockApi({ CSRFToken: 'test-token-123' });
      const result = headers(api);
      expect(result['X-XSRF-TOKEN']).toBe('test-token-123');
    });

    it('should set Content-Type to application/json', () => {
      const result = headers(mockApi);
      expect(result['Content-Type']).toBe('application/json');
    });

    it('should set Accept to application/json', () => {
      const result = headers(mockApi);
      expect(result.Accept).toBe('application/json');
    });

    it('should include all three headers', () => {
      const result = headers(mockApi);
      expect(Object.keys(result)).toHaveLength(3);
      expect(result).toHaveProperty('Accept');
      expect(result).toHaveProperty('Content-Type');
      expect(result).toHaveProperty('X-XSRF-TOKEN');
    });
  });

  describe('get', () => {
    /**
     * Creates a mock Response object.
     */
    function mockResponse(body: unknown, options: { status?: number; contentType?: string } = {}): Response {
      const { status = 200, contentType = 'application/json' } = options;
      return {
        status,
        ok: status >= 200 && status < 300,
        headers: {
          get: (name: string) => (name === 'Content-Type' ? contentType : null),
        },
        json: () => Promise.resolve(body),
        text: () => Promise.resolve(typeof body === 'string' ? body : JSON.stringify(body)),
      } as unknown as Response;
    }

    it('should fetch data from the correct URL', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse({ id: '123' }));

      await get(mockApi, '/test-endpoint');

      expect(global.fetch).toHaveBeenCalledWith(
        '/api/engine/default/test-endpoint',
        expect.objectContaining({ method: 'get' })
      );
    });

    it('should serialize query parameters correctly', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse([]));

      await get(mockApi, '/endpoint', { foo: 'bar', baz: 'qux' });

      expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('foo=bar'), expect.any(Object));
      expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('baz=qux'), expect.any(Object));
    });

    it.each(['/history/activity-instance', '/history/variable-instance', '/history/decision-instance'])(
      'does not inject a maxResults fallback into %s',
      async path => {
        (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse([]));

        await get(mockApi, path, {});

        expect(global.fetch).toHaveBeenCalledWith(expect.not.stringContaining('maxResults='), expect.any(Object));
      }
    );

    it('preserves explicit maxResults', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse([]));

      await get(mockApi, '/history/activity-instance', { maxResults: '50' });

      expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('maxResults=50'), expect.any(Object));
    });

    describe('getHistoryCollection', () => {
      function response(body: unknown, status = 200): Response {
        return {
          status,
          ok: status >= 200 && status < 300,
          headers: { get: (name: string) => (name === 'Content-Type' ? 'application/json' : null) },
          json: async () => body,
          text: async () => JSON.stringify(body),
        } as unknown as Response;
      }

      it('loads all matching records in 100-record pages with reverse chronological ordering', async () => {
        const mockFetch = jest.fn().mockImplementation((url: string) => {
          const offset = Number(new URL(url, 'http://localhost').searchParams.get('firstResult'));
          const count = offset < 200 ? 100 : 5;
          const page = Array.from({ length: count }, (_, index) => ({
            id: `row-${offset + index}`,
            startTime: new Date(offset + index).toISOString(),
          }));
          return Promise.resolve(response(page));
        });
        setFetchFunction(mockFetch as unknown as typeof fetch);

        const rows = await getHistoryCollection<{ id: string }>(mockApi, '/history/activity-instance', {
          processInstanceId: 'instance-1',
          activityId: 'Task_1',
        });

        expect(rows).toHaveLength(205);
        expect(mockFetch).toHaveBeenCalledTimes(3);
        const urls = mockFetch.mock.calls.map(([url]: [string]) => new URL(url, 'http://localhost'));
        expect(urls.map(url => url.searchParams.get('firstResult'))).toEqual(['0', '100', '200']);
        expect(urls.map(url => url.searchParams.get('maxResults'))).toEqual(['100', '100', '100']);
        urls.forEach(url => {
          expect(url.searchParams.get('processInstanceId')).toBe('instance-1');
          expect(url.searchParams.get('activityId')).toBe('Task_1');
          expect(url.searchParams.get('sortBy')).toBe('activityInstanceId');
          expect(url.searchParams.get('sortOrder')).toBe('asc');
        });
        expect(rows[0]?.id).toBe('row-204');
      });

      it('fetches an empty final page when the result count is an exact page multiple', async () => {
        const mockFetch = jest
          .fn()
          .mockResolvedValueOnce(response(Array.from({ length: 100 }, (_, index) => ({ id: `row-${index}` }))))
          .mockResolvedValueOnce(response([]));
        setFetchFunction(mockFetch as unknown as typeof fetch);

        const rows = await getHistoryCollection<{ id: string }>(mockApi, '/history/activity-instance');

        expect(rows).toHaveLength(100);
        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(String(mockFetch.mock.calls[1]?.[0])).toContain('firstResult=100');
      });

      it('deduplicates ids across page boundaries while preserving the explicit unique-record cap', async () => {
        const mockFetch = jest.fn().mockImplementation((url: string) => {
          const requestUrl = new URL(url, 'http://localhost');
          const offset = Number(requestUrl.searchParams.get('firstResult'));
          const records =
            offset === 0
              ? Array.from({ length: 100 }, (_, index) => ({ id: `row-${index}` }))
              : [{ id: offset === 100 ? 'row-99' : 'row-100' }];
          return Promise.resolve(response(records));
        });
        setFetchFunction(mockFetch as unknown as typeof fetch);

        const rows = await getHistoryCollection<{ id: string }>(mockApi, '/history/activity-instance', {
          maxResults: '101',
        });

        expect(rows).toHaveLength(101);
        expect(new Set(rows.map(row => row.id)).size).toBe(101);
        const urls = mockFetch.mock.calls.map(([url]: [string]) => new URL(url, 'http://localhost'));
        expect(urls.map(url => url.searchParams.get('firstResult'))).toEqual(['0', '100', '101']);
        expect(urls.map(url => url.searchParams.get('maxResults'))).toEqual(['100', '1', '1']);
      });

      it('retains explicit result caps and caller ordering', async () => {
        const mockFetch = jest.fn().mockResolvedValue(response([{ id: 'only' }]));
        setFetchFunction(mockFetch as unknown as typeof fetch);

        const rows = await getActivities(mockApi, 'instance-1', {
          maxResults: '1',
          sortBy: 'startTime',
          sortOrder: 'asc',
        });

        expect(rows).toHaveLength(1);
        expect(mockFetch).toHaveBeenCalledTimes(1);
        const url = String(mockFetch.mock.calls[0]?.[0]);
        expect(url).toContain('maxResults=1');
        expect(url).toContain('sortBy=startTime');
        expect(url).toContain('sortOrder=asc');
      });

      it('uses the newest start-time window for an explicit activity cap', async () => {
        const mockFetch = jest.fn().mockResolvedValue(response([{ id: 'latest', startTime: '2024-01-02T00:00:00Z' }]));
        setFetchFunction(mockFetch as unknown as typeof fetch);

        await getHistoryCollection(mockApi, '/history/activity-instance', { maxResults: '1' });

        const url = new URL(String(mockFetch.mock.calls[0]?.[0]), 'http://localhost');
        expect(url.searchParams.get('sortBy')).toBe('startTime');
        expect(url.searchParams.get('sortOrder')).toBe('desc');
        expect(url.searchParams.get('maxResults')).toBe('1');
      });

      it('rejects invalid pagination parameters without issuing an unbounded request', async () => {
        const mockFetch = jest.fn();
        setFetchFunction(mockFetch as unknown as typeof fetch);

        await expect(
          getHistoryCollection(mockApi, '/history/activity-instance', { maxResults: 'not-a-number' })
        ).rejects.toThrow(RangeError);
        expect(mockFetch).not.toHaveBeenCalled();
      });

      it('uses the decision evaluation timestamp for reverse-chronological paging', async () => {
        const mockFetch = jest.fn().mockResolvedValue(response([]));
        setFetchFunction(mockFetch as unknown as typeof fetch);

        await getHistoryCollection(mockApi, '/history/decision-instance', {
          processInstanceId: 'instance-1',
        });

        const url = new URL(String(mockFetch.mock.calls[0]?.[0]), 'http://localhost');
        expect(url.searchParams.get('sortBy')).toBe('evaluationTime');
        expect(url.searchParams.get('sortOrder')).toBe('desc');
        expect(url.searchParams.get('maxResults')).toBe('100');
      });

      it('uses stable activity ids for paging and breaks equal start-time ties by id', async () => {
        const mockFetch = jest.fn().mockResolvedValue(
          response([
            { id: 'b', startTime: '2024-01-03T10:00:00.000Z' },
            { id: 'a', startTime: '2024-01-03T10:00:00.000Z' },
          ])
        );
        setFetchFunction(mockFetch as unknown as typeof fetch);

        const activities = await getHistoryCollection<{ id: string; startTime: string }>(
          mockApi,
          '/history/activity-instance'
        );

        expect(activities.map(activity => activity.id)).toEqual(['a', 'b']);
        expect(String(mockFetch.mock.calls[0]?.[0])).toContain('sortBy=activityInstanceId');
      });

      it('rejects if a later page fails', async () => {
        const mockFetch = jest
          .fn()
          .mockResolvedValueOnce(response(Array.from({ length: 100 }, (_, index) => ({ id: `row-${index}` }))))
          .mockResolvedValueOnce(response({ message: 'failed' }, 500));
        setFetchFunction(mockFetch as unknown as typeof fetch);

        await expect(getHistoryCollection(mockApi, '/history/activity-instance')).rejects.toMatchObject({
          name: 'ApiError',
          status: 500,
        });
        expect(mockFetch).toHaveBeenCalledTimes(2);
      });

      it('rejects a malformed later page rather than returning an incomplete collection', async () => {
        const mockFetch = jest
          .fn()
          .mockResolvedValueOnce(response(Array.from({ length: 100 }, (_, index) => ({ id: `row-${index}` }))))
          .mockResolvedValueOnce(response({ rows: [] }));
        setFetchFunction(mockFetch as unknown as typeof fetch);

        await expect(getHistoryCollection(mockApi, '/history/activity-instance')).rejects.toThrow(
          'History collection /history/activity-instance returned a non-array response'
        );
      });

      it('sorts variables from all pages by createTime descending because the endpoint has no temporal sort', async () => {
        const mockFetch = jest.fn().mockImplementation((url: string) => {
          const offset = Number(new URL(url, 'http://localhost').searchParams.get('firstResult'));
          const records =
            offset === 0
              ? Array.from({ length: 100 }, (_, index) => ({
                  id: `older-${index}`,
                  createTime: '2024-01-01T10:00:00.000Z',
                }))
              : [{ id: 'newer', createTime: '2024-01-02T10:00:00.000Z' }];
          return Promise.resolve(response(records));
        });
        setFetchFunction(mockFetch as unknown as typeof fetch);

        const variables = await getVariables(mockApi, 'instance-1');

        expect(variables).toHaveLength(101);
        expect(variables[0]?.id).toBe('newer');
        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(String(mockFetch.mock.calls[0]?.[0])).toContain('sortBy=instanceId');
      });

      it('deduplicates variable IDs repeated at an instanceId-sorted page boundary', async () => {
        const mockFetch = jest.fn().mockImplementation((url: string) => {
          const requestUrl = new URL(url, 'http://localhost');
          const offset = Number(requestUrl.searchParams.get('firstResult'));
          const records =
            offset === 0
              ? Array.from({ length: 100 }, (_, index) => ({
                  id: `variable-${index}`,
                  instanceId: 'instance-1',
                  processInstanceId: 'instance-1',
                  createTime: new Date(index).toISOString(),
                }))
              : [
                  {
                    id: 'variable-99',
                    instanceId: 'instance-1',
                    processInstanceId: 'instance-1',
                    createTime: new Date(99).toISOString(),
                  },
                  {
                    id: 'variable-100',
                    instanceId: 'instance-1',
                    processInstanceId: 'instance-1',
                    createTime: new Date(100).toISOString(),
                  },
                ];
          return Promise.resolve(response(records));
        });
        setFetchFunction(mockFetch as unknown as typeof fetch);

        const variables = await getVariables(mockApi, 'instance-1');

        expect(variables).toHaveLength(101);
        expect(new Set(variables.map(variable => variable.id)).size).toBe(101);
        expect(variables[0]?.id).toBe('variable-100');
        expect(variables[100]?.id).toBe('variable-0');
        const urls = mockFetch.mock.calls.map(([url]: [string]) => new URL(url, 'http://localhost'));
        expect(urls.map(url => url.searchParams.get('firstResult'))).toEqual(['0', '100']);
        expect(urls.every(url => url.searchParams.get('processInstanceId') === 'instance-1')).toBe(true);
        expect(urls.every(url => url.searchParams.get('sortBy') === 'instanceId')).toBe(true);
      });
    });

    it('should fix malformed engine API with /#/', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse({}));

      const brokenApi = createMockApi({
        engine: 'http://localhost/#/default',
        engineApi: 'http://localhost/#/default/engine',
        baseApi: '/api',
      });

      await get(brokenApi, '/test');

      // The API should be fixed - the regex extracts the part after the last /
      // from the split result (http://localhost), so it gets 'localhost'
      // Then engineApi is rebuilt using baseApi
      expect(brokenApi.engine).toBe('localhost');
      expect(brokenApi.engineApi).toBe('/api/engine/localhost');
    });

    it('should throw ApiError for non-2xx responses', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse({ error: 'Not found' }, { status: 404 }));

      await expect(get(mockApi, '/not-found')).rejects.toMatchObject({
        name: 'ApiError',
        status: 404,
        path: '/not-found',
      });
    });

    it('should parse JSON response for 200 status', async () => {
      const responseData = { id: '123', name: 'test' };
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse(responseData));

      const result = await get(mockApi, '/endpoint');

      expect(result).toEqual(responseData);
    });

    it('should return text for non-JSON 200 response', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(
        mockResponse('Plain text', { status: 200, contentType: 'text/plain' })
      );

      const result = await get(mockApi, '/endpoint');

      expect(result).toBe('Plain text');
    });

    it('should include CSRF token in headers', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse({}));

      await get(mockApi, '/test');

      expect(global.fetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            'X-XSRF-TOKEN': 'test-csrf-token',
          }),
        })
      );
    });

    it('should handle undefined params', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse({}));

      await get(mockApi, '/test');

      expect(global.fetch).toHaveBeenCalledWith('/api/engine/default/test', expect.any(Object));
    });
  });

  describe('getActivityHistoryPage', () => {
    /** Mock fetch returning `count` activity records. */
    function respondWith(count: number) {
      const records = Array.from({ length: count }, (_, i) => ({ id: `a${i}`, activityId: `Task_${i}` }));
      const fetchMock = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: { get: (name: string) => (name === 'Content-Type' ? 'application/json' : null) },
        json: async () => records,
        text: async () => JSON.stringify(records),
      });
      setFetchFunction(fetchMock);
      return fetchMock;
    }

    it('requests one more record than it keeps, oldest first', async () => {
      const fetchMock = respondWith(3);

      await getActivityHistoryPage(mockApi, 'instance-1', 10);

      const url = String(fetchMock.mock.calls[0]?.[0]);
      expect(url).toContain('maxResults=11');
      expect(url).toContain('sortBy=startTime');
      expect(url).toContain('sortOrder=asc');
      expect(url).toContain('processInstanceId=instance-1');
    });

    it('keeps the oldest bounded activity prefix across multiple transport pages', async () => {
      const mockFetch = jest.fn().mockImplementation((url: string) => {
        const requestUrl = new URL(url, 'http://localhost');
        const offset = Number(requestUrl.searchParams.get('firstResult'));
        const count = offset === 0 ? 100 : 2;
        const records = Array.from({ length: count }, (_, index) => ({
          id: `activity-${offset + index}`,
          startTime: new Date(offset + index).toISOString(),
        }));
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: (name: string) => (name === 'Content-Type' ? 'application/json' : null) },
          json: async () => records,
          text: async () => JSON.stringify(records),
        });
      });
      setFetchFunction(mockFetch as unknown as typeof fetch);

      const page = await getActivityHistoryPage(mockApi, 'instance-1', 101);

      expect(page.truncated).toBe(true);
      expect(page.activities).toHaveLength(101);
      expect(page.activities[0]?.id).toBe('activity-0');
      expect(page.activities[100]?.id).toBe('activity-100');
      const urls = mockFetch.mock.calls.map(([url]: [string]) => new URL(url, 'http://localhost'));
      expect(urls.map(url => url.searchParams.get('sortOrder'))).toEqual(['asc', 'asc']);
      expect(urls.map(url => url.searchParams.get('maxResults'))).toEqual(['100', '2']);
    });

    it('reports a complete history when fewer records come back than the bound', async () => {
      respondWith(3);

      const page = await getActivityHistoryPage(mockApi, 'instance-1', 10);

      expect(page.activities).toHaveLength(3);
      expect(page.truncated).toBe(false);
    });

    it('reports a complete history when exactly the bound comes back', async () => {
      respondWith(10);

      const page = await getActivityHistoryPage(mockApi, 'instance-1', 10);

      expect(page.activities).toHaveLength(10);
      expect(page.truncated).toBe(false);
    });

    it('trims the probe record and reports truncation when the instance has more', async () => {
      respondWith(11);

      const page = await getActivityHistoryPage(mockApi, 'instance-1', 10);

      expect(page.activities).toHaveLength(10);
      expect(page.truncated).toBe(true);
    });
  });

  describe('post', () => {
    /**
     * Creates a mock Response object.
     */
    function mockResponse(body: unknown, options: { status?: number; contentType?: string } = {}): Response {
      const { contentType = 'application/json' } = options;
      const status = options.status ?? 200;
      return {
        status,
        ok: status >= 200 && status < 300,
        headers: {
          get: (name: string) => (name === 'Content-Type' ? contentType : null),
        },
        json: () => Promise.resolve(body),
        text: () => Promise.resolve(typeof body === 'string' ? body : JSON.stringify(body)),
      } as unknown as Response;
    }

    it('should send POST request with JSON body', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse({ success: true }));

      const payload = JSON.stringify({ name: 'test' });
      await post(mockApi, '/endpoint', {}, payload);

      expect(global.fetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          method: 'post',
          body: payload,
        })
      );
    });

    it('should include query parameters in URL', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse({}));

      await post(mockApi, '/endpoint', { maxResults: '100' }, '{}');

      expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('maxResults=100'), expect.any(Object));
    });

    it('should return text for non-JSON responses', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse('Success', { contentType: 'text/plain' }));

      const result = await post(mockApi, '/endpoint');

      expect(result).toBe('Success');
    });

    it('should return JSON for JSON responses', async () => {
      const responseData = { id: '123', created: true };
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse(responseData));

      const result = await post(mockApi, '/endpoint', {}, '{}');

      expect(result).toEqual(responseData);
    });

    it('should not inject a maxResults fallback into history endpoints', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse([]));

      await post(mockApi, '/history/activity-instance', {}, '{}');

      expect(global.fetch).toHaveBeenCalledWith(expect.not.stringContaining('maxResults='), expect.any(Object));
    });

    it('should not override explicit maxResults for history endpoints', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse([]));

      await post(mockApi, '/history/activity-instance', { maxResults: '25' }, '{}');

      expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('maxResults=25'), expect.any(Object));
    });

    it('should include CSRF token in headers', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse({}));

      await post(mockApi, '/test', {}, '{}');

      expect(global.fetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            'X-XSRF-TOKEN': 'test-csrf-token',
          }),
        })
      );
    });

    it('should handle null body when no payload provided', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse({}));

      await post(mockApi, '/test');

      expect(global.fetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          body: null,
        })
      );
    });

    it('should call correct URL without query params', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse({}));

      await post(mockApi, '/create', {}, '{"data": "test"}');

      expect(global.fetch).toHaveBeenCalledWith('/api/engine/default/create', expect.any(Object));
    });
  });

  describe('fetch injection', () => {
    /**
     * Creates a mock Response object for injection tests.
     */
    function mockResponse(body: unknown, options: { status?: number; contentType?: string } = {}): Response {
      const { status = 200, contentType = 'application/json' } = options;
      return {
        status,
        ok: status >= 200 && status < 300,
        headers: {
          get: (name: string) => (name === 'Content-Type' ? contentType : null),
        },
        json: () => Promise.resolve(body),
        text: () => Promise.resolve(typeof body === 'string' ? body : JSON.stringify(body)),
      } as unknown as Response;
    }

    it('should use the injected fetch function', async () => {
      const customFetch = jest.fn().mockResolvedValue(mockResponse({ custom: true }));
      setFetchFunction(customFetch as unknown as typeof fetch);

      const result = await get(mockApi, '/test-endpoint');

      expect(customFetch).toHaveBeenCalled();
      expect(global.fetch).not.toHaveBeenCalled();
      expect(result).toEqual({ custom: true });
    });

    it('should reset to global fetch', async () => {
      const customFetch = jest.fn().mockResolvedValue(mockResponse({}));
      setFetchFunction(customFetch as unknown as typeof fetch);

      resetFetchFunction();

      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse({ reset: true }));
      const result = await get(mockApi, '/test-endpoint');

      expect(global.fetch).toHaveBeenCalled();
      expect(customFetch).not.toHaveBeenCalled();
      expect(result).toEqual({ reset: true });
    });

    it('should return the current fetch function', () => {
      const customFetch = jest.fn();
      setFetchFunction(customFetch as unknown as typeof fetch);

      expect(getFetchFunction()).toBe(customFetch);
    });

    it('should use injected fetch for POST requests', async () => {
      const customFetch = jest.fn().mockResolvedValue(mockResponse({ posted: true }));
      setFetchFunction(customFetch as unknown as typeof fetch);

      const result = await post(mockApi, '/create', {}, '{"test": 1}');

      expect(customFetch).toHaveBeenCalledWith(
        expect.stringContaining('/create'),
        expect.objectContaining({ method: 'post' })
      );
      expect(result).toEqual({ posted: true });
    });
  });
});

describe('ApiError prototype', () => {
  it('is recognised by instanceof', () => {
    // The build targets ES5, whose downlevel of `class extends Error` drops the prototype
    // link unless the constructor restores it. Without that, every `err instanceof
    // ApiError` in the plugins is false and the status checks behind them never run.
    const error = new ApiError('Forbidden', 403, { message: 'Forbidden' }, '/group');
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(403);
    expect(error.name).toBe('ApiError');
  });

  it('is recognised after being thrown and caught', () => {
    let caught: unknown;
    try {
      throw new ApiError('Not found', 404, null, '/process-definition/x');
    } catch (err) {
      caught = err;
    }
    expect(caught instanceof ApiError).toBe(true);
    expect((caught as ApiError).status).toBe(404);
  });
});

describe('capToLimit', () => {
  it('reports truncation when the probe record comes back', () => {
    // Over-fetch by one: the extra record is the only evidence the engine had more,
    // short of a second counting request.
    expect(capToLimit([1, 2, 3, 4], 3)).toEqual({ activities: [1, 2, 3], truncated: true });
  });

  it('does not cry truncation on an exactly full page', () => {
    // Three back for a limit of three means the engine had exactly three, not more.
    expect(capToLimit([1, 2, 3], 3)).toEqual({ activities: [1, 2, 3], truncated: false });
  });

  it('passes a short page through untouched', () => {
    expect(capToLimit([1], 3)).toEqual({ activities: [1], truncated: false });
  });

  it('handles an empty result', () => {
    expect(capToLimit([], 3)).toEqual({ activities: [], truncated: false });
  });

  it('keeps everything when the limit is not a usable number', () => {
    // A filter box can hand us a maxResults that does not parse; dropping every record
    // would be a worse answer than ignoring the cap.
    expect(capToLimit([1, 2], Number.NaN)).toEqual({ activities: [1, 2], truncated: false });
    expect(capToLimit([1, 2], 0)).toEqual({ activities: [1, 2], truncated: false });
    expect(capToLimit([1, 2], -5)).toEqual({ activities: [1, 2], truncated: false });
  });
});
