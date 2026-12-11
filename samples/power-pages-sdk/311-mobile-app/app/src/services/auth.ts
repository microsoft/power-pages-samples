import {Platform} from 'react-native';
import {
  authorize,
  logout,
  refresh,
  type AuthConfiguration,
} from 'react-native-app-auth';
import * as Keychain from 'react-native-keychain';
import {config} from '../config';

declare global {
  // Hermes, React Native's JavaScript engine, has atob, but React Native's types don't declare it.
  function atob(data: string): string;
}

const KEYCHAIN_SERVICE = 'com.powerpages.service311.session';

const authConfig: AuthConfiguration = {
  issuer: `${config.authority}/v2.0`,
  serviceConfiguration: {
    authorizationEndpoint: `${config.authority}/oauth2/v2.0/authorize`,
    tokenEndpoint: `${config.authority}/oauth2/v2.0/token`,
    endSessionEndpoint: `${config.authority}/oauth2/v2.0/logout`,
  },
  clientId: config.clientId,
  redirectUrl: config.redirectUrl,
  scopes: [...config.scopes],
  additionalParameters: {prompt: 'select_account'},
  iosPrefersEphemeralSession: true,
};

export type SignedInUser = {name?: string; email?: string};

type Tokens = {
  accessToken: string;
  expiresAt: number;
  refreshToken: string;
  idToken?: string;
  user: SignedInUser;
};

let tokens: Tokens | null = null;
let refreshing: Promise<Tokens> | null = null;
let saving: Promise<unknown> = Promise.resolve();
// Bumped on every sign-in and sign-out, so a refresh that finishes afterwards is thrown away.
let generation = 0;

let sessionEndedListener: (() => void) | undefined;

/** Called when Microsoft no longer accepts the saved sign-in, so the app can show the sign-in screen. */
export function onSessionEnded(listener: () => void) {
  sessionEndedListener = listener;
  return () => {
    if (sessionEndedListener === listener) {
      sessionEndedListener = undefined;
    }
  };
}

/** Microsoft's answer when a refresh token is expired, revoked or needs the person to sign in again. */
const isDeadGrant = (e: unknown) => {
  const {code, message} = (e ?? {}) as {code?: unknown; message?: unknown};
  return /invalid_grant|interaction_required|login_required|consent_required|AADSTS\d+/i.test(
    `${code ?? ''} ${message ?? e}`,
  );
};

function userFromIdToken(idToken?: string | null): SignedInUser {
  try {
    const part = idToken?.split('.')[1];
    if (!part) {
      return {};
    }
    const json = JSON.parse(
      globalThis.atob(part.replace(/-/g, '+').replace(/_/g, '/')),
    );
    const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
    return {
      name: str(json.name),
      email: str(json.email) ?? str(json.preferred_username) ?? str(json.upn),
    };
  } catch {
    return {};
  }
}

function save(t: Tokens, gen: number) {
  if (gen !== generation) {
    return Promise.reject(new Error('Signed out while signing in.'));
  }
  tokens = t;
  const write = Keychain.setGenericPassword(
    'service311',
    JSON.stringify({
      refreshToken: t.refreshToken,
      idToken: t.idToken,
      user: t.user,
    }),
    {
      service: KEYCHAIN_SERVICE,
      accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    },
  );
  saving = write.catch(() => undefined);
  return write;
}

/** Forgets the session on this device: memory first, then secure storage once any pending write lands. */
async function clearLocal() {
  generation++;
  tokens = null;
  refreshing = null;
  await saving;
  await Keychain.resetGenericPassword({service: KEYCHAIN_SERVICE});
}

/** Forgets the sign-in on this device only, leaving the Microsoft browser session alone. */
export const discardSession = clearLocal;

/** The saved sign-in no longer works: forget it and send the person back to the sign-in screen. */
export async function endSession() {
  if (!tokens) {
    return;
  }
  await clearLocal();
  sessionEndedListener?.();
}

/** Opens the Microsoft sign-in page (authorization code + PKCE). */
export async function signIn(): Promise<SignedInUser> {
  await clearLocal();
  const gen = generation;
  const r = await authorize(authConfig);
  if (!r.refreshToken) {
    throw new Error('Sign-in did not return a refresh token.');
  }
  const user = userFromIdToken(r.idToken);
  await save(
    {
      accessToken: r.accessToken,
      expiresAt: Date.parse(r.accessTokenExpirationDate),
      refreshToken: r.refreshToken,
      idToken: r.idToken || undefined,
      user,
    },
    gen,
  );
  return user;
}

/** Restores the previous session from secure storage. */
export async function restoreSession(): Promise<SignedInUser | null> {
  const stored = await Keychain.getGenericPassword({service: KEYCHAIN_SERVICE});
  if (!stored) {
    return null;
  }
  try {
    const {refreshToken, idToken, user} = JSON.parse(stored.password);
    if (typeof refreshToken !== 'string') {
      return null;
    }
    tokens = {
      accessToken: '',
      expiresAt: 0,
      refreshToken,
      idToken: typeof idToken === 'string' ? idToken : undefined,
      user: user ?? {},
    };
    return tokens.user;
  } catch {
    return null;
  }
}

/**
 * Handed to the Power Pages SDK. The SDK asks for a token before each call,
 * with forceRefresh=true after a 401.
 */
export async function getAccessToken({
  forceRefresh,
}: {
  forceRefresh: boolean;
}): Promise<string | null> {
  if (!tokens) {
    return null;
  }
  if (
    !forceRefresh &&
    tokens.accessToken &&
    tokens.expiresAt - 60_000 > Date.now()
  ) {
    return tokens.accessToken;
  }
  if (!refreshing) {
    const gen = generation;
    const current = tokens;
    const flight: Promise<Tokens> = (async () => {
      let r;
      try {
        r = await refresh(authConfig, {refreshToken: current.refreshToken});
      } catch (e) {
        if (gen === generation && isDeadGrant(e)) {
          await endSession();
        }
        throw e;
      }
      const next: Tokens = {
        accessToken: r.accessToken,
        expiresAt: Date.parse(r.accessTokenExpirationDate),
        refreshToken: r.refreshToken ?? current.refreshToken,
        idToken: r.idToken || current.idToken,
        user: current.user,
      };
      await save(next, gen);
      return next;
    })().finally(() => {
      if (refreshing === flight) {
        refreshing = null;
      }
    });
    refreshing = flight;
  }
  return (await refreshing).accessToken;
}

/**
 * Signs out on this device and ends the Microsoft browser session, so the next person to use the
 * phone can't pick this account without signing in. iOS already uses a private browser session.
 */
export async function signOut() {
  const idToken = tokens?.idToken;
  await clearLocal();
  if (Platform.OS === 'android' && idToken) {
    try {
      await logout(authConfig, {
        idToken,
        postLogoutRedirectUrl: config.redirectUrl,
      });
    } catch {
      // Closing the browser page early only skips the Microsoft sign-out; the app is already signed out.
    }
  }
}
