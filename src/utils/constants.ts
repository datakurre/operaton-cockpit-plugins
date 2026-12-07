/**
 * UI and timing constants used across the application.
 * Centralizes magic numbers for easier maintenance and configuration.
 */

// =============================================================================
// UI Constants
// =============================================================================

/** Modal overlay z-index to ensure modals appear above other content */
export const MODAL_Z_INDEX = 2000;

// =============================================================================
// Timing Constants
// =============================================================================

/** Polling interval for auto-refresh in milliseconds */
export const AUTO_REFRESH_POLL_INTERVAL_MS = 1000;

/** Delay before reloading page after successful operation (milliseconds) */
export const RELOAD_DELAY_MS = 2000;

/** Delay before showing submit feedback in milliseconds */
export const SUBMIT_FEEDBACK_DELAY_MS = 2000;

/** Delay for BPMN renderer initialization in milliseconds */
export const RENDER_DELAY_MS = 1500;

/** Delay for CodeMirror initialization in milliseconds */
export const CODEMIRROR_INIT_DELAY_MS = 50;

/** Initial delay for BPMN zoom reset in milliseconds */
export const ZOOM_RESET_DELAY_INITIAL_MS = 100;

/** Final delay for BPMN zoom reset in milliseconds */
export const ZOOM_RESET_DELAY_FINAL_MS = 300;

// =============================================================================
// Time Calculation Constants
// =============================================================================

/** Number of seconds in one hour */
export const SECONDS_PER_HOUR = 3600;

/** Number of hours in one day */
export const HOURS_PER_DAY = 24;

/** Number of days in one week */
export const DAYS_PER_WEEK = 7;

/** Milliseconds per second */
export const MS_PER_SECOND = 1000;

/** Minutes per hour */
export const MINUTES_PER_HOUR = 60;

/** Seconds per minute */
export const SECONDS_PER_MINUTE = 60;

/** Width of admin panel in pixels */
export const ADMIN_PANEL_WIDTH_PX = 220;

// =============================================================================
// Pagination Constants
// =============================================================================

/** Default page size for paginated lists */
export const DEFAULT_PAGE_SIZE = 50;

/** Default result cap for bounded history views */
export const DEFAULT_MAX_RESULTS = 1000;

/** Number of history records requested in each REST API page */
export const HISTORY_API_PAGE_SIZE = 100;

/** Maximum number of records per page */
export const MAX_PAGE_SIZE = 2000;

// =============================================================================
// Resource Type Constants (for authorization management)
// =============================================================================

/** Resource type ID for Process Definition */
export const RESOURCE_TYPE_PROCESS_DEFINITION = 6;

/** Resource type ID for Task */
export const RESOURCE_TYPE_TASK = 7;

/** Resource type ID for Process Instance */
export const RESOURCE_TYPE_PROCESS_INSTANCE = 8;

/** Resource type ID for Deployment */
export const RESOURCE_TYPE_DEPLOYMENT = 9;

/** Resource type ID for Decision Definition */
export const RESOURCE_TYPE_DECISION_DEFINITION = 10;

/** Resource type ID for Tenant */
export const RESOURCE_TYPE_TENANT = 14;

// =============================================================================
// Retry Constants
// =============================================================================

/** Maximum number of retry attempts for API operations */
export const MAX_RETRIES = 5;

/** Interval between retry attempts in seconds */
export const RETRY_INTERVAL_SECONDS = 60;

// =============================================================================
// Validation Constants
// =============================================================================

/** Length of a standard UUID string */
export const UUID_LENGTH = 36;

// =============================================================================
// BPMN Viewer Constants
// =============================================================================

/** Zoom increment step for BPMN viewer controls */
export const ZOOM_INCREMENT = 0.1;

// =============================================================================
// Executed Path Constants
// =============================================================================

/** Stroke width of an executed sequence flow that was traversed once */
export const EXECUTED_PATH_STROKE_WIDTH = 4;

/** Stroke width added per doubling of the traversal count */
export const EXECUTED_PATH_STROKE_WIDTH_STEP = 2;

/** Upper bound on the stroke width of an executed sequence flow */
export const EXECUTED_PATH_STROKE_WIDTH_MAX = 12;

// =============================================================================
// Heatmap Constants
// =============================================================================

/**
 * Layer index of the heatmap. Negative puts it *below* diagram-js's base layer, so
 * element borders, labels and flows stay crisp on top of the heat rather than being
 * tinted by it. Shapes paint a near-opaque white fill, so the heat reads as a halo
 * around them rather than a wash over them.
 */
export const HEATMAP_LAYER_INDEX = -1;

/** Opacity of the heatmap layer. It sits behind the diagram, so it can be strong */
export const HEATMAP_OPACITY = 0.85;

/** Gaussian blur applied to the whole heatmap group, in diagram units */
export const HEATMAP_BLUR = 12;

/** Blob radius as a multiple of half the element's longest side */
export const HEATMAP_RADIUS_SCALE = 2.1;

/** Smallest blob radius, so events and gateways still register */
export const HEATMAP_MIN_RADIUS = 46;

/** Exponent lifting mid-range heat; 1 is a straight ratio, lower spreads the middle */
export const HEATMAP_GAMMA = 0.7;

/** Opacity weight of the coldest element, so quiet parts stay faint rather than loud */
export const HEATMAP_MIN_ALPHA = 0.22;

/** How much of a blob's radius follows intensity rather than the element's size */
export const HEATMAP_BLOOM = 0.35;

/** Samples taken from the colour ramp to build the filter's transfer tables */
export const HEATMAP_RAMP_SAMPLES = 12;

/** Width of the density smear drawn along a sequence flow, in diagram units */
export const HEATMAP_PATH_WIDTH = 30;

/** Density floor, so a cold-but-executed element still joins the field */
export const HEATMAP_MIN_DENSITY = 0.1;

/**
 * Amplifies the density field before it is coloured. Blurring spreads each
 * contribution and so lowers its peak; without a gain the hottest element never
 * reaches the top of the ramp and the map tops out orange.
 */
export const HEATMAP_DENSITY_GAIN = 1.25;

/** Exponent on the opacity curve; above 1 it holds cold regions back */
export const HEATMAP_ALPHA_EXPONENT = 1.6;

/** Slope of the opacity curve once it starts rising */
export const HEATMAP_ALPHA_SLOPE = 2.1;
