import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

export interface ExportStudent {
  sn: number;
  name: string;
  matric_no: string;
}

export interface ExportSheetData {
  courseCode: string;
  courseTitle: string;
  students: ExportStudent[];
}

const columnWidths = [600, 3450, 1750, 1000, 1300, 1500, 1000];
const border = { style: BorderStyle.SINGLE, size: 1, color: '888888' };
const borders = { top: border, bottom: border, left: border, right: border };

function cell(text: string, width: number, bold = false, centered = false): TableCell {
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    margins: { top: 70, bottom: 70, left: 55, right: 55 },
    borders,
    children: [
      new Paragraph({
        alignment: centered ? AlignmentType.CENTER : AlignmentType.LEFT,
        children: [new TextRun({ text, bold, size: 16 })],
      }),
    ],
  });
}

function tableRow(values: string[], bold = false, centered = false): TableRow {
  return new TableRow({
    tableHeader: false,
    cantSplit: true,
    children: values.map((value, index) => cell(value, columnWidths[index], bold, centered)),
  });
}

export async function buildDocx(data: ExportSheetData): Promise<Buffer> {
  const header = ['S/N', 'NAME', 'MATRIC NO', 'C/A (A) Total 40mks', 'Exam Total 60 mks', 'Total 100 mks', 'Gr'];
  const mainRows = [
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: header.map((value, index) => cell(value, columnWidths[index], true, true)),
    }),
    ...data.students.map((student) =>
      tableRow([String(student.sn), student.name, student.matric_no, '', '', '', '']),
    ),
  ];

  const summaryWidths = [3000, 1200, 1200];
  const summaryCell = (text: string, width: number, bold = false) =>
    new TableCell({
      width: { size: width, type: WidthType.DXA },
      margins: { top: 50, bottom: 50, left: 70, right: 70 },
      borders,
      children: [new Paragraph({ children: [new TextRun({ text, bold, size: 18 })] })],
    });
  const summaryRows = [
    ['GRADE', 'No', '%'],
    ...['A', 'B', 'C', 'D', 'E', 'F'].map((grade) => [grade, '', '']),
    ['TOTAL', '', ''],
  ].map((values, index) => new TableRow({
    cantSplit: true,
    children: values.map((value, column) => summaryCell(value, summaryWidths[column], index === 0 || index === 7)),
  }));
  const passRows = [
    ['', 'No', '%'],
    ['PASSED', '', ''],
    ['FAILED', '', ''],
    ['TOTAL', '', ''],
  ].map((values, index) => new TableRow({
    cantSplit: true,
    children: values.map((value, column) => summaryCell(value, summaryWidths[column], index === 0 || index === 3)),
  }));

  const document = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 600, right: 600, bottom: 600, left: 600 },
          },
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: 'OBAFEMI AWOLOWO UNIVERSITY, ILE IFE, NIGERIA', bold: true, size: 24 })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: 'Institute for Entrepreneurship and Development Studies', bold: true, size: 22 })],
            spacing: { after: 180 },
          }),
          new Paragraph({ children: [new TextRun({ text: `COURSE CODE: ${data.courseCode.replace(/\s+/g, ' ')}` })] }),
          new Paragraph({ children: [new TextRun({ text: `COURSE TITLE: ${data.courseTitle}` })], spacing: { after: 120 } }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: 'EXAM SCORE SHEET', bold: true, size: 24 })],
            spacing: { after: 160 },
          }),
          new Table({
            rows: mainRows,
            width: { size: columnWidths.reduce((sum, width) => sum + width, 0), type: WidthType.DXA },
            columnWidths,
          }),
          new Paragraph({ text: '', spacing: { before: 200 } }),
          new Paragraph({ children: [new TextRun({ text: 'SUMMARY OF GRADES', bold: true })] }),
          new Table({ rows: summaryRows, width: { size: 5400, type: WidthType.DXA }, columnWidths: summaryWidths }),
          new Paragraph({ text: '', spacing: { before: 180 } }),
          new Table({ rows: passRows, width: { size: 5400, type: WidthType.DXA }, columnWidths: summaryWidths }),
          new Paragraph({ text: '', spacing: { before: 320 } }),
          new Paragraph({ children: [new TextRun({ text: 'NAME OF EXAMINER: __________________________________________' })] }),
          new Paragraph({ children: [new TextRun({ text: 'SIGNATURE: ______________________________    DATE: __________________' })] }),
        ],
      },
    ],
  });

  return Packer.toBuffer(document);
}