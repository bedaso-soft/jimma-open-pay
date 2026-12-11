import { z } from 'zod';
import { WORKSPACE_ROLES } from './permissions.js';

const roleEnum = z.enum(WORKSPACE_ROLES);

export const addMemberSchema = {
  body: z.object({
    email: z.string().trim().email('Valid member email is required').max(254),
    role: roleEnum.default('cashier'),
  }),
};

export const updateMemberRoleSchema = {
  body: z.object({
    role: roleEnum,
  }),
};
