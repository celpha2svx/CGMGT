import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { buildDocx } from '@/lib/export/docx';
import { buildExportFilename } from '@/lib/export/filename';
import { buildXlsx } from '@/lib/export/xlsx';

describe('buildExportFilename', () => {
  it('uses Lagos calendar dates and removes course-code spaces', () => {
    const date = new Date('2026-12-06T23:30:00.000Z');
    expect(buildExportFilename('ETR 204', 'docx', date)).toBe('ETR204_2026-12-07.docx');
  });

  it('sanitizes course codes before using them as filenames', () => {
    expect(buildExportFilename('ETR/204', 'xlsx', new Date('2026-12-06T12:00:00.000Z')))
      .toBe('ETR_204_2026-12-06.xlsx');
  });

  it('creates a Word document from the batch snapshot', async () => {
    const file = await buildDocx({
      courseCode: 'ETR 204',
      courseTitle: 'ENTREPRENEURIAL ECONOMICS II',
      students: [{ sn: 1, name: 'Abiona Daniel Oluwatunmise', matric_no: 'ETR/2023/001' }],
    });
    expect(file.subarray(0, 2).toString()).toBe('PK');
    expect(file.byteLength).toBeGreaterThan(1000);
  });

  it('writes Excel formulas, text matric numbers, and bounded score inputs', async () => {
    const file = await buildXlsx({
      courseCode: 'ETR 204',
      courseTitle: 'ENTREPRENEURIAL ECONOMICS II',
      students: [{ sn: 1, name: 'Abiona Daniel Oluwatunmise', matric_no: 'ETR/2023/001' }],
    });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(file as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    const worksheet = workbook.getWorksheet('Exam Score Sheet');
    expect(worksheet).toBeDefined();
    expect(worksheet?.getCell('C8').value).toBe('ETR/2023/001');
    expect(worksheet?.getCell('F8').value).toMatchObject({
      formula: 'IF(AND(ISNUMBER(D8),ISNUMBER(E8)),D8+E8,"")',
    });
    expect(worksheet?.getCell('G8').value).toMatchObject({
      formula: 'IF(ISNUMBER(F8),IF(F8>=70,"A",IF(F8>=60,"B",IF(F8>=50,"C",IF(F8>=45,"D",IF(F8>=40,"E","F"))))),"")',
    });
    expect(worksheet?.getCell('D8').dataValidation.formulae).toEqual([0, 40]);
    expect(worksheet?.getCell('E8').dataValidation.formulae).toEqual([0, 60]);
  });
});