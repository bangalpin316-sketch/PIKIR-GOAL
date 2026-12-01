import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  auth,
  googleProvider,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  checkIsTeacher,
  createInitialUserProfile,
  getUserProfile,
  sanitizeUsername,
} from '../services/firestoreService';
import type { AvatarModelType, UserProfile } from '../types/game';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  loading: boolean;
  needsOnboarding: boolean;
  isTeacher: boolean;
  isAdmin: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
  refreshProfile: () => Promise<void>;
  setProfileState: (next: UserProfile) => void;
  completeOnboarding: (data: {
    displayName: string;
    username: string;
    className: string;
    avatarModel: AvatarModelType;
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean>(false);
  const [trustedTeacher, setTrustedTeacher] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    void testFirestoreConnection();

    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);
      if (!user) {
        setProfile(null);
        setNeedsOnboarding(false);
        setTrustedTeacher(false);
        setLoading(false);
        return;
      }

      try {
        const [existing, isTeach] = await Promise.all([
          getUserProfile(user.uid),
          checkIsTeacher(user.uid, user.email),
        ]);
        setTrustedTeacher(isTeach);
        if (existing) {
          setProfile(existing);
          setNeedsOnboarding(false);
        } else {
          setProfile(null);
          setNeedsOnboarding(true);
        }
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : 'Gagal memuat data akun.'
        );
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      setAuthError(msg);
      throw err;
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setNeedsOnboarding(false);
  }, []);

  const getIdToken = useCallback(async () => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    const fresh = await getUserProfile(auth.currentUser.uid);
    if (fresh) {
      setProfile(fresh);
      setNeedsOnboarding(false);
    }
  }, []);

  const completeOnboarding = useCallback(
    async (data: {
      displayName: string;
      username: string;
      className: string;
      avatarModel: AvatarModelType;
    }) => {
      if (!auth.currentUser) throw new Error('Akun belum login.');
      const isTeach = await checkIsTeacher(
        auth.currentUser.uid,
        auth.currentUser.email
      );
      const created = await createInitialUserProfile({
        uid: auth.currentUser.uid,
        email: auth.currentUser.email || '',
        displayName: data.displayName || auth.currentUser.displayName || 'Pemain',
        username: sanitizeUsername(
          data.username || data.displayName || auth.currentUser.displayName || 'pemain'
        ),
        className: data.className,
        role: isTeach ? 'teacher' : 'student',
        avatarModel: data.avatarModel,
      });
      setProfile(created);
      setTrustedTeacher(isTeach);
      setNeedsOnboarding(false);
    },
    []
  );

  const isAdmin = Boolean(
    firebaseUser?.emailVerified &&
      firebaseUser?.email === 'bangalpin316@gmail.com'
  );
  const isTeacher = isAdmin || trustedTeacher || profile?.role === 'teacher';

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        loading,
        needsOnboarding,
        isTeacher,
        isAdmin,
        authError,
        signInWithGoogle,
        signOutUser,
        getIdToken,
        refreshProfile,
        setProfileState: setProfile,
        completeOnboarding,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return ctx;
}
