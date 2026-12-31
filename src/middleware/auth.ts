import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { adminUsers, users } from '../db/schema.ts';

export type AppUserRow = typeof users.$inferSelect;

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: AppUserRow;
  adminRecord?: typeof adminUsers.$inferSelect | null;
}

const getAdminEmailAllowlist = (): Set<string> => {
  const raw = process.env['ADMIN_EMAILS'] ?? '';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
};

export async function syncFirebaseUser(decoded: DecodedIdToken): Promise<AppUserRow> {
  const email = (decoded.email ?? '').toLowerCase();
  const allowlisted = Boolean(decoded.email_verified) && getAdminEmailAllowlist().has(email);
  const fullName = typeof decoded.name === 'string' && decoded.name.trim() ? decoded.name.trim() : email.split('@')[0] || 'Candidate';

  try {
    const existing = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
    if (existing[0]) {
      const updates: Partial<typeof users.$inferInsert> = {
        email: decoded.email ?? existing[0].email,
        updatedAt: new Date(),
      };
      if (!existing[0].fullName && fullName) {
        updates.fullName = fullName;
      }
      if (allowlisted && existing[0].role !== 'super_admin') {
        updates.role = 'super_admin';
      }
      const [updated] = await db.update(users).set(updates).where(eq(users.id, existing[0].id)).returning();
      return updated;
    }

    const [created] = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email: decoded.email ?? '',
        fullName,
        role: allowlisted ? 'super_admin' : 'candidate',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: decoded.email ?? '',
          updatedAt: new Date(),
        },
      })
      .returning();

    if (allowlisted) {
      await db
        .insert(adminUsers)
        .values({
          userId: created.id,
          assignedRole: 'super_admin',
          permissions: ['all'],
        })
        .onConflictDoNothing();
    }

    return created;
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token missing.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    req.dbUser = await syncFirebaseUser(decoded);
    const adminRows = await db
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.userId, req.dbUser.id))
      .limit(1);
    req.adminRecord = adminRows[0] ?? null;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
};

export const requireRoles = (allowedRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.dbUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const effectiveRole = req.adminRecord?.assignedRole || req.dbUser.role;
    if (!allowedRoles.includes(effectiveRole)) {
      res.status(403).json({ error: 'You do not have permission to access this resource.' });
      return;
    }
    next();
  };
};

export const canAccessCandidate = (req: AuthRequest, targetUserId: number, targetInstitutionId?: number | null): boolean => {
  if (!req.dbUser) return false;
  if (req.dbUser.id === targetUserId) return true;
  const role = req.adminRecord?.assignedRole || req.dbUser.role;
  if (role === 'super_admin') return true;
  if (role === 'counsellor') {
    const assigned = req.adminRecord?.assignedCandidateIds ?? [];
    if (assigned.length > 0) return assigned.includes(targetUserId);
    const instId = req.adminRecord?.institutionId ?? req.dbUser.institutionId;
    return Boolean(instId && targetInstitutionId && instId === targetInstitutionId);
  }
  if (role === 'institution_admin' || role === 'placement_officer') {
    const instId = req.adminRecord?.institutionId ?? req.dbUser.institutionId;
    return Boolean(instId && targetInstitutionId && instId === targetInstitutionId);
  }
  return false;
};
