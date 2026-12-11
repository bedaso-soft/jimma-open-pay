import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  clearRefreshToken,
  readRefreshToken,
  saveRefreshToken,
} from '@/auth/token-storage';
import { ErrorState, LoadingIndicator } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { services } from '@/services';
import type {
  Capabilities,
  SessionInfo,
  UserProfile,
  Workspace,
  WorkspaceKind,
} from '@/types/domain';

// ---------- who is signed in ----------

export type AuthStatus = 'signedOut' | 'needsWorkspace' | 'ready';

type AuthValue = {
  status: AuthStatus;
  user: UserProfile | null;
  /** Call after a successful login or verification. Stores the token and loads the session. */
  finishSignIn: (refreshToken: string) => Promise<void>;
  /** Stores a newer token, for example after a password change. */
  replaceRefreshToken: (refreshToken: string) => Promise<void>;
  signOut: () => Promise<void>;
  createWorkspace: (input: { name: string; kind: WorkspaceKind }) => Promise<void>;
};

// ---------- the active workspace (only when fully set up) ----------

type SessionValue = {
  info: SessionInfo;
  workspace: Workspace;
  capabilities: Capabilities;
  switchWorkspace: (workspaceId: string) => Promise<void>;
};

type Phase =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; info: SessionInfo };

const AuthContext = createContext<AuthValue | null>(null);
const SessionContext = createContext<SessionValue | null>(null);

/**
 * Holds the whole session: signed out, signed in without a workspace yet, or
 * ready. On launch it tries to restore the saved session; the screens it
 * guards are chosen by the navigator from `status`.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [phase, setPhase] = useState<Phase>({ status: 'loading' });
  const lastReady = useRef<SessionValue | null>(null);

  const bootstrap = useCallback(async () => {
    setPhase({ status: 'loading' });
    const token = await readRefreshToken();
    if (!token) {
      await services.auth.signOut(null).catch(() => undefined);
      setPhase({ status: 'signedOut' });
      return;
    }
    try {
      const session = await services.auth.restore(token);
      await saveRefreshToken(session.refreshToken);
      setPhase({ status: 'signedIn', info: await services.session.getSession() });
    } catch (error) {
      if (error instanceof Error && error.message === 'invalid_token') {
        // The saved login is no longer valid, so ask for a fresh one.
        await clearRefreshToken();
        await services.auth.signOut(null).catch(() => undefined);
        setPhase({ status: 'signedOut' });
      } else {
        setPhase({ status: 'error' });
      }
    }
  }, []);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const finishSignIn = useCallback(async (refreshToken: string) => {
    await saveRefreshToken(refreshToken);
    setPhase({ status: 'signedIn', info: await services.session.getSession() });
  }, []);

  const replaceRefreshToken = useCallback(async (refreshToken: string) => {
    await saveRefreshToken(refreshToken);
  }, []);

  const signOut = useCallback(async () => {
    const token = await readRefreshToken();
    await services.auth.signOut(token).catch(() => undefined);
    await clearRefreshToken();
    setPhase({ status: 'signedOut' });
  }, []);

  const createWorkspace = useCallback(
    async (input: { name: string; kind: WorkspaceKind }) => {
      setPhase({ status: 'signedIn', info: await services.session.createWorkspace(input) });
    },
    [],
  );

  const switchWorkspace = useCallback(async (workspaceId: string) => {
    setPhase({ status: 'signedIn', info: await services.session.switchWorkspace(workspaceId) });
  }, []);

  const sessionValue = useMemo<SessionValue | null>(() => {
    if (phase.status !== 'signedIn') {
      return null;
    }
    const { info } = phase;
    const workspace = info.workspaces.find((w) => w.id === info.activeWorkspaceId);
    if (!workspace) {
      return null;
    }
    return { info, workspace, capabilities: info.capabilities, switchWorkspace };
  }, [phase, switchWorkspace]);

  // Keep the last ready value so a screen that is still on its way out while
  // the person signs out never reads a missing session.
  if (sessionValue) {
    lastReady.current = sessionValue;
  }

  const authValue = useMemo<AuthValue>(() => {
    const status: AuthStatus =
      phase.status === 'signedIn'
        ? sessionValue
          ? 'ready'
          : 'needsWorkspace'
        : 'signedOut';
    return {
      status,
      user: phase.status === 'signedIn' ? phase.info.user : null,
      finishSignIn,
      replaceRefreshToken,
      signOut,
      createWorkspace,
    };
  }, [phase, sessionValue, finishSignIn, replaceRefreshToken, signOut, createWorkspace]);

  if (phase.status === 'loading' || phase.status === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        {phase.status === 'error' ? (
          <ErrorState
            title={t('home.errorTitle')}
            description={t('home.errorBody')}
            retryLabel={t('common.retry')}
            onRetry={bootstrap}
          />
        ) : (
          <LoadingIndicator label={t('common.loading')} />
        )}
      </View>
    );
  }

  return (
    <AuthContext.Provider value={authValue}>
      <SessionContext.Provider value={sessionValue ?? lastReady.current}>
        {children}
      </SessionContext.Provider>
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (value === null) {
    throw new Error('useAuth must be used inside SessionProvider');
  }
  return value;
}

/** Only for screens that need a workspace. They are never shown before one exists. */
export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (value === null) {
    throw new Error('useSession needs a signed-in person with a workspace');
  }
  return value;
}
