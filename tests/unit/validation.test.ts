import { describe, expect, it } from 'vitest';
import {
  applyFlagSchema,
  createBatchSchema,
  publicFlagSchema,
  studentInputSchema,
  updatePasswordSchema,
} from '@/lib/validation';

describe('validation schemas', () => {
  it('normalizes student matric while preserving name case and hyphens', () => {
    const parsed = studentInputSchema.parse({
      name: '  ESATE GLORY NOKORO-OSOWOR  ',
      matricNo: ' etr /2023/ 001 ',
      isDefault: true,
    });
    expect(parsed).toEqual({
      name: 'ESATE GLORY NOKORO-OSOWOR',
      matricNo: 'ETR/2023/001',
      isDefault: true,
    });
  });

  it('rejects unknown fields on public flag requests', () => {
    const res = publicFlagSchema.safeParse({
      kind: 'row',
      batchStudentId: '11111111-1111-4111-8111-111111111111',
      comment: 'Wrong middle name',
      website: '',
      extra: 'blocked',
    });
    expect(res.success).toBe(false);
  });

  it('validates missing-name flag with optional matric normalized', () => {
    const res = publicFlagSchema.parse({
      kind: 'missing',
      proposedName: '  Ada Lovelace ',
      proposedMatricNo: ' etr / 2023 / 120 ',
      comment: 'I registered late',
      website: '',
    });
    expect(res.kind).toBe('missing');
    if (res.kind === 'missing') {
      expect(res.proposedName).toBe('Ada Lovelace');
      expect(res.proposedMatricNo).toBe('ETR/2023/120');
    }
  });

  it('requires at least 10 characters for staff password updates', () => {
    expect(
      updatePasswordSchema.safeParse({ password: 'short', confirmPassword: 'short' }).success,
    ).toBe(false);
    expect(
      updatePasswordSchema.safeParse({
        password: 'longenough123',
        confirmPassword: 'longenough123',
      }).success,
    ).toBe(true);
  });

  it('validates createBatch and applyFlag inputs', () => {
    expect(
      createBatchSchema.parse({
        courseCode: '  ETR   204 ',
        courseTitle: '  ENTREPRENEURIAL ECONOMICS II  ',
        studentIds: ['11111111-1111-4111-8111-111111111111'],
      }),
    ).toEqual({
      courseCode: 'ETR 204',
      courseTitle: 'ENTREPRENEURIAL ECONOMICS II',
      studentIds: ['11111111-1111-4111-8111-111111111111'],
    });

    expect(
      applyFlagSchema.parse({
        flagId: '11111111-1111-4111-8111-111111111111',
        name: '  Jane Doe ',
        matricNo: ' etr/2023/002 ',
      }),
    ).toEqual({
      flagId: '11111111-1111-4111-8111-111111111111',
      name: 'Jane Doe',
      matricNo: 'ETR/2023/002',
    });
  });
});
