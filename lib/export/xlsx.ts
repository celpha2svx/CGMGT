import ExcelJS from 'exceljs';
import { GRADE_BANDS, SCORE_CAPS, buildGradeFormula, buildTotalFormula } from '@/lib/grades';
import type { ExportSheetData } from './docx';

const headers = [
  'S/N',
  'NAME',
  'MATRIC NO',
  'C/A (A) Total 40mks',
  'Exam Total 60 mks',
  'Total 100 mks',
  'Gr',
];

export async function buildXlsx(data: ExportSheetData): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Score Sheet Generator';
  workbook.calcProperties.fullCalcOnLoad = true;

  const worksheet = workbook.addWorksheet('Exam Score Sheet');
  worksheet.columns = [
    { width: 6 },
    { width: 40 },
    { width: 18 },
    { width: 16 },
    { width: 16 },
    { width: 14 },
    { width: 8 },
  ];

  worksheet.mergeCells('A1:G1');
  worksheet.getCell('A1').value = 'OBAFEMI AWOLOWO UNIVERSITY, ILE IFE, NIGERIA';
  worksheet.mergeCells('A2:G2');
  worksheet.getCell('A2').value = 'Institute for Entrepreneurship and Development Studies';
  worksheet.getCell('A3').value = `COURSE CODE: ${data.courseCode.replace(/\s+/g, ' ')}`;
  worksheet.getCell('A4').value = `COURSE TITLE: ${data.courseTitle}`;
  worksheet.mergeCells('A5:G5');
  worksheet.getCell('A5').value = 'EXAM SCORE SHEET';
  for (const rowNumber of [1, 2, 5]) {
    worksheet.getRow(rowNumber).font = { bold: true, size: rowNumber === 5 ? 14 : 12 };
    worksheet.getRow(rowNumber).alignment = { horizontal: 'center', vertical: 'middle' };
  }
  worksheet.getRow(1).height = 22;
  worksheet.getRow(2).height = 22;
  worksheet.getRow(5).height = 26;

  const headerRow = worksheet.getRow(7);
  headerRow.values = headers;
  headerRow.font = { bold: true };
  headerRow.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  headerRow.height = 36;

  const firstStudentRow = 8;
  const lastStudentRow = firstStudentRow + data.students.length - 1;
  data.students.forEach((student, index) => {
    const rowNumber = firstStudentRow + index;
    const row = worksheet.getRow(rowNumber);
    row.getCell(1).value = student.sn;
    row.getCell(2).value = student.name;
    row.getCell(3).numFmt = '@';
    row.getCell(3).value = student.matric_no;
    row.getCell(4).dataValidation = {
      type: 'decimal',
      operator: 'between',
      formulae: [0, SCORE_CAPS.CA_MAX],
      showErrorMessage: true,
      error: `Enter a score from 0 to ${SCORE_CAPS.CA_MAX}.`,
    };
    row.getCell(5).dataValidation = {
      type: 'decimal',
      operator: 'between',
      formulae: [0, SCORE_CAPS.EXAM_MAX],
      showErrorMessage: true,
      error: `Enter a score from 0 to ${SCORE_CAPS.EXAM_MAX}.`,
    };
    row.getCell(6).value = { formula: buildTotalFormula(rowNumber) };
    row.getCell(7).value = { formula: buildGradeFormula(rowNumber) };
    row.getCell(1).alignment = { horizontal: 'center' };
    row.getCell(3).alignment = { horizontal: 'center' };
    row.getCell(7).alignment = { horizontal: 'center' };
  });

  const summaryTitleRow = 10 + data.students.length;
  worksheet.getCell(`A${summaryTitleRow}`).value = 'SUMMARY OF GRADES';
  worksheet.getCell(`A${summaryTitleRow}`).font = { bold: true };
  const gradeHeaderRow = summaryTitleRow + 1;
  worksheet.getRow(gradeHeaderRow).values = ['GRADE', 'No', '%'];
  worksheet.getRow(gradeHeaderRow).font = { bold: true };
  const firstGradeRow = gradeHeaderRow + 1;
  const lastGradeRow = firstGradeRow + GRADE_BANDS.length - 1;
  const totalGradeRow = lastGradeRow + 1;
  for (const [index, band] of GRADE_BANDS.entries()) {
    const rowNumber = firstGradeRow + index;
    worksheet.getCell(`A${rowNumber}`).value = band.grade;
    worksheet.getCell(`B${rowNumber}`).value = {
      formula: `COUNTIF(G${firstStudentRow}:G${lastStudentRow},"${band.grade}")`,
    };
    worksheet.getCell(`C${rowNumber}`).value = {
      formula: `IF($B$${totalGradeRow}=0,"",B${rowNumber}/$B$${totalGradeRow})`,
    };
    worksheet.getCell(`C${rowNumber}`).numFmt = '0.0%';
  }
  worksheet.getCell(`A${totalGradeRow}`).value = 'TOTAL';
  worksheet.getCell(`B${totalGradeRow}`).value = { formula: `SUM(B${firstGradeRow}:B${lastGradeRow})` };
  worksheet.getCell(`C${totalGradeRow}`).value = { formula: `IF(B${totalGradeRow}=0,"",1)` };
  worksheet.getCell(`C${totalGradeRow}`).numFmt = '0.0%';
  worksheet.getRow(totalGradeRow).font = { bold: true };

  const passHeaderRow = totalGradeRow + 2;
  worksheet.getRow(passHeaderRow).values = ['', 'No', '%'];
  worksheet.getRow(passHeaderRow).font = { bold: true };
  const passedRow = passHeaderRow + 1;
  const failedRow = passedRow + 1;
  const passTotalRow = failedRow + 1;
  worksheet.getCell(`A${passedRow}`).value = 'PASSED';
  worksheet.getCell(`B${passedRow}`).value = { formula: `SUM(B${firstGradeRow}:B${lastGradeRow - 1})` };
  worksheet.getCell(`A${failedRow}`).value = 'FAILED';
  worksheet.getCell(`B${failedRow}`).value = { formula: `B${lastGradeRow}` };
  worksheet.getCell(`A${passTotalRow}`).value = 'TOTAL';
  worksheet.getCell(`B${passTotalRow}`).value = { formula: `B${passedRow}+B${failedRow}` };
  for (const rowNumber of [passedRow, failedRow, passTotalRow]) {
    worksheet.getCell(`C${rowNumber}`).value = {
      formula: `IF($B$${passTotalRow}=0,"",B${rowNumber}/$B$${passTotalRow})`,
    };
    worksheet.getCell(`C${rowNumber}`).numFmt = '0.0%';
  }
  worksheet.getRow(passTotalRow).font = { bold: true };

  const examinerRow = passTotalRow + 2;
  worksheet.getCell(`A${examinerRow}`).value = 'NAME OF EXAMINER:';
  worksheet.getCell(`A${examinerRow + 1}`).value = 'SIGNATURE:';
  worksheet.getCell(`D${examinerRow + 1}`).value = 'DATE:';
  worksheet.views = [{ state: 'frozen', ySplit: 7 }];
  worksheet.pageSetup = {
    paperSize: 9,
    orientation: 'portrait',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: '7:7',
  };

  return Buffer.from(await workbook.xlsx.writeBuffer());
}