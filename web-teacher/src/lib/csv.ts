/**
 * Вспомогательные функции для экспорта и импорта CSV в кодировке UTF-8 с BOM (\uFEFF)
 * и разделителем «;», корректно открывающихся в российском Excel и МойОфис.
 */
import {
  type HomeworkSubmissionsResponseDto,
  type ImportedStudentCredentialDto,
  type ImportStudentsCsvRowDto,
} from '@sgu-homework/shared';
import { formatDateTimeRu, getSubmissionMatrixStatusBadge } from './format';

const CSV_FORMULA_PREFIXES = ['=', '+', '-', '@', '\t', '\r'];

export function sanitizeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  let text = String(value);
  if (text.length > 0 && CSV_FORMULA_PREFIXES.includes(text[0]!)) {
    text = `'${text}`;
  }
  if (/[;"\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildUtf8BomCsv(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): string {
  const lines = [
    headers.map((h) => sanitizeCsvCell(h)).join(';'),
    ...rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(';')),
  ];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  if (typeof window === 'undefined') return;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

export function buildSubmissionsStatementCsv(
  matrix: HomeworkSubmissionsResponseDto,
): string {
  const headers = ['ФИО', 'Логин', 'Статус', 'Оценка', 'Дата сдачи', 'Комментарий'];
  const rows = matrix.students.map((item) => {
    const badge = getSubmissionMatrixStatusBadge(item.computedStatus);
    return [
      item.studentFullName,
      item.studentLogin,
      badge.label,
      item.submission?.grade5Scale ?? '',
      item.submission ? formatDateTimeRu(item.submission.submittedAt) : '',
      item.submission?.teacherComment ?? '',
    ];
  });
  return buildUtf8BomCsv(headers, rows);
}

export function buildImportedCredentialsCsv(
  students: ImportedStudentCredentialDto[],
): string {
  const headers = ['ФИО', 'Логин', 'Группа', 'Временный пароль'];
  const rows = students.map((student) => [
    student.fullName,
    student.login,
    student.groupName,
    student.generatedPassword,
  ]);
  return buildUtf8BomCsv(headers, rows);
}

function splitCsvLine(line: string, delimiter: ';' | ','): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseStudentsImportCsv(rawText: string): {
  rows: ImportStudentsCsvRowDto[];
  errors: string[];
} {
  const cleaned = rawText.replace(/^\uFEFF/, '');
  const rawLines = cleaned.split(/\r?\n/).filter((line) => line.trim().length > 0);
  const rows: ImportStudentsCsvRowDto[] = [];
  const errors: string[] = [];

  for (let index = 0; index < rawLines.length; index += 1) {
    const line = rawLines[index]!;
    const delimiter: ';' | ',' = line.includes(';') ? ';' : ',';
    const cells = splitCsvLine(line, delimiter);

    if (
      index === 0 &&
      cells[0]?.toLowerCase().includes('фио') &&
      cells[1]?.toLowerCase().includes('логин')
    ) {
      continue;
    }

    if (cells.length < 3) {
      errors.push(
        `Строка ${index + 1}: ожидаются 3 столбца в формате ФИО;Логин;Группа`,
      );
      continue;
    }

    const [fullName = '', login = '', groupName = ''] = cells;
    if (!fullName || !login || !groupName) {
      errors.push(`Строка ${index + 1}: ФИО, логин и группа не могут быть пустыми`);
      continue;
    }

    rows.push({
      fullName,
      login,
      groupName,
    });
  }

  return { rows, errors };
}
