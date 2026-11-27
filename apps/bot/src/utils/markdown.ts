export function escapeMarkdown(text: unknown): string {
  return String(text ?? '').replace(/([_*\[\]()~`>#+=|{}.!\\-])/g, '\\$1');
}

export function escapeHtml(text: unknown): string {
  if (text === null || text === undefined) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
