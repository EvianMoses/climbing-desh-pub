// Loading a template into the workout editor (docs/SCREENS.md, C3; ADR-013): an empty editor takes the
// template as is; otherwise the template is added after what is already written, and the coach
// keeps editing freely.

export function insertTemplate(currentText: string, templateText: string): string {
  const template = templateText.trim();
  const current = currentText.trimEnd();
  if (current.trim() === '') return template;
  if (template === '') return current;
  return `${current}\n\n${template}`;
}

/** A default name for "save as template", taken from the first non-empty line of the workout. */
export function suggestTemplateName(text: string, maxLength = 40): string {
  const firstLine = text.split('\n').find((line) => line.trim() !== '')?.trim() ?? '';
  return firstLine.length > maxLength ? `${firstLine.slice(0, maxLength - 1)}…` : firstLine;
}
