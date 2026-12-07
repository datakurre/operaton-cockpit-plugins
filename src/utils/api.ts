import type {
  API,
  DecisionDefinition,
  ExternalTask,
  HistoricActivityInstance,
  HistoricDecisionInstance,
  HistoricProcessInstance,
  HistoricVariableInstance,
  ProcessDefinition,
  ProcessInstance,
  VariableValueDto,
} from '../types';
import { HISTORY_API_PAGE_SIZE } from './constants';

// =============================================================================
// Request Caching Layer
// =============================================================================

/** Cache entry with expiration */
interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

/** Cache TTL duration in minutes */
const CACHE_TTL_MINUTES = 5;

/** Seconds per minute */
const SECONDS_PER_MINUTE = 60;

/** Default cache TTL in milliseconds (5 minutes) */
const CACHE_TTL_MS = CACHE_TTL_MINUTES * SECONDS_PER_MINUTE * 1000;

/** HTTP status code for No Content response */
const HTTP_STATUS_NO_CONTENT = 204;

/** In-memory cache for process definition XML */
const processDefinitionXmlCache = new Map<string, CacheEntry<{ id: string; bpmn20Xml: string }>>();

/** In-memory cache for process definitions */
const processDefinitionCache = new Map<string, CacheEntry<ProcessDefinition>>();

/**
 * Checks if a cache entry is still valid.
 * @param entry - The cache entry to check
 * @returns True if the entry is valid and not expired
 */
function isCacheValid<T>(entry: CacheEntry<T> | undefined): entry is CacheEntry<T> {
  if (!entry) {
    return false;
  }
  return Date.now() - entry.timestamp < CACHE_TTL_MS;
}

/**
 * Clears all API caches.
 * Useful for testing or when data may have changed.
 */
export function clearApiCache(): void {
  processDefinitionXmlCache.clear();
  processDefinitionCache.clear();
}

/**
 * Custom error class for API errors with status code and response body.
 */
export class ApiError extends Error {
  /** HTTP status code */
  readonly status: number;
  /** Response body (parsed JSON or text) */
  readonly body: unknown;
  /** API endpoint path */
  readonly path: string;

  /**
   * @param message - Human readable error message, from the engine where it sends one
   * @param status - HTTP status code of the response
   * @param body - Parsed response body
   * @param path - API endpoint path that produced the error
   */
  constructor(message: string, status: number, body: unknown, path: string) {
    super(message);
    // Required while the build targets ES5: the downlevel of `extends Error` loses the
    // prototype link, which silently makes every `err instanceof ApiError` false. Without
    // this line the status checks throughout the plugins never match. Safe to keep at any
    // target, and harmless once the target is raised.
    Object.setPrototypeOf(this, ApiError.prototype);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
    this.path = path;
  }
}

/**
 * Type definition for a fetch function
 */
export type FetchFunction = typeof fetch;

/**
 * Injectable fetch function for testing purposes.
 * Defaults to the global fetch.
 */
let fetchFn: FetchFunction = fetch;

/**
 * Sets a custom fetch function for testing purposes.
 * @param fn - The fetch function to use
 */
export function setFetchFunction(fn: FetchFunction): void {
  fetchFn = fn;
}

/**
 * Resets the fetch function to the global fetch.
 */
export function resetFetchFunction(): void {
  fetchFn = fetch;
}

/**
 * Gets the current fetch function.
 * @returns The current fetch function
 */
export function getFetchFunction(): FetchFunction {
  return fetchFn;
}

/**
 * Builds headers for API requests with CSRF token.
 * @param api - The API configuration object
 * @returns Headers object for fetch requests
 */
export const headers = (api: API): Record<string, string> => {
  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-XSRF-TOKEN': api.CSRFToken,
  };
};

/**
 * Parses response body based on content type.
 * @param res - The fetch Response object
 * @returns Parsed JSON or text content
 */
async function parseResponseBody(res: Response): Promise<unknown> {
  const contentType = res.headers.get('Content-Type') ?? '';
  if (contentType.startsWith('application/json')) {
    return res.json();
  }
  return res.text();
}

/** Per-request options accepted by the read helpers. */
export interface RequestOptions {
  /** Signal used to abort the request, for callers that supersede their own requests */
  signal?: AbortSignal | undefined;
}

/**
 * Makes a GET request to the engine API.
 * @param api - The API configuration object
 * @param path - The API endpoint path
 * @param params - Optional query parameters
 * @param options - Optional per-request options, such as an abort signal
 * @returns Promise resolving to the response data
 * @throws {ApiError} When the response status is not 2xx
 */
export const get = async (
  api: API,
  path: string,
  params?: Record<string, string>,
  options?: RequestOptions
): Promise<unknown> => {
  // XXX: Workaround a possible bug where engine api has been parsed wrong
  if (/\/#\//.exec(api.engine)) {
    const splitResult = api.engine.split('/#/')[0];
    api.engine = (splitResult ?? '').replace(/.*\//g, '');
    api.engineApi = `${api.baseApi}/engine/${api.engine}`;
  }

  params = params ?? {};

  const query = new URLSearchParams(params).toString();
  const url = query ? `${api.engineApi}${path}?${query}` : `${api.engineApi}${path}`;
  const res = await fetchFn(url, {
    method: 'get',
    headers: headers(api),
    ...(options?.signal ? { signal: options.signal } : {}),
  });

  const body = await parseResponseBody(res);

  if (res.ok) {
    return body;
  } else {
    const message =
      typeof body === 'object' && body !== null && 'message' in body
        ? String(body.message)
        : `API error: ${res.status}`;
    throw new ApiError(message, res.status, body, path);
  }
};

/**
 * Makes a POST request to the engine API.
 * @param api - The API configuration object
 * @param path - The API endpoint path
 * @param params - Optional query parameters
 * @param payload - Optional request body
 * @returns Promise resolving to the response data
 * @throws {ApiError} When the response status is not 2xx
 */
export const post = async (
  api: API,
  path: string,
  params?: Record<string, string>,
  payload?: string
): Promise<unknown> => {
  params = params ?? {};

  const query = new URLSearchParams(params).toString();
  const body: BodyInit | null = payload ?? null;
  const url = query ? `${api.engineApi}${path}?${query}` : `${api.engineApi}${path}`;
  const res = await fetchFn(url, {
    method: 'post',
    headers: headers(api),
    body,
  });

  const responseBody = await parseResponseBody(res);

  if (res.ok) {
    return responseBody;
  } else {
    const message =
      typeof responseBody === 'object' && responseBody !== null && 'message' in responseBody
        ? String(responseBody.message)
        : `API error: ${res.status}`;
    throw new ApiError(message, res.status, responseBody, path);
  }
};

/**
 * Makes a PUT request to the engine API.
 * @param api - The API configuration object
 * @param path - The API endpoint path
 * @param payload - Optional request body
 * @returns Promise resolving to the response data (or null for 204)
 * @throws {ApiError} When the response status is not 2xx
 */
export const put = async (api: API, path: string, payload?: string): Promise<unknown> => {
  const body: BodyInit | null = payload ?? null;
  const url = `${api.engineApi}${path}`;
  const res = await fetchFn(url, {
    method: 'PUT',
    headers: headers(api),
    body,
  });

  // 204 No Content is a valid success response for PUT
  if (res.status === HTTP_STATUS_NO_CONTENT) {
    return null;
  }

  const responseBody = await parseResponseBody(res);

  if (res.ok) {
    return responseBody;
  } else {
    const message =
      typeof responseBody === 'object' && responseBody !== null && 'message' in responseBody
        ? String(responseBody.message)
        : `API error: ${res.status}`;
    throw new ApiError(message, res.status, responseBody, path);
  }
};

/**
 * Makes a DELETE request to the engine API.
 * @param api - The API configuration object
 * @param path - The API endpoint path
 * @returns Promise resolving to null on success
 * @throws {ApiError} When the response status is not 2xx
 */
export const del = async (api: API, path: string): Promise<null> => {
  const url = `${api.engineApi}${path}`;
  const res = await fetchFn(url, {
    method: 'DELETE',
    headers: headers(api),
  });

  // 204 No Content is a valid success response for DELETE
  if (res.status === HTTP_STATUS_NO_CONTENT || res.ok) {
    return null;
  }

  const responseBody = await parseResponseBody(res);
  const message =
    typeof responseBody === 'object' && responseBody !== null && 'message' in responseBody
      ? String(responseBody.message)
      : `API error: ${res.status}`;
  throw new ApiError(message, res.status, responseBody, path);
};

// =============================================================================
// Typed API Client Functions
// =============================================================================

type HistoryCollectionPath = '/history/activity-instance' | '/history/variable-instance' | '/history/decision-instance';

interface PreparedHistoryQuery {
  query: Record<string, string>;
  maxResults: number;
  firstResult: number;
  shouldSortActivityStartTime: boolean;
}

/**
 * Parses a pagination parameter and rejects values that cannot safely be sent as offsets or limits.
 * @param value - Raw query parameter value
 * @param fallback - Value to use when the parameter is omitted
 * @param minimum - Smallest accepted integer
 * @param path - Endpoint used for the error message
 * @returns Parsed pagination parameter
 */
function parseHistoryPaginationParam(
  value: string | undefined,
  fallback: number,
  minimum: number,
  path: HistoryCollectionPath
): number {
  if (value === undefined) {
    return fallback;
  }
  const parsed = Number(value);
  if (value.trim() === '' || !Number.isSafeInteger(parsed) || parsed < minimum) {
    throw new RangeError(`Invalid history pagination parameters for ${path}`);
  }
  return parsed;
}

/**
 * Prepares query parameters and endpoint-specific ordering for paged history loading.
 * @param path - The history collection endpoint
 * @param params - Filters, ordering, and optional result limit
 * @returns Pagination, query filters, and activity output ordering
 */
function prepareHistoryQuery(path: HistoryCollectionPath, params: Record<string, string>): PreparedHistoryQuery {
  const query = { ...params };
  const maxResults = parseHistoryPaginationParam(query['maxResults'], Infinity, 1, path);
  const firstResult = parseHistoryPaginationParam(query['firstResult'], 0, 0, path);
  delete query['maxResults'];
  delete query['firstResult'];

  const hasRequestedSort = query['sortBy'] !== undefined || query['sortOrder'] !== undefined;
  const isDefaultActivitySort = path === '/history/activity-instance' && !hasRequestedSort;
  const shouldSortActivityStartTime =
    isDefaultActivitySort ||
    (path === '/history/activity-instance' && query['sortBy'] === 'startTime' && query['sortOrder'] === 'desc');
  if (isDefaultActivitySort) {
    query['sortBy'] = Number.isFinite(maxResults) ? 'startTime' : 'activityInstanceId';
    query['sortOrder'] = Number.isFinite(maxResults) ? 'desc' : 'asc';
  } else if (!hasRequestedSort && path === '/history/decision-instance') {
    query['sortBy'] = 'evaluationTime';
    query['sortOrder'] = 'desc';
  } else if (!hasRequestedSort && path === '/history/variable-instance') {
    query['sortBy'] = 'instanceId';
    query['sortOrder'] = 'asc';
  }
  return { query, maxResults, firstResult, shouldSortActivityStartTime };
}

/**
 * Reads a returned record's unique identifier when the API supplied one.
 * @param record - A history API result
 * @returns The record id, or undefined when it is absent or not a string
 */
function historyRecordId(record: unknown): string | undefined {
  if (typeof record !== 'object' || record === null || !('id' in record)) {
    return undefined;
  }
  const { id } = record;
  return typeof id === 'string' && id !== '' ? id : undefined;
}

/**
 * Appends new records without exceeding the caller's total cap.
 * @param records - Accumulated unique records
 * @param page - Newly returned page
 * @param seenIds - IDs already added
 * @param maxResults - Maximum unique records to keep
 */
function appendUniqueHistoryRecords<T>(records: T[], page: T[], seenIds: Set<string>, maxResults: number): void {
  for (const record of page) {
    const id = historyRecordId(record);
    if (id !== undefined && seenIds.has(id)) {
      continue;
    }
    if (records.length >= maxResults) {
      return;
    }
    records.push(record);
    if (id !== undefined) {
      seenIds.add(id);
    }
  }
}

/**
 * Fetches a history collection in bounded pages while preserving any caller limit.
 * @param api - The API configuration object
 * @param path - The history collection endpoint
 * @param params - Filters, ordering, and optional result limit
 * @param options - Optional request options, such as an abort signal
 * @returns All matching records, or the explicitly requested bounded result window
 */
export async function getHistoryCollection<T>(
  api: API,
  path: HistoryCollectionPath,
  params: Record<string, string> = {},
  options?: RequestOptions
): Promise<T[]> {
  const prepared = prepareHistoryQuery(path, params);
  const records: T[] = [];
  const seenIds = new Set<string>();
  let firstResult = prepared.firstResult;
  while (records.length < prepared.maxResults) {
    const pageSize = Math.min(HISTORY_API_PAGE_SIZE, prepared.maxResults - records.length);
    const page = (await get(
      api,
      path,
      {
        ...prepared.query,
        firstResult: String(firstResult),
        maxResults: String(pageSize),
      },
      options
    )) as T[];
    if (!Array.isArray(page)) {
      throw new Error(`History collection ${path} returned a non-array response`);
    }
    appendUniqueHistoryRecords(records, page, seenIds, prepared.maxResults);
    if (page.length < pageSize) {
      break;
    }
    firstResult += page.length;
  }
  if (prepared.shouldSortActivityStartTime) {
    records.sort((left, right) =>
      compareActivityStartTime(left as HistoricActivityInstance, right as HistoricActivityInstance)
    );
  }
  return records;
}

/**
 * Sorts activity instances newest-started first, using their IDs to break timestamp ties.
 * @param left - First activity instance
 * @param right - Second activity instance
 * @returns Sort order for Array.sort
 */
function compareActivityStartTime(left: HistoricActivityInstance, right: HistoricActivityInstance): number {
  const leftTime = left.startTime ? Date.parse(left.startTime) : Number.NaN;
  const rightTime = right.startTime ? Date.parse(right.startTime) : Number.NaN;
  const hasLeftTime = Number.isFinite(leftTime);
  const hasRightTime = Number.isFinite(rightTime);
  if (hasLeftTime && hasRightTime && leftTime !== rightTime) {
    return rightTime - leftTime;
  }
  if (hasLeftTime !== hasRightTime) {
    return hasLeftTime ? -1 : 1;
  }
  return (left.id ?? '').localeCompare(right.id ?? '');
}

/**
 * Fetches historic activity instances for a process instance.
 * @param api - The API configuration object
 * @param processInstanceId - The process instance ID
 * @param params - Optional additional query parameters
 * @returns Promise resolving to array of historic activity instances
 */
export async function getActivities(
  api: API,
  processInstanceId: string,
  params?: Record<string, string>
): Promise<HistoricActivityInstance[]> {
  return getHistoryCollection<HistoricActivityInstance>(api, '/history/activity-instance', {
    processInstanceId,
    ...params,
  });
}

/**
 * A bounded page of activity history, and whether the instance had more records.
 */
export interface ActivityHistoryPage {
  /** The records fetched, oldest first. */
  activities: HistoricActivityInstance[];
  /** True when the instance has more activity records than were fetched. */
  truncated: boolean;
}

/**
 * Splits an over-fetched result into the page to show and whether more was waiting.
 *
 * Both history views ask the engine for one record more than they mean to display: if
 * that extra one comes back, the query hit its cap and whatever is drawn from it — a
 * path, a table, a heatmap — describes a subset. This is the shared decision, kept out
 * of the components so it can be reasoned about on its own.
 *
 * @param records - What the engine returned, having been asked for limit + 1
 * @param limit - How many records the caller actually wants
 * @returns The capped records and whether anything was left behind
 */
export function capToLimit<T>(records: T[], limit: number): { activities: T[]; truncated: boolean } {
  if (!Number.isFinite(limit) || limit <= 0) {
    return { activities: records, truncated: false };
  }
  return {
    activities: records.slice(0, limit),
    truncated: records.length > limit,
  };
}

/**
 * Fetches a bounded page of historic activity instances, oldest first, reporting
 * whether the instance had more than fit.
 *
 * Ordering matters here, not just the bound: an unordered truncated response leaves
 * the executed path with holes scattered through it, while a chronological prefix
 * leaves a path that is simply complete up to a point.
 *
 * @param api - The API configuration object
 * @param processInstanceId - The process instance ID
 * @param maxResults - Maximum records to keep
 * @returns The records and whether the history was truncated
 */
export async function getActivityHistoryPage(
  api: API,
  processInstanceId: string,
  maxResults: number
): Promise<ActivityHistoryPage> {
  // Asking for one more than we keep is the truncation probe: getting it back means
  // the instance has more, without a second count request.
  const records = await getActivities(api, processInstanceId, {
    sortBy: 'startTime',
    sortOrder: 'asc',
    maxResults: String(maxResults + 1),
  });

  return capToLimit(records, maxResults);
}

/**
 * Fetches historic variable instances for a process instance.
 * @param api - The API configuration object
 * @param processInstanceId - The process instance ID
 * @param params - Optional additional query parameters
 * @returns Promise resolving to array of historic variable instances
 */
export async function getVariables(
  api: API,
  processInstanceId: string,
  params?: Record<string, string>
): Promise<HistoricVariableInstance[]> {
  const variables = await getHistoryCollection<HistoricVariableInstance>(api, '/history/variable-instance', {
    processInstanceId,
    ...params,
  });
  if (params?.['sortBy'] !== undefined || params?.['sortOrder'] !== undefined) {
    return variables;
  }
  return [...variables].sort((a, b) => {
    const parsedATime = a.createTime ? Date.parse(a.createTime) : Number.NaN;
    const parsedBTime = b.createTime ? Date.parse(b.createTime) : Number.NaN;
    const aTime = Number.isFinite(parsedATime) ? parsedATime : Number.NEGATIVE_INFINITY;
    const bTime = Number.isFinite(parsedBTime) ? parsedBTime : Number.NEGATIVE_INFINITY;
    if (aTime !== bTime) {
      return bTime - aTime;
    }
    return (a.id ?? '').localeCompare(b.id ?? '');
  });
}

/**
 * Fetches historic decision instances for a process instance.
 * @param api - The API configuration object
 * @param processInstanceId - The process instance ID
 * @param params - Optional additional query parameters
 * @returns Promise resolving to array of historic decision instances
 */
export async function getDecisions(
  api: API,
  processInstanceId: string,
  params?: Record<string, string>
): Promise<HistoricDecisionInstance[]> {
  return getHistoryCollection<HistoricDecisionInstance>(api, '/history/decision-instance', {
    processInstanceId,
    ...params,
  });
}

/**
 * Fetches a process definition by ID.
 * Results are cached for 5 minutes since process definitions rarely change.
 * @param api - The API configuration object
 * @param processDefinitionId - The process definition ID
 * @returns Promise resolving to the process definition
 */
export async function getProcessDefinition(api: API, processDefinitionId: string): Promise<ProcessDefinition> {
  // Check cache first
  const cached = processDefinitionCache.get(processDefinitionId);
  if (isCacheValid(cached)) {
    return cached.data;
  }

  const data = (await get(api, `/process-definition/${processDefinitionId}`)) as ProcessDefinition;

  // Store in cache
  processDefinitionCache.set(processDefinitionId, {
    data,
    timestamp: Date.now(),
  });

  return data;
}

/**
 * Fetches the BPMN XML for a process definition.
 * Results are cached for 5 minutes since BPMN XML doesn't change for a given definition ID.
 * @param api - The API configuration object
 * @param processDefinitionId - The process definition ID
 * @returns Promise resolving to the BPMN XML object with id and bpmn20Xml properties
 */
export async function getProcessDefinitionXml(
  api: API,
  processDefinitionId: string
): Promise<{ id: string; bpmn20Xml: string }> {
  // Check cache first
  const cached = processDefinitionXmlCache.get(processDefinitionId);
  if (isCacheValid(cached)) {
    return cached.data;
  }

  const data = (await get(api, `/process-definition/${processDefinitionId}/xml`)) as { id: string; bpmn20Xml: string };

  // Store in cache
  processDefinitionXmlCache.set(processDefinitionId, {
    data,
    timestamp: Date.now(),
  });

  return data;
}

/**
 * Fetches a running process instance by ID.
 * @param api - The API configuration object
 * @param processInstanceId - The process instance ID
 * @returns Promise resolving to the process instance
 */
export async function getProcessInstance(api: API, processInstanceId: string): Promise<ProcessInstance> {
  return (await get(api, `/process-instance/${processInstanceId}`)) as ProcessInstance;
}

/**
 * Fetches a historic process instance by ID.
 * @param api - The API configuration object
 * @param processInstanceId - The process instance ID
 * @returns Promise resolving to the historic process instance
 */
export async function getHistoricProcessInstance(
  api: API,
  processInstanceId: string
): Promise<HistoricProcessInstance> {
  return (await get(api, `/history/process-instance/${processInstanceId}`)) as HistoricProcessInstance;
}

/**
 * Fetches the count of historic process instances for a process definition.
 * @param api - The API configuration object
 * @param processDefinitionId - The process definition ID
 * @returns Promise resolving to the count
 */
export async function getHistoricProcessInstanceCount(api: API, processDefinitionId: string): Promise<number> {
  const result = (await get(api, '/history/process-instance/count', { processDefinitionId })) as { count: number };
  return result.count;
}

/**
 * Fetches external tasks for a process instance.
 * @param api - The API configuration object
 * @param processInstanceId - The process instance ID
 * @param params - Optional additional query parameters
 * @returns Promise resolving to array of external tasks
 */
export async function getExternalTasks(
  api: API,
  processInstanceId: string,
  params?: Record<string, string>
): Promise<ExternalTask[]> {
  return (await get(api, '/external-task', {
    processInstanceId,
    ...params,
  })) as ExternalTask[];
}

/**
 * Unlocks an external task.
 * @param api - The API configuration object
 * @param externalTaskId - The external task ID
 * @returns Promise resolving when the task is unlocked
 */
export async function unlockExternalTask(api: API, externalTaskId: string): Promise<void> {
  await post(api, `/external-task/${externalTaskId}/unlock`);
}

/**
 * Fetches a task by ID.
 * @param api - The API configuration object
 * @param taskId - The task ID
 * @returns Promise resolving to the task with processInstanceId
 */
export async function getTask(api: API, taskId: string): Promise<{ processInstanceId: string }> {
  return (await get(api, `/task/${taskId}`)) as { processInstanceId: string };
}

/**
 * Fetches the engine version.
 * @param api - The API configuration object
 * @returns Promise resolving to the version object
 */
export async function getVersion(api: API): Promise<{ version: string }> {
  return (await get(api, '/version')) as { version: string };
}

/**
 * Submits a process instance modification.
 * @param api - The API configuration object
 * @param processInstanceId - The process instance ID
 * @param payload - The modification payload
 * @returns Promise resolving when modification is complete
 */
export async function modifyProcessInstance(
  api: API,
  processInstanceId: string,
  payload: Record<string, unknown>
): Promise<void> {
  await post(api, `/process-instance/${processInstanceId}/modification`, {}, JSON.stringify(payload));
}

// =============================================================================
// Decision Definition API Functions
// =============================================================================

/**
 * Fetches all decision definitions.
 * @param api - The API configuration object
 * @param params - Optional query parameters for filtering
 * @returns Promise resolving to array of decision definitions
 */
export async function getDecisionDefinitions(api: API, params?: Record<string, string>): Promise<DecisionDefinition[]> {
  return (await get(api, '/decision-definition', {
    sortBy: 'name',
    sortOrder: 'asc',
    latestVersion: 'true',
    ...params,
  })) as DecisionDefinition[];
}

/**
 * Fetches a decision definition by ID.
 * @param api - The API configuration object
 * @param decisionDefinitionId - The decision definition ID
 * @returns Promise resolving to the decision definition
 */
export async function getDecisionDefinition(api: API, decisionDefinitionId: string): Promise<DecisionDefinition> {
  return (await get(api, `/decision-definition/${decisionDefinitionId}`)) as DecisionDefinition;
}

/**
 * Fetches the DMN XML for a decision definition.
 * @param api - The API configuration object
 * @param decisionDefinitionId - The decision definition ID
 * @returns Promise resolving to the DMN XML object
 */
export async function getDecisionDefinitionXml(
  api: API,
  decisionDefinitionId: string
): Promise<{ id: string; dmnXml: string }> {
  return (await get(api, `/decision-definition/${decisionDefinitionId}/xml`)) as { id: string; dmnXml: string };
}

/** Decision evaluation result type */
export type DecisionEvaluationResult = Record<string, VariableValueDto>[];

/**
 * Gets the most recent historic decision instance for a decision definition.
 * Includes outputs with ruleId information for highlighting matched rules.
 * @param api - The API configuration object
 * @param decisionDefinitionId - The decision definition ID
 * @returns Promise resolving to the historic decision instance with outputs, or null if not found
 */
export async function getLatestDecisionInstance(
  api: API,
  decisionDefinitionId: string
): Promise<HistoricDecisionInstance | null> {
  try {
    const result = (await get(api, '/history/decision-instance', {
      decisionDefinitionId,
      includeOutputs: 'true',
      sortBy: 'evaluationTime',
      sortOrder: 'desc',
      maxResults: '1',
    })) as HistoricDecisionInstance[];

    return result.length > 0 ? (result[0] ?? null) : null;
  } catch (error) {
    console.error('Failed to get latest decision instance:', error);
    return null;
  }
}

/**
 * Evaluates a decision definition with the given variables.
 * @param api - The API configuration object
 * @param decisionDefinitionId - The decision definition ID
 * @param variables - The input variables for evaluation
 * @returns Promise resolving to array of result records
 */
export async function evaluateDecision(
  api: API,
  decisionDefinitionId: string,
  variables: Record<string, VariableValueDto>
): Promise<DecisionEvaluationResult> {
  return (await post(
    api,
    `/decision-definition/${decisionDefinitionId}/evaluate`,
    {},
    JSON.stringify({ variables })
  )) as DecisionEvaluationResult;
}
