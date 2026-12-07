import { z } from 'zod';
import { normalizeMatric, normalizeStudentName } from './matric';

export const uuidSchema = z.string().uuid('Invalid identifier');

export const studentInputSchema = z.object({
  name: z
    .string()
    .transform(normalizeStudentName)
    .pipe(z.string().min(1, 'Name is required').max(120, 'Name must be at most 120 characters')),
  matricNo: z
    .string()
    .transform(normalizeMatric)
    .pipe(
      z
        .string()
        .min(1, 'Matric number is required')
        .max(20, 'Matric number must be at most 20 characters'),
    ),
  isDefault: z.boolean().default(true),
});

export const studentUpdateSchema = z.object({
  id: uuidSchema,
  name: z
    .string()
    .transform(normalizeStudentName)
    .pipe(z.string().min(1, 'Name is required').max(120, 'Name must be at most 120 characters')),
  matricNo: z
    .string()
    .transform(normalizeMatric)
    .pipe(
      z
        .string()
        .min(1, 'Matric number is required')
        .max(20, 'Matric number must be at most 20 characters'),
    ),
});

export const createBatchSchema = z.object({
  courseCode: z
    .string()
    .transform((s) => s.trim().replace(/\s+/g, ' '))
    .pipe(z.string().min(2, 'Course code is required').max(40, 'Course code is too long')),
  courseTitle: z
    .string()
    .transform((s) => s.trim())
    .pipe(z.string().min(2, 'Course title is required').max(200, 'Course title is too long')),
  studentIds: z.array(uuidSchema).min(1, 'Select at least one student'),
});

export const confirmReviewSchema = z
  .object({
    batchStudentId: uuidSchema,
  })
  .strict();

export const rowFlagSchema = z
  .object({
    kind: z.literal('row'),
    batchStudentId: uuidSchema,
    comment: z
      .string()
      .transform((s) => s.trim())
      .pipe(
        z
          .string()
          .min(3, 'Please provide at least 3 characters explaining the issue')
          .max(500, 'Comment must be at most 500 characters'),
      ),
    website: z.string().optional().default(''),
  })
  .strict();

export const missingFlagSchema = z
  .object({
    kind: z.literal('missing'),
    proposedName: z
      .string()
      .transform(normalizeStudentName)
      .pipe(
        z
          .string()
          .min(2, 'Full name must be at least 2 characters')
          .max(120, 'Name must be at most 120 characters'),
      ),
    proposedMatricNo: z
      .string()
      .optional()
      .default('')
      .transform((s) => normalizeMatric(s))
      .pipe(z.string().max(20, 'Matric number must be at most 20 characters')),
    comment: z
      .string()
      .optional()
      .default('')
      .transform((s) => s.trim())
      .pipe(z.string().max(500, 'Note must be at most 500 characters')),
    website: z.string().optional().default(''),
  })
  .strict();

export const publicFlagSchema = z.discriminatedUnion('kind', [rowFlagSchema, missingFlagSchema]);

export const applyFlagSchema = z.object({
  flagId: uuidSchema,
  name: z
    .string()
    .transform(normalizeStudentName)
    .pipe(z.string().min(1, 'Name is required').max(120, 'Name must be at most 120 characters')),
  matricNo: z
    .string()
    .transform(normalizeMatric)
    .pipe(
      z
        .string()
        .min(1, 'Matric number is required')
        .max(20, 'Matric number must be at most 20 characters'),
    ),
});

export const staffRowFlagSchema = z.object({
  batchId: uuidSchema,
  batchStudentId: uuidSchema,
  comment: z
    .string()
    .transform((s) => s.trim())
    .pipe(
      z
        .string()
        .min(3, 'Comment must be at least 3 characters')
        .max(500, 'Comment must be at most 500 characters'),
    ),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const resetRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

export const updatePasswordSchema = z
  .object({
    password: z.string().min(10, 'Password must be at least 10 characters'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });
