export function parseFinishDate(value) {
  const invalid = () => new Error('Enter a valid finish date as dd/mm/yyyy, or leave it empty.');
  if (typeof value !== 'string') throw invalid();
  const text = value.trim();
  if (!text) return null;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!match || match[3] === '0000') throw invalid();
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  const timestamp = Date.parse(`${iso}T00:00:00Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== iso) throw invalid();
  return iso;
}

export function formatFinishDate(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}
