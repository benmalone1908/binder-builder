export interface CaptureLink {
  t: string;
  h: string;
}

export interface CaptureCell {
  t: string;
  l: CaptureLink[];
  i: number;
}

export interface CaptureTable {
  leafRows: number;
  rows: CaptureCell[][];
}

export interface CapturePages {
  param: string | null;
  total: number;
  read: number;
  failed: number[];
}

export interface PageCapture {
  url: string;
  title: string;
  headings: string[];
  bodyText: string;
  tables: CaptureTable[];
  pages: CapturePages;
}

// Bumped whenever the button's code changes, so the capture screen can tell an admin to
// replace an out-of-date bookmark.
export const BUTTON_VERSION = 3;

export const MSG = {
  ready: "bindered:ready",
  page: "bindered:page",
  read: "bindered:read",
  set: "bindered:set",
  error: "bindered:error",
} as const;

export interface PageMessage {
  type: typeof MSG.page;
  version: number;
  page: PageCapture;
}

export interface ReadRequest {
  type: typeof MSG.read;
  id: string;
  url: string;
}

export interface SetMessage {
  type: typeof MSG.set;
  id: string;
  page: PageCapture;
}

export interface ErrorMessage {
  type: typeof MSG.error;
  id: string;
  message: string;
}
