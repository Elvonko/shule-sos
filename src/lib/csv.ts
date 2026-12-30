export type CsvRow = Record<string, string>;

export type CsvParseResult =
  | { ok: true; headers: string[]; rows: CsvRow[] }
  | { ok: false; error: string };

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let value = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      values.push(value.trim());
      value = "";
    } else {
      value += character;
    }
  }
  values.push(value.trim());
  return values;
}

export function parseCsv(text: string): CsvParseResult {
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n").filter((line) => line.trim().length > 0);
  if (lines.length < 2) return { ok: false, error: "The CSV needs a header row and at least one learner row." };

  const headers = parseCsvLine(lines[0]).map((header) => {
    const normalized = header
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, "_");
    const aliases: Record<string, string> = {
      admission_number: "admission_no",
      learner_admission_number: "admission_no",
      student_admission_number: "admission_no",
      first_name: "first_name",
      given_name: "first_name",
      surname: "last_name",
      class_name: "class",
      campus_name: "campus",
      academic_year_name: "academic_year",
      date_of_birth: "date_of_birth",
      dob: "date_of_birth",
    };
    return aliases[normalized] ?? normalized;
  });
  if (headers.some((header) => !header)) {
    return { ok: false, error: "Every CSV column needs a header." };
  }
  if (new Set(headers).size !== headers.length) {
    return { ok: false, error: "CSV header names must be unique." };
  }

  const rows = lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
  });

  return { ok: true, headers, rows };
}
