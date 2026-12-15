import {createPowerPagesClient} from '@microsoft/powerpages-react-native';
import {config} from '../config';
import * as auth from './auth';

const IDENTITY_PATH = '/_services/sdk/Identity';
const PROBE_RETRY_MS = 10 * 60_000;
let identityUnavailableUntil = 0;

/**
 * The SDK checks the site's identity endpoint before every signed-in call and never remembers
 * an "endpoint not there" answer. Sites don't support this check yet, so remember that answer for
 * a while instead of paying an extra round trip on every call. Once the site answers with JSON,
 * nothing is short-circuited.
 */
const fetchWithProbeMemory = async (url: string, init?: RequestInit) => {
  if (!url.includes(IDENTITY_PATH)) {
    return fetch(url, init);
  }
  if (Date.now() < identityUnavailableUntil) {
    return new Response(null, {status: 404});
  }
  const res = await fetch(url, init);
  if (!res.ok || !res.headers.get('content-type')?.includes('json')) {
    identityUnavailableUntil = Date.now() + PROBE_RETRY_MS;
  }
  return res;
};

type Client = ReturnType<typeof createPowerPagesClient>;

const createClient = (): Client =>
  createPowerPagesClient({
    baseUrl: config.siteUrl,
    getToken: auth.getAccessToken,
    privateSite: config.privateSite
      ? {getToken: auth.getAccessToken}
      : undefined,
    // Sites don't support the SDK's identity check yet, so strict mode is off and the SDK can't
    // confirm that the site recognises you. myContactId() checks that before anything personal is
    // shown or sent.
    strictIdentity: false,
    fetch: fetchWithProbeMemory,
  });

// The SDK client keeps its own copy of the last token, so it must never outlive the account it
// was created for. Everything tied to one account lives here and is dropped by resetSession().
let client: Client | null = null;
let contactId: string | undefined;
let epoch = 0;

/** Forgets everything tied to the current account. Call whenever the signed-in account changes. */
export function resetSession() {
  epoch++;
  client?.dispose();
  client = null;
  contactId = undefined;
  identityUnavailableUntil = 0;
}

const kindOf = (e: unknown) => (e as {kind?: string} | undefined)?.kind;

/**
 * Runs SDK calls for the signed-in person. If the site refuses even a freshly renewed token, the
 * sign-in can't be used any more, so the app goes back to the sign-in screen.
 */
async function call<T>(work: (c: Client) => Promise<T>): Promise<T> {
  try {
    return await work((client ??= createClient()));
  } catch (e) {
    // With a cause, renewing the token on this phone failed (offline, say), and auth.ts has
    // already ended the session if Microsoft revoked it. Without one, the site said no.
    if (kindOf(e) === 'auth' && !(e as {cause?: unknown}).cause) {
      await auth.endSession();
    }
    throw e;
  }
}

const FORMATTED =
  'odata.include-annotations="OData.Community.Display.V1.FormattedValue"';
const LABEL = '@OData.Community.Display.V1.FormattedValue';

const CACHE_WINDOW_MS = 15_000;

/**
 * Always-true filter that changes every 15 seconds, so the site's query cache can't hide a
 * report sent a moment ago, while repeat loads within the window still share one cache entry.
 */
const fresh = (idField: string, filter?: string) => {
  const bucket = Math.floor(Date.now() / CACHE_WINDOW_MS)
    .toString(16)
    .padStart(12, '0');
  return `${
    filter ? `(${filter}) and ` : ''
  }${idField} ne 00000000-0000-0000-0000-${bucket}`;
};

const uuid = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => {
    const r = Math.floor(Math.random() * 16);
    return (ch === 'x' ? r : 8 + (r % 4)).toString(16);
  });

/** An id for a report that hasn't been sent yet. Sending it again never creates a second report. */
export const newDraftId = uuid;

export type Category = {
  spa311_categoryid: string;
  spa311_name: string;
  spa311_description?: string;
};

export type ServiceType = {
  spa311_servicetypeid: string;
  spa311_name: string;
  spa311_description?: string;
  _spa311_categoryid_value?: string;
};

export type ServiceRequest = {
  spa311_servicerequestid: string;
  spa311_requestnumber?: string;
  spa311_description?: string;
  spa311_address?: string;
  spa311_status?: number;
  spa311_urgency?: number;
  createdon?: string;
  modifiedon?: string;
  [annotation: string]: unknown;
};

export type StatusUpdate = {
  spa311_statusupdateid: string;
  spa311_name?: string;
  spa311_note?: string;
  spa311_updatedate?: string;
  createdon?: string;
};

export const STATUS: Record<number, string> = {
  100000000: 'Submitted',
  100000001: 'Reviewed',
  100000002: 'Assigned',
  100000003: 'In progress',
  100000004: 'Resolved',
  100000005: 'Closed',
};

export const URGENCY = [
  {value: 100000000, label: 'Low'},
  {value: 100000001, label: 'Medium'},
  {value: 100000002, label: 'High'},
];

export const typeName = (r: ServiceRequest) =>
  String(r[`_spa311_servicetypeid_value${LABEL}`] ?? 'Service request');

export const categoryName = (r: ServiceRequest) =>
  String(r[`_spa311_categoryid_value${LABEL}`] ?? '');

const REQUEST_FIELDS = [
  'spa311_servicerequestid',
  'spa311_requestnumber',
  'spa311_description',
  'spa311_address',
  'spa311_status',
  'spa311_urgency',
  '_spa311_categoryid_value',
  '_spa311_servicetypeid_value',
  'createdon',
  'modifiedon',
];

/**
 * Thrown when the site has no contact record for the signed-in person yet. The SDK's
 * registerUser() isn't supported yet, so the app can't create one itself: the person signs in to
 * the website once (which creates it), or the site owner adds them with connect-mobile-app.
 */
const notRecognised = () =>
  Object.assign(
    new Error(
      "Your account isn't set up on this site yet. Sign in to the website once, then come back and try again.",
    ),
    {kind: 'notRecognised'},
  );

export const isNotRecognised = (e: unknown) => kindOf(e) === 'notRecognised';

/**
 * The signed-in person's contact record. The site's "Contact - Self" permission only ever
 * returns your own contact, so exactly one row means the site recognised you.
 */
export async function myContactId(): Promise<string> {
  if (contactId) {
    return contactId;
  }
  const started = epoch;
  let r;
  try {
    r = await call(c =>
      c.webApi.retrieveMultipleRecords<{contactid: string}>('contacts', {
        select: ['contactid'],
        top: 2,
      }),
    );
  } catch (e) {
    // An unrecognised person has no web role, so the site may refuse the read outright.
    throw kindOf(e) === 'permission' ? notRecognised() : e;
  }
  if (r.value.length !== 1) {
    throw notRecognised();
  }
  // Never keep an answer that arrived after the account changed.
  if (started === epoch) {
    contactId = r.value[0].contactid;
  }
  return r.value[0].contactid;
}

export async function listCategories() {
  const r = await call(c =>
    c.webApi.retrieveMultipleRecords<Category>('spa311_categories', {
      select: ['spa311_categoryid', 'spa311_name', 'spa311_description'],
      orderBy: 'spa311_name asc',
    }),
  );
  return r.value;
}

export async function listServiceTypes(categoryId: string) {
  const r = await call(c =>
    c.webApi.retrieveMultipleRecords<ServiceType>('spa311_servicetypes', {
      select: [
        'spa311_servicetypeid',
        'spa311_name',
        'spa311_description',
        '_spa311_categoryid_value',
      ],
      filter: `_spa311_categoryid_value eq ${categoryId}`,
      orderBy: 'spa311_name asc',
    }),
  );
  return r.value;
}

/** Only your own requests come back: the site's table permission limits rows to your contact. */
export async function listMyRequests() {
  const r = await call(c =>
    c.webApi.retrieveMultipleRecords<ServiceRequest>(
      'spa311_servicerequests',
      {
        select: REQUEST_FIELDS,
        filter: fresh('spa311_servicerequestid'),
        orderBy: 'createdon desc',
        top: 50,
      },
      {prefer: FORMATTED},
    ),
  );
  return r.value;
}

/** A request, the city's updates on it, and a small preview of its photo if it has one. */
export async function getRequest(id: string) {
  const [rows, updates] = await Promise.all([
    call(c =>
      c.webApi.retrieveMultipleRecords<
        ServiceRequest & {spa311_photo?: string | null}
      >(
        'spa311_servicerequests',
        {
          // Selecting the image column returns its thumbnail.
          select: [...REQUEST_FIELDS, 'spa311_photo'],
          filter: fresh(
            'spa311_servicerequestid',
            `spa311_servicerequestid eq ${id}`,
          ),
          top: 1,
        },
        {prefer: FORMATTED},
      ),
    ),
    call(c =>
      c.webApi.retrieveMultipleRecords<StatusUpdate>('spa311_statusupdates', {
        select: [
          'spa311_statusupdateid',
          'spa311_name',
          'spa311_note',
          'spa311_updatedate',
          'createdon',
        ],
        filter: fresh(
          'spa311_statusupdateid',
          `_spa311_servicerequestid_value eq ${id}`,
        ),
        orderBy: 'createdon desc',
      }),
    ),
  ]);
  const row = rows.value[0];
  if (!row) {
    throw Object.assign(new Error('Request not found.'), {kind: 'notFound'});
  }
  const {spa311_photo: preview, ...request} = row;
  return {
    request: request as ServiceRequest,
    updates: updates.value,
    preview: preview ? imageUri(preview) : undefined,
  };
}

/** A request's photo at full size. */
export async function getPhoto(id: string) {
  const blob = await call(c =>
    c.webApi.downloadFileFromColumn({
      entitySetName: 'spa311_servicerequests',
      id,
      columnName: 'spa311_photo',
      size: 'full',
    }),
  );
  return imageUri(await toBase64(blob));
}

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      resolve(url.slice(url.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** The site sends image bytes without a picture type, so PNG is told apart by its first bytes. */
const imageUri = (base64: string) =>
  `data:${
    base64.startsWith('iVBOR') ? 'image/png' : 'image/jpeg'
  };base64,${base64}`;

export type NewRequest = {
  categoryId: string;
  serviceTypeId: string;
  description: string;
  address: string;
  urgency: number;
  photo?: {base64: string};
};

/**
 * Reports with a photo get two minutes instead of the SDK's default 30 seconds: photos can be
 * slow to send on a weak connection, and on Android, React Native 0.88 copies uploads one byte
 * at a time to report progress (ProgressRequestBody.kt), which is very slow on emulators.
 */
const PHOTO_SEND_TIMEOUT_MS = 120_000;

/**
 * Sends a report, photo included, in one call, so it is saved whole or not at all. The site sets
 * the reference number and the starting status. Sending the same draft again is safe: the site
 * refuses a second report with the same id.
 */
export async function submitRequest(input: NewRequest, draftId: string) {
  const me = await myContactId();
  try {
    await call(c =>
      c.webApi.createRecord(
        'spa311_servicerequests',
        {
          spa311_servicerequestid: draftId,
          spa311_description: input.description,
          spa311_address: input.address,
          spa311_urgency: input.urgency,
          ...(input.photo && {spa311_photo: input.photo.base64}),
          'spa311_CategoryId@odata.bind': `/spa311_categories(${input.categoryId})`,
          'spa311_ServiceTypeId@odata.bind': `/spa311_servicetypes(${input.serviceTypeId})`,
          'spa311_ContactId@odata.bind': `/contacts(${me})`,
        },
        input.photo && {timeoutMs: PHOTO_SEND_TIMEOUT_MS},
      ),
    );
  } catch (e) {
    // The report may have been saved even though the answer never arrived, and a second try
    // with the same draft is refused (412). Look for it before calling this a failure.
    const status = (e as {status?: number}).status ?? -1;
    const unsure = status === 0 || status === 412 || status >= 500;
    if (!unsure || !(await findRequest(draftId, true).catch(() => null))) {
      throw e;
    }
  }
  const saved = await findRequest(draftId).catch(() => null);
  return {id: draftId, number: saved?.spa311_requestnumber ?? ''};
}

async function findRequest(id: string, skipCache = false) {
  const r = await call(c =>
    c.webApi.retrieveMultipleRecords<ServiceRequest>('spa311_servicerequests', {
      select: ['spa311_servicerequestid', 'spa311_requestnumber'],
      filter: skipCache
        ? `spa311_servicerequestid eq ${id} and spa311_servicerequestid ne ${uuid()}`
        : `spa311_servicerequestid eq ${id}`,
      top: 1,
    }),
  );
  return r.value[0] ?? null;
}

export function formatDate(iso?: string) {
  if (!iso) {
    return '';
  }
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/** Turns any error into one plain sentence for the screen. Never shows raw server text. */
export function explain(
  e: unknown,
  fallback = 'Something went wrong. Please try again.',
) {
  const err = e as
    | {kind?: string; status?: number; message?: string; cause?: unknown}
    | undefined;
  switch (err?.kind) {
    case 'notRecognised':
      return err.message ?? fallback;
    case 'network':
    case 'timeout':
      return 'Could not reach the site. Check your connection and try again.';
    case 'privateSite':
      return 'This site is not shared with this account. Ask the site owner to add you, or sign in with a different account.';
    case 'auth':
      return err.cause
        ? 'Could not renew your sign-in. Check your connection and try again.'
        : 'The site did not accept this sign-in. If this keeps happening, contact the site owner.';
    case 'permission':
      return 'The site did not allow this for your account.';
    case 'notFound':
      return 'This report could not be found.';
    case 'server':
      return 'The site had a problem. Please try again in a moment.';
    case 'validation':
      return err.status === 413
        ? 'The photo is too large. Try a smaller one.'
        : 'The site could not accept that. Check the details and try again.';
    default:
      return fallback;
  }
}
