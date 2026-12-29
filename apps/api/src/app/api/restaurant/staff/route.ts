import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { hashPassword, requireTenantAuth } from '@/lib/auth/session';
import { rawQuery, withTenantContext } from '@/lib/db';
import { handleApiError, DomainError } from '@/lib/api-helpers';
import { assertStaffLimit } from '@/lib/entitlements';
import { writeAuditLog } from '@/lib/audit';
import { validatePasswordStrength } from '@/lib/security';

const AssignableRoleSchema = z.enum([
  'manager',
  'cashier',
  'waiter',
  'kitchen',
  'inventory',
  'accountant',
]);

const ShiftStatusSchema = z.enum([
  'scheduled',
  'active',
  'completed',
  'late',
  'absent',
  'cancelled',
]);

const STAFF_SELECT = `
  SELECT m.id AS membership_id, m.user_id, m.role_code, m.status, m.permission_overrides, m.created_at,
         u.email, u.phone, u.must_change_password, up.full_name
  FROM restaurant_memberships m
  JOIN users u ON u.id = m.user_id
  LEFT JOIN user_profiles up ON up.user_id = u.id
`;

const SHIFT_SELECT = `
  SELECT ss.*, up.full_name
  FROM staff_shifts ss
  LEFT JOIN user_profiles up ON up.user_id = ss.user_id
`;

const ATTENDANCE_SELECT = `
  SELECT sa.*, up.full_name
  FROM staff_attendance sa
  LEFT JOIN user_profiles up ON up.user_id = sa.user_id
`;

export async function GET() {
  try {
    const ctx = await requireTenantAuth(['staff.manage']);
    const data = await withTenantContext(ctx.restaurantId, async (db) => {
      const [{ rows: staff }, { rows: shifts }, { rows: attendance }] = await Promise.all([
        db.query(`${STAFF_SELECT} WHERE m.restaurant_id = $1 ORDER BY m.created_at ASC`, [ctx.restaurantId]),
        db.query(`${SHIFT_SELECT} WHERE ss.restaurant_id = $1 ORDER BY ss.shift_start DESC LIMIT 30`, [ctx.restaurantId]),
        db.query(`${ATTENDANCE_SELECT} WHERE sa.restaurant_id = $1 ORDER BY sa.clock_in_at DESC LIMIT 30`, [ctx.restaurantId]),
      ]);
      return { staff, shifts, attendance };
    });
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

const StaffPostSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('invite'),
    fullName: z.string().min(2).max(100),
    email: z.string().email(),
    phone: z.string().min(6).max(24),
    password: z.string().min(8).max(128),
    roleCode: AssignableRoleSchema,
  }),
  z.object({
    action: z.literal('create_shift'),
    userId: z.string().uuid(),
    roleCode: z.string().min(1).max(40),
    shiftStart: z.string(),
    shiftEnd: z.string(),
    breakMinutes: z.number().int().min(0).max(480).default(0),
  }),
  z.object({
    action: z.literal('clock_in'),
    userId: z.string().uuid(),
  }),
  z.object({
    action: z.literal('clock_out'),
    attendanceId: z.string().uuid(),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireTenantAuth(['staff.manage']);
    const body = StaffPostSchema.parse(await req.json());

    const res = await withTenantContext(ctx.restaurantId, async (db) => {
      if (body.action === 'invite') {
        await assertStaffLimit(db, ctx.restaurantId);
        const email = body.email.trim().toLowerCase();
        const phone = body.phone.trim();
        const { rows: existingUser } = await rawQuery<{ id: string }>(
          `SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1`,
          [email]
        );
        let userId: string;
        if (existingUser.length > 0) {
          userId = existingUser[0].id;
        } else {
          const { rows: existingPhone } = await rawQuery<{ id: string }>(
            `SELECT id FROM users WHERE phone = $1 LIMIT 1`,
            [phone]
          );
          if (existingPhone.length > 0) {
            throw new DomainError('Phone number is already registered to another account', 409, 'PHONE_IN_USE');
          }
          validatePasswordStrength(body.password);
          const passHash = await hashPassword(body.password);
          const { rows: [nu] } = await rawQuery<{ id: string }>(
            `INSERT INTO users (email, phone, password_hash, email_verified_at, must_change_password, is_active)
             VALUES ($1, $2, $3, NOW(), TRUE, TRUE) RETURNING id`,
            [email, phone, passHash]
          );
          await rawQuery(
            `INSERT INTO user_profiles (user_id, full_name) VALUES ($1, $2)
             ON CONFLICT (user_id) DO UPDATE SET full_name = EXCLUDED.full_name, updated_at = NOW()`,
            [nu.id, body.fullName.trim()]
          );
          userId = nu.id;
        }

        const { rows: [mem] } = await db.query<{ id: string }>(
          `INSERT INTO restaurant_memberships (restaurant_id, user_id, role_code, status, invited_by)
           VALUES ($1, $2, $3, 'active', $4)
           ON CONFLICT (restaurant_id, user_id) DO UPDATE SET role_code = EXCLUDED.role_code, status = 'active', updated_at = NOW()
           RETURNING id`,
          [ctx.restaurantId, userId, body.roleCode, ctx.userId]
        );

        await writeAuditLog(db, {
          restaurantId: ctx.restaurantId,
          actorUserId: ctx.userId,
          actorRole: ctx.roleCode,
          action: 'staff.invited',
          entityType: 'restaurant_membership',
          entityId: userId,
          afterData: { email, roleCode: body.roleCode },
        });

        const { rows: [fullRow] } = await db.query(
          `${STAFF_SELECT} WHERE m.restaurant_id = $1 AND m.id = $2`,
          [ctx.restaurantId, mem.id]
        );
        return fullRow;
      }

      if (body.action === 'create_shift') {
        const startMs = new Date(body.shiftStart).getTime();
        const endMs = new Date(body.shiftEnd).getTime();
        if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
          throw new DomainError('Shift end time must be after start time', 400, 'INVALID_SHIFT_RANGE');
        }
        const { rows: overlap } = await db.query(
          `SELECT id FROM staff_shifts
           WHERE restaurant_id = $1 AND user_id = $2 AND status != 'cancelled'
             AND shift_start < $4::timestamptz AND shift_end > $3::timestamptz`,
          [ctx.restaurantId, body.userId, body.shiftStart, body.shiftEnd]
        );
        if (overlap.length > 0) {
          throw new DomainError('Shift overlaps with an existing scheduled shift for this staff member', 409, 'SHIFT_OVERLAP');
        }
        const { rows: [sh] } = await db.query<{ id: string }>(
          `INSERT INTO staff_shifts (restaurant_id, user_id, role_code, shift_start, shift_end, break_minutes)
           VALUES ($1, $2, $3, $4::timestamptz, $5::timestamptz, $6) RETURNING id`,
          [ctx.restaurantId, body.userId, body.roleCode, body.shiftStart, body.shiftEnd, body.breakMinutes]
        );
        const { rows: [fullShift] } = await db.query(
          `${SHIFT_SELECT} WHERE ss.restaurant_id = $1 AND ss.id = $2`,
          [ctx.restaurantId, sh.id]
        );
        return fullShift;
      }

      if (body.action === 'clock_in') {
        const { rows: [att] } = await db.query<{ id: string }>(
          `INSERT INTO staff_attendance (restaurant_id, user_id) VALUES ($1, $2) RETURNING id`,
          [ctx.restaurantId, body.userId]
        );
        const { rows: [fullAtt] } = await db.query(
          `${ATTENDANCE_SELECT} WHERE sa.restaurant_id = $1 AND sa.id = $2`,
          [ctx.restaurantId, att.id]
        );
        return fullAtt;
      }

      const { rows: [att] } = await db.query<{ id: string }>(
        `UPDATE staff_attendance SET clock_out_at = NOW() WHERE restaurant_id = $1 AND id = $2 RETURNING id`,
        [ctx.restaurantId, body.attendanceId]
      );
      if (!att) throw new DomainError('Attendance record not found', 404, 'NOT_FOUND');
      const { rows: [fullAtt] } = await db.query(
        `${ATTENDANCE_SELECT} WHERE sa.restaurant_id = $1 AND sa.id = $2`,
        [ctx.restaurantId, att.id]
      );
      return fullAtt;
    });

    return NextResponse.json({ ok: true, data: res }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

const UpdateMemberSchema = z.object({
  action: z.literal('update_member').optional().default('update_member'),
  membershipId: z.string().uuid(),
  fullName: z.string().min(2).max(100).optional(),
  email: z.string().email().optional(),
  phone: z.string().min(6).max(24).optional(),
  roleCode: AssignableRoleSchema.optional(),
  status: z.enum(['active', 'disabled']).optional(),
  newPassword: z.string().min(8).max(128).optional(),
  reason: z.string().min(2).max(240).optional().default('Updated by admin'),
});

const DeleteMemberSchema = z.object({
  action: z.literal('delete_member'),
  membershipId: z.string().uuid(),
  reason: z.string().max(240).optional().default('Removed by admin'),
});

const UpdateShiftSchema = z.object({
  action: z.literal('update_shift'),
  shiftId: z.string().uuid(),
  userId: z.string().uuid().optional(),
  roleCode: z.string().min(1).max(40).optional(),
  shiftStart: z.string().optional(),
  shiftEnd: z.string().optional(),
  breakMinutes: z.number().int().min(0).max(480).optional(),
  status: ShiftStatusSchema.optional(),
});

const DeleteShiftSchema = z.object({
  action: z.literal('delete_shift'),
  shiftId: z.string().uuid(),
});

const UpdateAttendanceSchema = z.object({
  action: z.literal('update_attendance'),
  attendanceId: z.string().uuid(),
  clockInAt: z.string(),
  clockOutAt: z.string().nullable().optional(),
  adjustmentReason: z.string().max(240).optional(),
});

const DeleteAttendanceSchema = z.object({
  action: z.literal('delete_attendance'),
  attendanceId: z.string().uuid(),
});

const StaffPatchSchema = z.union([
  DeleteMemberSchema,
  UpdateShiftSchema,
  DeleteShiftSchema,
  UpdateAttendanceSchema,
  DeleteAttendanceSchema,
  UpdateMemberSchema,
]);

async function removeMember(
  restaurantId: string,
  actorUserId: string,
  actorRole: string,
  membershipId: string,
  reason: string
) {
  await withTenantContext(restaurantId, async (db) => {
    const { rows: [mem] } = await db.query<{ user_id: string; role_code: string }>(
      `SELECT user_id, role_code FROM restaurant_memberships WHERE restaurant_id = $1 AND id = $2`,
      [restaurantId, membershipId]
    );
    if (!mem) throw new DomainError('Staff membership not found', 404, 'NOT_FOUND');
    if (mem.role_code === 'owner') {
      throw new DomainError('Cannot delete the restaurant owner', 403, 'PROTECTED_OWNER');
    }
    if (mem.user_id === actorUserId) {
      throw new DomainError('Cannot delete your own membership', 400, 'CANNOT_DELETE_SELF');
    }

    await db.query(
      `UPDATE restaurant_tables SET assigned_waiter_user_id = NULL
       WHERE restaurant_id = $1 AND assigned_waiter_user_id = $2`,
      [restaurantId, mem.user_id]
    );
    await db.query(
      `DELETE FROM restaurant_memberships WHERE restaurant_id = $1 AND id = $2`,
      [restaurantId, membershipId]
    );
    await rawQuery(
      `UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND active_restaurant_id = $2`,
      [mem.user_id, restaurantId]
    );

    await writeAuditLog(db, {
      restaurantId,
      actorUserId,
      actorRole,
      action: 'staff.removed',
      entityType: 'restaurant_membership',
      entityId: membershipId,
      reason,
      beforeData: { userId: mem.user_id, roleCode: mem.role_code },
    });
  });
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await requireTenantAuth(['staff.manage']);
    const body = StaffPatchSchema.parse(await req.json());

    if (body.action === 'delete_member') {
      await removeMember(ctx.restaurantId, ctx.userId, ctx.roleCode, body.membershipId, body.reason);
      return NextResponse.json({ ok: true, deletedId: body.membershipId });
    }

    if (body.action === 'delete_shift') {
      await withTenantContext(ctx.restaurantId, async (db) => {
        const { rows } = await db.query(
          `DELETE FROM staff_shifts WHERE restaurant_id = $1 AND id = $2 RETURNING id`,
          [ctx.restaurantId, body.shiftId]
        );
        if (rows.length === 0) throw new DomainError('Shift not found', 404, 'NOT_FOUND');
      });
      return NextResponse.json({ ok: true, deletedId: body.shiftId });
    }

    if (body.action === 'delete_attendance') {
      await withTenantContext(ctx.restaurantId, async (db) => {
        const { rows } = await db.query(
          `DELETE FROM staff_attendance WHERE restaurant_id = $1 AND id = $2 RETURNING id`,
          [ctx.restaurantId, body.attendanceId]
        );
        if (rows.length === 0) throw new DomainError('Attendance record not found', 404, 'NOT_FOUND');
      });
      return NextResponse.json({ ok: true, deletedId: body.attendanceId });
    }

    if (body.action === 'update_shift') {
      const updatedShift = await withTenantContext(ctx.restaurantId, async (db) => {
        const { rows: [existing] } = await db.query<{
          id: string;
          user_id: string;
          role_code: string;
          shift_start: string;
          shift_end: string;
          break_minutes: number;
          status: string;
        }>(
          `SELECT * FROM staff_shifts WHERE restaurant_id = $1 AND id = $2`,
          [ctx.restaurantId, body.shiftId]
        );
        if (!existing) throw new DomainError('Shift not found', 404, 'NOT_FOUND');

        const nextUserId = body.userId ?? existing.user_id;
        const nextRole = body.roleCode ?? existing.role_code;
        const nextStart = body.shiftStart ?? existing.shift_start;
        const nextEnd = body.shiftEnd ?? existing.shift_end;
        const nextBreak = body.breakMinutes ?? existing.break_minutes;
        const nextStatus = body.status ?? existing.status;

        const startMs = new Date(nextStart).getTime();
        const endMs = new Date(nextEnd).getTime();
        if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
          throw new DomainError('Shift end time must be after start time', 400, 'INVALID_SHIFT_RANGE');
        }

        if (nextStatus !== 'cancelled') {
          const { rows: overlap } = await db.query(
            `SELECT id FROM staff_shifts
             WHERE restaurant_id = $1 AND user_id = $2 AND status != 'cancelled' AND id != $5
               AND shift_start < $4::timestamptz AND shift_end > $3::timestamptz`,
            [ctx.restaurantId, nextUserId, nextStart, nextEnd, body.shiftId]
          );
          if (overlap.length > 0) {
            throw new DomainError('Shift overlaps with an existing scheduled shift for this staff member', 409, 'SHIFT_OVERLAP');
          }
        }

        await db.query(
          `UPDATE staff_shifts SET
             user_id = $1,
             role_code = $2,
             shift_start = $3::timestamptz,
             shift_end = $4::timestamptz,
             break_minutes = $5,
             status = $6
           WHERE restaurant_id = $7 AND id = $8`,
          [nextUserId, nextRole, nextStart, nextEnd, nextBreak, nextStatus, ctx.restaurantId, body.shiftId]
        );

        const { rows: [fullShift] } = await db.query(
          `${SHIFT_SELECT} WHERE ss.restaurant_id = $1 AND ss.id = $2`,
          [ctx.restaurantId, body.shiftId]
        );
        return fullShift;
      });
      return NextResponse.json({ ok: true, data: updatedShift });
    }

    if (body.action === 'update_attendance') {
      const updatedAtt = await withTenantContext(ctx.restaurantId, async (db) => {
        const inMs = new Date(body.clockInAt).getTime();
        if (!Number.isFinite(inMs)) {
          throw new DomainError('Invalid clock-in timestamp', 400, 'INVALID_TIME_RANGE');
        }
        const outVal = body.clockOutAt ? body.clockOutAt : null;
        if (outVal) {
          const outMs = new Date(outVal).getTime();
          if (!Number.isFinite(outMs) || outMs < inMs) {
            throw new DomainError('Clock-out time cannot be before clock-in time', 400, 'INVALID_TIME_RANGE');
          }
        }

        const { rows } = await db.query(
          `UPDATE staff_attendance SET
             clock_in_at = $1::timestamptz,
             clock_out_at = $2::timestamptz,
             adjustment_reason = $3,
             adjusted_by = $4
           WHERE restaurant_id = $5 AND id = $6
           RETURNING id`,
          [
            body.clockInAt,
            outVal,
            body.adjustmentReason?.trim() || null,
            ctx.userId,
            ctx.restaurantId,
            body.attendanceId,
          ]
        );
        if (rows.length === 0) throw new DomainError('Attendance record not found', 404, 'NOT_FOUND');

        const { rows: [fullAtt] } = await db.query(
          `${ATTENDANCE_SELECT} WHERE sa.restaurant_id = $1 AND sa.id = $2`,
          [ctx.restaurantId, body.attendanceId]
        );
        return fullAtt;
      });
      return NextResponse.json({ ok: true, data: updatedAtt });
    }

    // update_member
    const updatedRow = await withTenantContext(ctx.restaurantId, async (db) => {
      const { rows: [mem] } = await db.query<{ user_id: string; role_code: string; status: string }>(
        `SELECT user_id, role_code, status FROM restaurant_memberships WHERE restaurant_id = $1 AND id = $2`,
        [ctx.restaurantId, body.membershipId]
      );
      if (!mem) throw new DomainError('Staff membership not found', 404, 'NOT_FOUND');

      const isOwner = mem.role_code === 'owner';
      if (isOwner && ((body.roleCode && body.roleCode !== mem.role_code) || body.status === 'disabled')) {
        throw new DomainError('Cannot modify owner role or disable owner here', 403, 'PROTECTED_OWNER');
      }

      if (body.email !== undefined) {
        const normalizedEmail = body.email.trim().toLowerCase();
        const { rows: dupEmail } = await rawQuery<{ id: string }>(
          `SELECT id FROM users WHERE LOWER(email) = $1 AND id != $2 LIMIT 1`,
          [normalizedEmail, mem.user_id]
        );
        if (dupEmail.length > 0) {
          throw new DomainError('Email address is already in use', 409, 'EMAIL_IN_USE');
        }
      }

      if (body.phone !== undefined) {
        const normalizedPhone = body.phone.trim();
        const { rows: dupPhone } = await rawQuery<{ id: string }>(
          `SELECT id FROM users WHERE phone = $1 AND id != $2 LIMIT 1`,
          [normalizedPhone, mem.user_id]
        );
        if (dupPhone.length > 0) {
          throw new DomainError('Phone number is already in use', 409, 'PHONE_IN_USE');
        }
      }

      if (body.newPassword) {
        validatePasswordStrength(body.newPassword);
      }
      const passHash = body.newPassword ? await hashPassword(body.newPassword) : null;
      if (body.email !== undefined || body.phone !== undefined || passHash) {
        await rawQuery(
          `UPDATE users SET
             email = COALESCE($1, email),
             phone = COALESCE($2, phone),
             password_hash = COALESCE($3, password_hash),
             must_change_password = CASE WHEN $3 IS NOT NULL THEN TRUE ELSE must_change_password END,
             updated_at = NOW()
           WHERE id = $4`,
          [
            body.email !== undefined ? body.email.trim().toLowerCase() : null,
            body.phone !== undefined ? body.phone.trim() : null,
            passHash,
            mem.user_id,
          ]
        );
      }

      if (body.fullName !== undefined) {
        await rawQuery(
          `INSERT INTO user_profiles (user_id, full_name) VALUES ($1, $2)
           ON CONFLICT (user_id) DO UPDATE SET full_name = EXCLUDED.full_name, updated_at = NOW()`,
          [mem.user_id, body.fullName.trim()]
        );
      }

      if (!isOwner && (body.roleCode !== undefined || body.status !== undefined)) {
        await db.query(
          `UPDATE restaurant_memberships SET
             role_code = COALESCE($1, role_code),
             status = COALESCE($2, status),
             updated_at = NOW()
           WHERE restaurant_id = $3 AND id = $4`,
          [body.roleCode ?? null, body.status ?? null, ctx.restaurantId, body.membershipId]
        );
      }

      if (body.status === 'disabled' || passHash) {
        await rawQuery(
          `UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND active_restaurant_id = $2`,
          [mem.user_id, ctx.restaurantId]
        );
      }

      await writeAuditLog(db, {
        restaurantId: ctx.restaurantId,
        actorUserId: ctx.userId,
        actorRole: ctx.roleCode,
        action: 'staff.updated',
        entityType: 'restaurant_membership',
        entityId: body.membershipId,
        reason: body.reason,
        beforeData: { roleCode: mem.role_code, status: mem.status },
        afterData: {
          roleCode: isOwner ? mem.role_code : body.roleCode ?? mem.role_code,
          status: isOwner ? mem.status : body.status ?? mem.status,
          passwordReset: Boolean(passHash),
        },
      });

      const { rows: [fullRow] } = await db.query(
        `${STAFF_SELECT} WHERE m.restaurant_id = $1 AND m.id = $2`,
        [ctx.restaurantId, body.membershipId]
      );
      return fullRow;
    });

    return NextResponse.json({ ok: true, data: updatedRow });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const ctx = await requireTenantAuth(['staff.manage']);
    const sp = req.nextUrl.searchParams;
    const membershipId = sp.get('membershipId');
    const shiftId = sp.get('shiftId');
    const attendanceId = sp.get('attendanceId');

    if (membershipId) {
      z.string().uuid().parse(membershipId);
      await removeMember(ctx.restaurantId, ctx.userId, ctx.roleCode, membershipId, 'Removed by admin');
      return NextResponse.json({ ok: true, deletedId: membershipId });
    }

    if (shiftId) {
      z.string().uuid().parse(shiftId);
      await withTenantContext(ctx.restaurantId, async (db) => {
        const { rows } = await db.query(
          `DELETE FROM staff_shifts WHERE restaurant_id = $1 AND id = $2 RETURNING id`,
          [ctx.restaurantId, shiftId]
        );
        if (rows.length === 0) throw new DomainError('Shift not found', 404, 'NOT_FOUND');
      });
      return NextResponse.json({ ok: true, deletedId: shiftId });
    }

    if (attendanceId) {
      z.string().uuid().parse(attendanceId);
      await withTenantContext(ctx.restaurantId, async (db) => {
        const { rows } = await db.query(
          `DELETE FROM staff_attendance WHERE restaurant_id = $1 AND id = $2 RETURNING id`,
          [ctx.restaurantId, attendanceId]
        );
        if (rows.length === 0) throw new DomainError('Attendance record not found', 404, 'NOT_FOUND');
      });
      return NextResponse.json({ ok: true, deletedId: attendanceId });
    }

    throw new DomainError('Provide membershipId, shiftId, or attendanceId', 400, 'MISSING_ID');
  } catch (err) {
    return handleApiError(err);
  }
}
