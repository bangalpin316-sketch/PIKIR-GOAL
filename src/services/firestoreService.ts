import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  DEFAULT_AVATAR_CONFIG,
  type ChatChannelType,
  type ChatMessageRecord,
  type ChatReportRecord,
  type GameAttempt,
  type LeaderboardEntryRecord,
  type LearningMaterial,
  type MaterialQuestion,
  type MultiplayerMatchRecord,
  type Question,
  type SubjectId,
  type UserProfile,
  type UserRole,
} from '../types/game';

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

export function makeSafeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const stamp = Date.now().toString(36);
  return `${prefix}_${stamp}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function getCurrentWeekKey(d = new Date()): string {
  const tmp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7
  );
  return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getCurrentMonthKey(d = new Date()): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function sanitizeUsername(raw: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_.-]/g, '');
  return clean.length >= 2 ? clean.slice(0, 32) : `pemain_${Date.now().toString(36).slice(-4)}`;
}

// =========================================================================
// User Profiles & Roles
// =========================================================================

export async function checkIsTeacher(uid: string, email?: string | null): Promise<boolean> {
  if (email === 'bangalpin316@gmail.com') return true;
  try {
    const snap = await getDoc(doc(db, 'teachers', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: d.uid,
      displayName: d.displayName || 'Pemain',
      username: d.username || 'pemain',
      role: d.role === 'teacher' ? 'teacher' : 'student',
      className: d.className || '',
      photoDataUrl: d.photoDataUrl || undefined,
      avatarModel: d.avatarModel === 'female' ? 'female' : 'male',
      hairStyle: d.hairStyle || DEFAULT_AVATAR_CONFIG.hairStyle,
      jerseyStyle: d.jerseyStyle || DEFAULT_AVATAR_CONFIG.jerseyStyle,
      jerseyNumber: typeof d.jerseyNumber === 'number' ? d.jerseyNumber : 10,
      teamColor: d.teamColor || DEFAULT_AVATAR_CONFIG.teamColor,
      cleatColor: d.cleatColor || DEFAULT_AVATAR_CONFIG.cleatColor,
      profileFrame: d.profileFrame || 'standard',
      title: d.title || 'Pemain Akademi',
      xp: typeof d.xp === 'number' ? d.xp : 0,
      badges: Array.isArray(d.badges) ? d.badges : [],
      unlockedItems: Array.isArray(d.unlockedItems) ? d.unlockedItems : ['standard'],
      highestScore: typeof d.highestScore === 'number' ? d.highestScore : 0,
      totalGames: typeof d.totalGames === 'number' ? d.totalGames : 0,
      totalWins: typeof d.totalWins === 'number' ? d.totalWins : 0,
      createdAt: tsToIso(d.createdAt),
      updatedAt: tsToIso(d.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

export async function createInitialUserProfile(params: {
  uid: string;
  email: string;
  displayName: string;
  username: string;
  className: string;
  role: UserRole;
  avatarModel?: 'male' | 'female';
}): Promise<UserProfile> {
  const path = `users/${params.uid}`;
  const isTeacherAuth = await checkIsTeacher(params.uid, params.email);
  const safeRole: UserRole =
    params.role === 'teacher' && isTeacherAuth ? 'teacher' : 'student';

  const cleanDisplay = params.displayName.trim().slice(0, 60) || 'Pemain Baru';
  const cleanUser = sanitizeUsername(params.username || cleanDisplay);

  const payload = {
    uid: params.uid,
    displayName: cleanDisplay,
    username: cleanUser,
    role: safeRole,
    className: params.className.trim().slice(0, 40),
    avatarModel: params.avatarModel || 'male',
    hairStyle: DEFAULT_AVATAR_CONFIG.hairStyle,
    jerseyStyle: DEFAULT_AVATAR_CONFIG.jerseyStyle,
    jerseyNumber: 10,
    teamColor: DEFAULT_AVATAR_CONFIG.teamColor,
    cleatColor: DEFAULT_AVATAR_CONFIG.cleatColor,
    profileFrame: 'standard',
    title: safeRole === 'teacher' ? 'Pelatih & Guru' : 'Pemain Akademi',
    xp: 0,
    badges: [],
    unlockedItems: ['standard'],
    highestScore: 0,
    totalGames: 0,
    totalWins: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', params.uid), payload);
    if (params.email) {
      await setDoc(doc(db, 'users', params.uid, 'private', 'info'), {
        uid: params.uid,
        email: params.email.slice(0, 160),
        updatedAt: serverTimestamp(),
      });
    }
    const created = await getUserProfile(params.uid);
    if (!created) throw new Error('Gagal memuat profil setelah pembuatan.');
    return created;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'username'
      | 'className'
      | 'photoDataUrl'
      | 'avatarModel'
      | 'hairStyle'
      | 'jerseyStyle'
      | 'jerseyNumber'
      | 'teamColor'
      | 'cleatColor'
      | 'profileFrame'
      | 'title'
      | 'xp'
      | 'badges'
      | 'unlockedItems'
      | 'highestScore'
      | 'totalGames'
      | 'totalWins'
    >
  >
): Promise<UserProfile> {
  const path = `users/${uid}`;
  const cleanUpdates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.displayName !== undefined) {
    cleanUpdates.displayName = updates.displayName.trim().slice(0, 60);
  }
  if (updates.username !== undefined) {
    cleanUpdates.username = sanitizeUsername(updates.username);
  }
  if (updates.className !== undefined) {
    cleanUpdates.className = updates.className.trim().slice(0, 40);
  }
  if (updates.photoDataUrl !== undefined) {
    cleanUpdates.photoDataUrl = updates.photoDataUrl.slice(0, 215000);
  }
  if (updates.avatarModel !== undefined) cleanUpdates.avatarModel = updates.avatarModel;
  if (updates.hairStyle !== undefined) cleanUpdates.hairStyle = updates.hairStyle;
  if (updates.jerseyStyle !== undefined) cleanUpdates.jerseyStyle = updates.jerseyStyle;
  if (updates.jerseyNumber !== undefined) {
    cleanUpdates.jerseyNumber = Math.max(1, Math.min(99, Math.round(updates.jerseyNumber)));
  }
  if (updates.teamColor !== undefined) cleanUpdates.teamColor = updates.teamColor.slice(0, 16);
  if (updates.cleatColor !== undefined) cleanUpdates.cleatColor = updates.cleatColor.slice(0, 16);
  if (updates.profileFrame !== undefined) cleanUpdates.profileFrame = updates.profileFrame;
  if (updates.title !== undefined) cleanUpdates.title = updates.title.slice(0, 60);
  if (updates.xp !== undefined) cleanUpdates.xp = Math.max(0, Math.round(updates.xp));
  if (updates.badges !== undefined) cleanUpdates.badges = updates.badges.slice(0, 50);
  if (updates.unlockedItems !== undefined) {
    cleanUpdates.unlockedItems = updates.unlockedItems.slice(0, 100);
  }
  if (updates.highestScore !== undefined) cleanUpdates.highestScore = updates.highestScore;
  if (updates.totalGames !== undefined) cleanUpdates.totalGames = updates.totalGames;
  if (updates.totalWins !== undefined) cleanUpdates.totalWins = updates.totalWins;

  try {
    await updateDoc(doc(db, 'users', uid), cleanUpdates);
    const updated = await getUserProfile(uid);
    if (!updated) throw new Error('Profil tidak ditemukan.');
    return updated;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listAllStudentsAndUsers(): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'users'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        uid: x.uid,
        displayName: x.displayName || 'Pemain',
        username: x.username || 'pemain',
        role: x.role === 'teacher' ? 'teacher' : 'student',
        className: x.className || '',
        photoDataUrl: x.photoDataUrl || undefined,
        avatarModel: x.avatarModel === 'female' ? 'female' : 'male',
        hairStyle: x.hairStyle || 'spiky',
        jerseyStyle: x.jerseyStyle || 'classic',
        jerseyNumber: typeof x.jerseyNumber === 'number' ? x.jerseyNumber : 10,
        teamColor: x.teamColor || '#059669',
        cleatColor: x.cleatColor || '#F59E0B',
        profileFrame: x.profileFrame || 'standard',
        title: x.title || 'Pemain Akademi',
        xp: typeof x.xp === 'number' ? x.xp : 0,
        badges: Array.isArray(x.badges) ? x.badges : [],
        unlockedItems: Array.isArray(x.unlockedItems) ? x.unlockedItems : ['standard'],
        highestScore: typeof x.highestScore === 'number' ? x.highestScore : 0,
        totalGames: typeof x.totalGames === 'number' ? x.totalGames : 0,
        totalWins: typeof x.totalWins === 'number' ? x.totalWins : 0,
        createdAt: tsToIso(x.createdAt),
        updatedAt: tsToIso(x.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function promoteUserToTeacher(
  targetUid: string,
  displayName: string
): Promise<void> {
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) throw new Error('Belum login.');
  try {
    await setDoc(doc(db, 'teachers', targetUid), {
      uid: targetUid,
      displayName: displayName.slice(0, 80),
      grantedBy: adminUid,
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', targetUid), {
      role: 'teacher',
      title: 'Pelatih & Guru',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `teachers/${targetUid}`);
  }
}

// =========================================================================
// Learning Materials, Subcollection Questions & Question Bank
// =========================================================================

function mapMaterialDoc(id: string, d: Record<string, any>): LearningMaterial {
  return {
    id,
    ownerId: d.ownerId || '',
    ownerName: d.ownerName || 'Guru',
    subjectId: d.subjectId || 'pengetahuan_umum',
    subjectName: d.subjectName || 'Pengetahuan Umum',
    title: d.title || 'Materi',
    description: d.description || '',
    sourceType: d.sourceType || 'text',
    summaryText: d.summaryText || '',
    accessCode: d.accessCode || '',
    visibility: d.visibility || 'public',
    targetClass: d.targetClass || '',
    allowedStudentIds: Array.isArray(d.allowedStudentIds) ? d.allowedStudentIds : [],
    scheduleStart: d.scheduleStart || '',
    scheduleEnd: d.scheduleEnd || '',
    timeLimitMinutes: typeof d.timeLimitMinutes === 'number' ? d.timeLimitMinutes : 0,
    maxAttempts: typeof d.maxAttempts === 'number' ? d.maxAttempts : 0,
    published: Boolean(d.published),
    questionCount: typeof d.questionCount === 'number' ? d.questionCount : 0,
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt),
  };
}

export async function saveLearningMaterialWithQuestions(params: {
  materialId?: string;
  ownerId: string;
  ownerName: string;
  subjectId: string;
  subjectName: string;
  title: string;
  description: string;
  sourceType: 'text' | 'pdf' | 'docx' | 'pptx';
  summaryText: string;
  accessCode: string;
  visibility: 'public' | 'class' | 'students';
  targetClass: string;
  allowedStudentIds: string[];
  scheduleStart: string;
  scheduleEnd: string;
  timeLimitMinutes: number;
  maxAttempts: number;
  published: boolean;
  questions: Array<{
    id?: string;
    prompt: string;
    options: [string, string, string, string];
    correctIndex: 0 | 1 | 2 | 3;
    difficulty: 'mudah' | 'sedang' | 'sulit';
    explanation: string;
    approved: boolean;
  }>;
}): Promise<LearningMaterial> {
  const materialId = params.materialId || makeSafeId('mat');
  const isNew = !params.materialId;
  const approvedCount = params.questions.filter((q) => q.approved).length;
  const cleanCode = params.accessCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12) || makeSafeId('PK').toUpperCase().slice(0, 6);

  const matPayload = {
    id: materialId,
    ownerId: params.ownerId,
    ownerName: params.ownerName.trim().slice(0, 80) || 'Guru',
    subjectId: params.subjectId,
    subjectName: params.subjectName.trim().slice(0, 80),
    title: params.title.trim().slice(0, 140),
    description: params.description.trim().slice(0, 600),
    sourceType: params.sourceType,
    summaryText: params.summaryText.slice(0, 14500),
    accessCode: cleanCode,
    visibility: params.visibility,
    targetClass: params.targetClass.trim().slice(0, 40),
    allowedStudentIds: params.allowedStudentIds.slice(0, 100),
    scheduleStart: params.scheduleStart,
    scheduleEnd: params.scheduleEnd,
    timeLimitMinutes: Math.max(0, Math.min(180, Number(params.timeLimitMinutes) || 0)),
    maxAttempts: Math.max(0, Math.min(100, Number(params.maxAttempts) || 0)),
    published: params.published,
    questionCount: approvedCount > 0 ? approvedCount : params.questions.length,
    ...(isNew ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isNew) {
      await setDoc(doc(db, 'materials', materialId), matPayload);
    } else {
      const { id: _id, ownerId: _own, ownerName: _oname, sourceType: _st, ...updateFields } = matPayload;
      await updateDoc(doc(db, 'materials', materialId), updateFields);
    }

    const batch = writeBatch(db);
    for (const q of params.questions) {
      const qId = q.id || makeSafeId('mq');
      const qRef = doc(db, 'materials', materialId, 'questions', qId);
      const qPayload = {
        id: qId,
        materialId,
        ownerId: params.ownerId,
        subjectId: params.subjectId,
        prompt: q.prompt.trim().slice(0, 580),
        options: q.options.map((o) => o.trim().slice(0, 220)),
        correctIndex: q.correctIndex,
        difficulty: q.difficulty,
        explanation: q.explanation.trim().slice(0, 580),
        approved: q.approved,
        createdAt: serverTimestamp(),
      };
      batch.set(qRef, qPayload);

      if (q.approved) {
        const bankId = `qb_${qId}`;
        batch.set(doc(db, 'question_bank', bankId), {
          id: bankId,
          ownerId: params.ownerId,
          subjectId: params.subjectId,
          materialId,
          prompt: qPayload.prompt,
          options: qPayload.options,
          correctIndex: qPayload.correctIndex,
          difficulty: qPayload.difficulty,
          explanation: qPayload.explanation,
          approved: true,
          createdAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();

    const snap = await getDoc(doc(db, 'materials', materialId));
    return mapMaterialDoc(materialId, snap.data() || matPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `materials/${materialId}`);
  }
}

export async function listTeacherMaterials(ownerId: string): Promise<LearningMaterial[]> {
  try {
    const q = query(
      collection(db, 'materials'),
      where('ownerId', '==', ownerId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapMaterialDoc(d.id, d.data()))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'materials');
  }
}

export async function listAccessibleMaterials(
  userClassName?: string,
  userId?: string
): Promise<LearningMaterial[]> {
  try {
    const results: LearningMaterial[] = [];
    const seen = new Set<string>();

    const qPublic = query(
      collection(db, 'materials'),
      where('published', '==', true),
      where('visibility', '==', 'public'),
      limit(60)
    );
    const pubSnap = await getDocs(qPublic);
    pubSnap.docs.forEach((d) => {
      seen.add(d.id);
      results.push(mapMaterialDoc(d.id, d.data()));
    });

    if (userClassName && userClassName.trim()) {
      const qClass = query(
        collection(db, 'materials'),
        where('published', '==', true),
        where('visibility', '==', 'class'),
        limit(40)
      );
      const classSnap = await getDocs(qClass);
      classSnap.docs.forEach((d) => {
        const mat = mapMaterialDoc(d.id, d.data());
        if (
          !seen.has(d.id) &&
          mat.targetClass.trim().toLowerCase() === userClassName.trim().toLowerCase()
        ) {
          seen.add(d.id);
          results.push(mat);
        }
      });
    }

    if (userId) {
      const qStudents = query(
        collection(db, 'materials'),
        where('published', '==', true),
        where('allowedStudentIds', 'array-contains', userId),
        limit(40)
      );
      const stuSnap = await getDocs(qStudents);
      stuSnap.docs.forEach((d) => {
        if (!seen.has(d.id)) {
          seen.add(d.id);
          results.push(mapMaterialDoc(d.id, d.data()));
        }
      });
    }

    return results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'materials');
  }
}

export async function findMaterialByAccessCode(
  code: string
): Promise<LearningMaterial | null> {
  const normalized = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!normalized) return null;
  try {
    const q = query(
      collection(db, 'materials'),
      where('published', '==', true),
      where('accessCode', '==', normalized),
      limit(5)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const first = snap.docs[0];
    return mapMaterialDoc(first.id, first.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `materials?accessCode=${normalized}`);
  }
}

export async function getMaterialById(materialId: string): Promise<LearningMaterial | null> {
  try {
    const snap = await getDoc(doc(db, 'materials', materialId));
    if (!snap.exists()) return null;
    return mapMaterialDoc(snap.id, snap.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `materials/${materialId}`);
  }
}

export async function getMaterialQuestions(
  materialId: string,
  approvedOnly = true
): Promise<MaterialQuestion[]> {
  try {
    const baseCol = collection(db, 'materials', materialId, 'questions');
    const q = approvedOnly
      ? query(baseCol, where('approved', '==', true), limit(100))
      : query(baseCol, limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        id: x.id || d.id,
        materialId: x.materialId || materialId,
        ownerId: x.ownerId || '',
        subjectId: (x.subjectId || 'pengetahuan_umum') as SubjectId,
        prompt: x.prompt || '',
        options: x.options as [string, string, string, string],
        correctIndex: x.correctIndex as 0 | 1 | 2 | 3,
        difficulty: x.difficulty || 'sedang',
        explanation: x.explanation || '',
        approved: Boolean(x.approved),
        createdAt: tsToIso(x.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `materials/${materialId}/questions`);
  }
}

export async function listTeacherQuestionBank(ownerId: string): Promise<Question[]> {
  try {
    const q = query(
      collection(db, 'question_bank'),
      where('ownerId', '==', ownerId),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        subjectId: x.subjectId as SubjectId,
        materialId: x.materialId || undefined,
        prompt: x.prompt,
        options: x.options as [string, string, string, string],
        correctIndex: x.correctIndex as 0 | 1 | 2 | 3,
        difficulty: x.difficulty,
        explanation: x.explanation,
        approved: Boolean(x.approved),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'question_bank');
  }
}

export async function deleteLearningMaterial(materialId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'materials', materialId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `materials/${materialId}`);
  }
}

// =========================================================================
// Game Attempts, Teacher Learning Reports & Leaderboard Sync
// =========================================================================

export async function saveAttemptToFirestore(params: {
  attempt: GameAttempt;
  profile: UserProfile;
}): Promise<void> {
  const { attempt, profile } = params;
  const attemptId = attempt.id.replace(/[^a-zA-Z0-9_-]/g, '_');

  const attemptPayload = {
    id: attemptId,
    userId: profile.uid,
    playerName: (attempt.playerName || profile.displayName).slice(0, 80),
    className: (attempt.className || profile.className || '').slice(0, 40),
    subjectId: attempt.subjectId,
    subjectName: attempt.subjectName.slice(0, 80),
    materialId: (attempt.materialId || '').slice(0, 128),
    materialTitle: (attempt.materialTitle || '').slice(0, 140),
    mode: attempt.mode || 'classic',
    score: Math.max(0, Math.round(attempt.score)),
    baseScore: Math.max(0, Math.round(attempt.baseScore)),
    speedBonus: Math.max(0, Math.round(attempt.speedBonus)),
    goalBonus: Math.max(0, Math.round(attempt.goalBonus)),
    xpEarned: Math.max(0, Math.round(attempt.xpEarned || 0)),
    lastCompletedStage: Math.max(0, Math.round(attempt.lastCompletedStage)),
    failedStage: attempt.failedStage,
    status: attempt.status,
    failureReason: attempt.failureReason || '',
    durationSeconds: Math.max(0, Math.round(attempt.durationSeconds || 0)),
    correctCount: Math.max(0, Math.round(attempt.correctCount)),
    playedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'attempts', attemptId), attemptPayload);

    const weekKey = getCurrentWeekKey();
    const monthKey = getCurrentMonthKey();

    const scopes = ['overall', attempt.subjectId];
    for (const scope of scopes) {
      const entryId = `${profile.uid}__${scope}`;
      const entryRef = doc(db, 'leaderboard_entries', entryId);
      const existingSnap = await getDoc(entryRef);
      const prev = existingSnap.exists() ? existingSnap.data() : null;

      const prevWeekly = prev && prev.weekKey === weekKey ? Number(prev.weeklyScore || 0) : 0;
      const prevMonthly = prev && prev.monthKey === monthKey ? Number(prev.monthlyScore || 0) : 0;

      const entryData = {
        id: entryId,
        userId: profile.uid,
        playerName: profile.displayName.slice(0, 80),
        username: profile.username.slice(0, 32),
        className: (profile.className || '').slice(0, 40),
        subjectId: scope,
        highestScore: Math.max(Number(prev?.highestScore || 0), attemptPayload.score),
        weeklyScore: Math.min(50000, prevWeekly + attemptPayload.score),
        monthlyScore: Math.min(50000, prevMonthly + attemptPayload.score),
        weekKey,
        monthKey,
        totalWins: Number(prev?.totalWins || 0) + (attempt.status === 'berhasil' ? 1 : 0),
        totalGames: Number(prev?.totalGames || 0) + 1,
        highestStage: Math.max(
          Number(prev?.highestStage || 0),
          attemptPayload.lastCompletedStage
        ),
        xp: profile.xp + attemptPayload.xpEarned,
        isPublic: true,
        updatedAt: serverTimestamp(),
      };

      if (prev) {
        const { id: _id, userId: _uid, subjectId: _sub, ...updateOnly } = entryData;
        await updateDoc(entryRef, updateOnly);
      } else {
        await setDoc(entryRef, entryData);
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `attempts/${attemptId}`);
  }
}

export async function listUserAttempts(uid: string): Promise<GameAttempt[]> {
  try {
    const q = query(
      collection(db, 'attempts'),
      where('userId', '==', uid),
      orderBy('playedAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapAttemptDoc(d.id, d.data()));
  } catch {
    // Fallback if composite index is still building
    try {
      const q = query(
        collection(db, 'attempts'),
        where('userId', '==', uid),
        limit(100)
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => mapAttemptDoc(d.id, d.data()))
        .sort((a, b) => b.playedAt.localeCompare(a.playedAt));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'attempts');
    }
  }
}

export async function listAllAttemptsForTeacher(): Promise<GameAttempt[]> {
  try {
    const q = query(collection(db, 'attempts'), limit(250));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapAttemptDoc(d.id, d.data()))
      .sort((a, b) => b.playedAt.localeCompare(a.playedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'attempts');
  }
}

function mapAttemptDoc(id: string, x: Record<string, any>): GameAttempt {
  return {
    id,
    userId: x.userId,
    playerName: x.playerName || 'Pemain',
    className: x.className || '',
    subjectId: (x.subjectId || 'pengetahuan_umum') as SubjectId,
    subjectName: x.subjectName || 'Umum',
    materialId: x.materialId || undefined,
    materialTitle: x.materialTitle || undefined,
    mode: x.mode || 'classic',
    playedAt: tsToIso(x.playedAt),
    score: Number(x.score || 0),
    baseScore: Number(x.baseScore || 0),
    speedBonus: Number(x.speedBonus || 0),
    goalBonus: Number(x.goalBonus || 0),
    xpEarned: Number(x.xpEarned || 0),
    lastCompletedStage: Number(x.lastCompletedStage || 0),
    failedStage: x.failedStage ?? null,
    status: x.status === 'berhasil' ? 'berhasil' : 'gagal',
    failureReason: x.failureReason || undefined,
    durationSeconds: Number(x.durationSeconds || 0),
    correctCount: Number(x.correctCount || 0),
    fastAnswers: 0,
    stage10Correct: x.status === 'berhasil' ? 5 : 0,
  };
}

export async function listLeaderboardEntries(
  scope = 'overall'
): Promise<LeaderboardEntryRecord[]> {
  try {
    const q = query(
      collection(db, 'leaderboard_entries'),
      where('isPublic', '==', true),
      where('subjectId', '==', scope),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        userId: x.userId,
        playerName: x.playerName || 'Pemain',
        username: x.username || 'pemain',
        className: x.className || '',
        subjectId: x.subjectId || 'overall',
        highestScore: Number(x.highestScore || 0),
        weeklyScore: Number(x.weeklyScore || 0),
        monthlyScore: Number(x.monthlyScore || 0),
        weekKey: x.weekKey || '',
        monthKey: x.monthKey || '',
        totalWins: Number(x.totalWins || 0),
        totalGames: Number(x.totalGames || 0),
        highestStage: Number(x.highestStage || 0),
        xp: Number(x.xp || 0),
        isPublic: Boolean(x.isPublic),
        updatedAt: tsToIso(x.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'leaderboard_entries');
  }
}

// =========================================================================
// Multiplayer Match History
// =========================================================================

export async function saveMultiplayerMatchRecord(params: {
  matchId: string;
  roomCode: string;
  subjectId: string;
  subjectName: string;
  player1Id: string;
  player1Name: string;
  player2Id: string;
  player2Name: string;
  player1Score: number;
  player2Score: number;
  winnerId: string;
  durationSeconds: number;
}): Promise<void> {
  const safeId = params.matchId.replace(/[^a-zA-Z0-9_-]/g, '_');
  try {
    const existing = await getDoc(doc(db, 'multiplayer_matches', safeId));
    if (existing.exists()) return;
    await setDoc(doc(db, 'multiplayer_matches', safeId), {
      id: safeId,
      roomCode: params.roomCode,
      subjectId: params.subjectId,
      subjectName: params.subjectName,
      player1Id: params.player1Id,
      player1Name: params.player1Name.slice(0, 80),
      player2Id: params.player2Id,
      player2Name: params.player2Name.slice(0, 80),
      participantIds: [params.player1Id, params.player2Id],
      player1Score: Math.max(0, Math.round(params.player1Score)),
      player2Score: Math.max(0, Math.round(params.player2Score)),
      winnerId: params.winnerId,
      durationSeconds: Math.max(0, Math.round(params.durationSeconds)),
      playedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `multiplayer_matches/${safeId}`);
  }
}

export async function listMultiplayerMatches(
  uid?: string,
  isTeacherView = false
): Promise<MultiplayerMatchRecord[]> {
  try {
    const q = isTeacherView
      ? query(collection(db, 'multiplayer_matches'), limit(150))
      : query(
          collection(db, 'multiplayer_matches'),
          where('participantIds', 'array-contains', uid || ''),
          limit(60)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          roomCode: x.roomCode || '',
          subjectId: x.subjectId || '',
          subjectName: x.subjectName || '',
          player1Id: x.player1Id || '',
          player1Name: x.player1Name || '',
          player2Id: x.player2Id || '',
          player2Name: x.player2Name || '',
          participantIds: x.participantIds as [string, string],
          player1Score: Number(x.player1Score || 0),
          player2Score: Number(x.player2Score || 0),
          winnerId: x.winnerId || '',
          durationSeconds: Number(x.durationSeconds || 0),
          playedAt: tsToIso(x.playedAt),
        };
      })
      .sort((a, b) => b.playedAt.localeCompare(a.playedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'multiplayer_matches');
  }
}

// =========================================================================
// Chat, Reports, Blocking & Teacher Moderation
// =========================================================================

export async function saveChatMessage(params: {
  id: string;
  channelType: ChatChannelType;
  channelKey: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  recipientId?: string;
  text: string;
}): Promise<void> {
  const safeId = params.id.replace(/[^a-zA-Z0-9_-]/g, '_');
  try {
    await setDoc(doc(db, 'chat_messages', safeId), {
      id: safeId,
      channelType: params.channelType,
      channelKey: params.channelKey.slice(0, 160),
      senderId: params.senderId,
      senderName: params.senderName.slice(0, 80),
      senderRole: params.senderRole,
      ...(params.recipientId ? { recipientId: params.recipientId } : {}),
      text: params.text.slice(0, 500),
      deleted: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `chat_messages/${safeId}`);
  }
}

export async function listChatMessages(
  channelKey: string
): Promise<ChatMessageRecord[]> {
  try {
    const q = query(
      collection(db, 'chat_messages'),
      where('channelKey', '==', channelKey),
      limit(80)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          channelType: x.channelType as ChatChannelType,
          channelKey: x.channelKey,
          senderId: x.senderId,
          senderName: x.senderName,
          senderRole: x.senderRole as UserRole,
          recipientId: x.recipientId,
          text: x.text,
          deleted: Boolean(x.deleted),
          createdAt: tsToIso(x.createdAt),
        };
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'chat_messages');
  }
}

export async function softDeleteChatMessage(messageId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'chat_messages', messageId), {
      deleted: true,
      text: '[Pesan dihapus oleh moderator guru]',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chat_messages/${messageId}`);
  }
}

export async function reportChatMessage(params: {
  reporterId: string;
  messageId: string;
  reportedUserId: string;
  reason: string;
}): Promise<void> {
  const reportId = makeSafeId('rep');
  try {
    await setDoc(doc(db, 'chat_reports', reportId), {
      id: reportId,
      reporterId: params.reporterId,
      messageId: params.messageId,
      reportedUserId: params.reportedUserId,
      reason: params.reason.trim().slice(0, 300),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `chat_reports/${reportId}`);
  }
}

export async function listChatReports(): Promise<ChatReportRecord[]> {
  try {
    const q = query(collection(db, 'chat_reports'), limit(80));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          reporterId: x.reporterId,
          messageId: x.messageId,
          reportedUserId: x.reportedUserId,
          reason: x.reason,
          status: (x.status === 'resolved' ? 'resolved' : 'open') as
            | 'open'
            | 'resolved',
          createdAt: tsToIso(x.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'chat_reports');
  }
}

export async function resolveChatReport(reportId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'chat_reports', reportId), { status: 'resolved' });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chat_reports/${reportId}`);
  }
}

export async function listBlockedUsers(blockerId: string): Promise<string[]> {
  try {
    const q = query(
      collection(db, 'blocked_users'),
      where('blockerId', '==', blockerId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data().blockedId as string);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'blocked_users');
  }
}

export async function blockUserInChat(blockerId: string, blockedId: string): Promise<void> {
  const blockId = `${blockerId}__${blockedId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  try {
    await setDoc(doc(db, 'blocked_users', blockId), {
      id: blockId,
      blockerId,
      blockedId,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `blocked_users/${blockId}`);
  }
}

export async function unblockUserInChat(blockerId: string, blockedId: string): Promise<void> {
  const blockId = `${blockerId}__${blockedId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  try {
    await deleteDoc(doc(db, 'blocked_users', blockId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `blocked_users/${blockId}`);
  }
}

export async function muteUserInChat(
  targetUid: string,
  mutedBy: string,
  reason: string
): Promise<void> {
  try {
    await setDoc(doc(db, 'muted_users', targetUid), {
      uid: targetUid,
      mutedBy,
      reason: reason.slice(0, 200),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `muted_users/${targetUid}`);
  }
}

export async function unmuteUserInChat(targetUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'muted_users', targetUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `muted_users/${targetUid}`);
  }
}

export async function listMutedUserIds(): Promise<string[]> {
  try {
    const q = query(collection(db, 'muted_users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.id);
  } catch {
    return [];
  }
}
